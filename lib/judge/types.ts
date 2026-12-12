// Shared types for the Informatics judge. Pure: no runtime imports, so the
// schema, the grader orchestration, the UI and the tests can all use them.

export const LANGUAGES = ["cpp", "python"] as const;
export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<Language, string> = {
  cpp: "C++ 20 (g++)",
  python: "Python 3",
};

export type CheckerKind = "ncmp" | "wcmp";

/** Verdict of one test run. SKIPPED = not run (subtask already failed). */
export type TestVerdict = "OK" | "WA" | "TLE" | "MLE" | "RE" | "OLE" | "SKIPPED";

/** Overall verdict of a submission (shown as the headline). */
export type SubmissionVerdict = "OK" | "PARTIAL" | "CE" | Exclude<TestVerdict, "OK" | "SKIPPED">;

export type SubmissionStatus = "queued" | "running" | "done" | "error";

/** A subtask as stored on the problem row (test names resolved from index.json). */
export interface ProblemSubtask {
  index: number;
  points: number;
  constraints: string | null;
  /** Statement's "Additional constraints" cell, KaTeX-rendered HTML. */
  constraintsHtml?: string;
  /** Statement's "Required subtasks" cell, e.g. "0, 1" or "–". */
  required?: string;
  /** Test names (e.g. "01") in run order; includes tests of required subtasks. */
  tests: string[];
}

export interface ProblemExample {
  input: string;
  output: string;
}

/** Per-language time multipliers from meta.json (cpp = 1). */
export type TimeMultipliers = Partial<Record<Language | string, number>>;

export interface TestResult {
  name: string;
  verdict: TestVerdict;
  /** CPU time (user + sys) in ms, null if not run. */
  timeMs: number | null;
  /** Peak RSS in KB, null if not run. */
  memoryKb: number | null;
}

export interface SubtaskResult {
  index: number;
  points: number;
  maxPoints: number;
  /** "OK" when every test passed, else the first failing verdict. */
  verdict: TestVerdict;
  tests: TestResult[];
}

export interface JudgeInfo {
  sandboxId?: string;
  /** CPU-speed factor applied to the time limit (>= 1). */
  calibrationFactor: number;
  /** Benchmark CPU ms measured in this sandbox (for tuning the reference). */
  benchMs: number | null;
  /** Effective per-test CPU limit after language multiplier + calibration. */
  timeLimitMs: number;
  compileMs: number | null;
  totalMs: number;
  /** e.g. "g++ 13.3.0, Python 3.14.0" as reported inside the sandbox. */
  toolchain?: string;
}
