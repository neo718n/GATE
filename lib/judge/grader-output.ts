// Parsing of the grader's JSON lines. Pure and defensive: the grader runs in
// a sandbox next to untrusted code, so its output is validated, not trusted.

import type { TestResult, TestVerdict } from "./types";

const VERDICTS: ReadonlySet<TestVerdict> = new Set(["OK", "WA", "TLE", "MLE", "RE", "OLE"]);

/** Returns the last line of stdout that parses as a JSON object, or null. */
export function lastJsonLine(stdout: string): Record<string, unknown> | null {
  const lines = stdout.split(/\r?\n/).filter((l) => l.trim() !== "");
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const v = JSON.parse(lines[i]);
      if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
    } catch {
      // not JSON; keep looking
    }
  }
  return null;
}

export interface ParsedRun {
  truncated: boolean;
  tests: Map<string, Omit<TestResult, "name">>;
}

function nonNegInt(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
}

/**
 * Parses the output of "grader.py run". Unknown test names (not in
 * `knownTests`) and malformed entries are dropped, so they surface as SKIPPED.
 */
export function parseRunOutput(stdout: string, knownTests: ReadonlySet<string>): ParsedRun {
  const obj = lastJsonLine(stdout);
  if (!obj || obj.ok !== true || typeof obj.tests !== "object" || obj.tests === null) {
    throw new Error("Grader returned no valid result");
  }
  const tests = new Map<string, Omit<TestResult, "name">>();
  for (const [name, raw] of Object.entries(obj.tests as Record<string, unknown>)) {
    if (!knownTests.has(name) || !raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    if (typeof r.verdict !== "string" || !VERDICTS.has(r.verdict as TestVerdict)) continue;
    tests.set(name, {
      verdict: r.verdict as TestVerdict,
      timeMs: nonNegInt(r.timeMs),
      memoryKb: nonNegInt(r.memoryKb),
    });
  }
  return { truncated: obj.truncated === true, tests };
}
