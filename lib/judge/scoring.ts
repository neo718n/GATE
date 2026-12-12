// Pure scoring logic (IOI "group min"): a subtask scores its points only if
// every one of its tests is OK. Inside the sandbox a subtask stops at its
// first non-OK test, so later tests of that subtask come back as SKIPPED.

import type {
  Language,
  ProblemSubtask,
  SubmissionVerdict,
  SubtaskResult,
  TestResult,
  TestVerdict,
  TimeMultipliers,
} from "./types";

/** Default multipliers when meta.json does not list a language. */
const DEFAULT_MULTIPLIER: Record<Language, number> = { cpp: 1, python: 3 };

/** Verdict precedence for the headline when several subtasks fail. */
const SEVERITY: TestVerdict[] = ["RE", "MLE", "OLE", "TLE", "WA"];

export function aggregateSubtasks(
  subtasks: ProblemSubtask[],
  results: ReadonlyMap<string, Omit<TestResult, "name">>,
): SubtaskResult[] {
  return subtasks.map((st) => {
    let verdict: TestVerdict = "OK";
    let stopped = false;
    const tests: TestResult[] = st.tests.map((name) => {
      const r = results.get(name);
      if (stopped || !r) {
        if (!stopped && verdict === "OK") verdict = "SKIPPED";
        return { name, verdict: "SKIPPED", timeMs: null, memoryKb: null };
      }
      if (r.verdict !== "OK") {
        stopped = true;
        verdict = r.verdict;
      }
      return { name, ...r };
    });
    const passed = verdict === "OK";
    return { index: st.index, points: passed ? st.points : 0, maxPoints: st.points, verdict, tests };
  });
}

export function totalScore(results: SubtaskResult[]): number {
  return results.reduce((s, r) => s + r.points, 0);
}

export function maxScore(subtasks: ProblemSubtask[]): number {
  return subtasks.reduce((s, st) => s + st.points, 0);
}

/**
 * Headline verdict: OK when every subtask passed (including 0-point example
 * subtasks), PARTIAL when some points were earned, else the most telling
 * failure verdict.
 */
export function overallVerdict(results: SubtaskResult[]): SubmissionVerdict {
  if (results.every((r) => r.verdict === "OK")) return "OK";
  if (totalScore(results) > 0) return "PARTIAL";
  const failing = new Set(results.map((r) => r.verdict));
  for (const v of SEVERITY) if (failing.has(v)) return v as SubmissionVerdict;
  return "WA";
}

export function languageMultiplier(lang: Language, multipliers: TimeMultipliers): number {
  const m = multipliers[lang];
  return typeof m === "number" && m > 0 ? m : DEFAULT_MULTIPLIER[lang];
}

/**
 * Calibration factor from the benchmark measured in this sandbox. TLs were
 * set on a reference machine whose benchmark time is `refMs`; a slower
 * sandbox gets proportionally more time, never less, and at most `maxFactor`.
 * Without a reference (or a failed benchmark) the factor is 1.
 */
export function calibrationFactor(benchMs: number | null, refMs: number | null, maxFactor = 1.5): number {
  if (!benchMs || !refMs || benchMs <= 0 || refMs <= 0) return 1;
  const f = benchMs / refMs;
  return Math.round(Math.min(Math.max(f, 1), Math.max(maxFactor, 1)) * 1000) / 1000;
}

export function effectiveTimeLimitMs(
  baseMs: number,
  lang: Language,
  multipliers: TimeMultipliers,
  factor: number,
): number {
  return Math.ceil(baseMs * languageMultiplier(lang, multipliers) * factor);
}

/** Best single-submission score per problem id. */
export function bestScoreByProblem(
  rows: { problemId: number; score: number | null; status: string }[],
): Map<number, number> {
  const best = new Map<number, number>();
  for (const r of rows) {
    if (r.status !== "done" || r.score === null) continue;
    best.set(r.problemId, Math.max(best.get(r.problemId) ?? 0, r.score));
  }
  return best;
}
