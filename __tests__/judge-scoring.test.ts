// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  aggregateSubtasks,
  bestScoreByProblem,
  calibrationFactor,
  effectiveTimeLimitMs,
  maxScore,
  overallVerdict,
  totalScore,
} from "@/lib/judge/scoring";
import { lastJsonLine, parseRunOutput } from "@/lib/judge/grader-output";
import type { ProblemSubtask, TestResult, TestVerdict } from "@/lib/judge/types";

// Shape of cat4/sample/s1-fair-numbers: subtask 2 includes subtasks 0 and 1.
const SUBTASKS: ProblemSubtask[] = [
  { index: 0, points: 0, constraints: "Examples", tests: ["01", "02", "03"] },
  { index: 1, points: 8, constraints: "n ≤ 10^5", tests: ["04", "05", "06"] },
  { index: 2, points: 12, constraints: null, tests: ["01", "02", "03", "04", "05", "06", "07", "08"] },
];

function results(entries: Record<string, TestVerdict>): Map<string, Omit<TestResult, "name">> {
  return new Map(Object.entries(entries).map(([k, v]) => [k, { verdict: v, timeMs: 10, memoryKb: 1000 }]));
}

const allOk = results(Object.fromEntries(["01", "02", "03", "04", "05", "06", "07", "08"].map((n) => [n, "OK" as const])));

describe("aggregateSubtasks", () => {
  it("awards every subtask when all tests pass", () => {
    const r = aggregateSubtasks(SUBTASKS, allOk);
    expect(r.map((s) => s.points)).toEqual([0, 8, 12]);
    expect(r.every((s) => s.verdict === "OK")).toBe(true);
    expect(totalScore(r)).toBe(20);
    expect(maxScore(SUBTASKS)).toBe(20);
    expect(overallVerdict(r)).toBe("OK");
  });

  it("stops a subtask at its first failure and skips the rest (group min)", () => {
    // Grader stopped subtask 2 at test 07 (TLE); 08 was never run.
    const r = aggregateSubtasks(SUBTASKS, results({ "01": "OK", "02": "OK", "03": "OK", "04": "OK", "05": "OK", "06": "OK", "07": "TLE" }));
    expect(r[2].verdict).toBe("TLE");
    expect(r[2].points).toBe(0);
    expect(r[2].tests.find((t) => t.name === "08")?.verdict).toBe("SKIPPED");
    expect(totalScore(r)).toBe(8);
    expect(overallVerdict(r)).toBe("PARTIAL");
  });

  it("fails a dependent subtask through a shared failed test", () => {
    // 02 fails in subtask 0; subtask 2 includes 02, so it fails there too.
    const r = aggregateSubtasks(SUBTASKS, results({ "01": "OK", "02": "WA", "04": "OK", "05": "OK", "06": "OK" }));
    expect(r[0].verdict).toBe("WA");
    expect(r[0].tests.map((t) => t.verdict)).toEqual(["OK", "WA", "SKIPPED"]);
    expect(r[1].points).toBe(8);
    expect(r[2].verdict).toBe("WA");
    expect(r[2].tests.slice(2).every((t) => t.verdict === "SKIPPED")).toBe(true);
    // Points were earned, so the headline is PARTIAL even though examples failed.
    expect(overallVerdict(r)).toBe("PARTIAL");
  });

  it("treats tests the grader never reached as SKIPPED with no points", () => {
    const r = aggregateSubtasks(SUBTASKS, results({ "01": "OK", "02": "OK", "03": "OK" }));
    expect(r[0].verdict).toBe("OK");
    expect(r[1].verdict).toBe("SKIPPED");
    expect(r[1].points).toBe(0);
  });

  it("picks the most telling headline verdict when nothing scores", () => {
    expect(overallVerdict(aggregateSubtasks(SUBTASKS, results({ "01": "WA", "04": "WA" })))).toBe("WA");
    expect(overallVerdict(aggregateSubtasks(SUBTASKS, results({ "01": "WA", "04": "RE" })))).toBe("RE");
    expect(overallVerdict(aggregateSubtasks(SUBTASKS, results({ "01": "TLE", "04": "TLE" })))).toBe("TLE");
  });
});

describe("time limits", () => {
  it("never lowers the limit and caps the calibration factor", () => {
    expect(calibrationFactor(null, 400)).toBe(1);
    expect(calibrationFactor(500, null)).toBe(1);
    expect(calibrationFactor(300, 400)).toBe(1); // faster sandbox: no reduction
    expect(calibrationFactor(480, 400)).toBe(1.2);
    expect(calibrationFactor(2000, 400)).toBe(1.5); // capped
    expect(calibrationFactor(2000, 400, 2)).toBe(2);
  });

  it("applies the language multiplier from meta.json", () => {
    const mult = { cpp: 1, python: 3 };
    expect(effectiveTimeLimitMs(1000, "cpp", mult, 1)).toBe(1000);
    expect(effectiveTimeLimitMs(1000, "python", mult, 1)).toBe(3000);
    expect(effectiveTimeLimitMs(1000, "python", mult, 1.2)).toBe(3600);
    expect(effectiveTimeLimitMs(2000, "python", {}, 1)).toBe(6000); // default x3
  });
});

describe("bestScoreByProblem", () => {
  it("takes the best finished submission per problem", () => {
    const best = bestScoreByProblem([
      { problemId: 1, score: 8, status: "done" },
      { problemId: 1, score: 20, status: "done" },
      { problemId: 1, score: null, status: "running" },
      { problemId: 2, score: 0, status: "done" },
      { problemId: 3, score: 25, status: "error" },
    ]);
    expect(best.get(1)).toBe(20);
    expect(best.get(2)).toBe(0);
    expect(best.has(3)).toBe(false);
  });
});

describe("grader output parsing", () => {
  const known = new Set(["01", "02"]);

  it("reads the last JSON line and validates entries", () => {
    const out = [
      "some noise",
      JSON.stringify({
        ok: true,
        truncated: false,
        tests: {
          "01": { verdict: "OK", timeMs: 12, memoryKb: 3000 },
          "02": { verdict: "HACKED", timeMs: 1, memoryKb: 1 },
          "99": { verdict: "OK", timeMs: 1, memoryKb: 1 },
        },
      }),
      "",
    ].join("\n");
    const parsed = parseRunOutput(out, known);
    expect(parsed.truncated).toBe(false);
    expect([...parsed.tests.keys()]).toEqual(["01"]);
    expect(parsed.tests.get("01")).toEqual({ verdict: "OK", timeMs: 12, memoryKb: 3000 });
  });

  it("rejects output without a valid result", () => {
    expect(() => parseRunOutput("Traceback ...", known)).toThrow(/no valid result/);
    expect(() => parseRunOutput(JSON.stringify({ ok: false }), known)).toThrow();
    expect(lastJsonLine("[1,2]\n")).toBeNull();
  });
});
