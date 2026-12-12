// Judge configuration. Every knob has a safe default; see
// docs/INFORMATICS_JUDGE.md for the env vars.

function intEnv(name: string, fallback: number): number {
  const v = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

function floatEnv(name: string, fallback: number): number {
  const v = Number.parseFloat(process.env[name] ?? "");
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

/** Max accepted source size (bytes, UTF-8). */
export const MAX_CODE_BYTES = 64 * 1024;

/**
 * Staged rollout via INFORMATICS_JUDGE_ENABLED:
 *   unset / anything else → "off"   (no nav link, pages 404, submit refused)
 *   "admin"               → "admin" (admins and super admins only, for testing)
 *   "1"                   → "on"    (participants too)
 */
export type JudgeMode = "off" | "admin" | "on";

export function judgeMode(): JudgeMode {
  const v = process.env.INFORMATICS_JUDGE_ENABLED;
  return v === "1" ? "on" : v === "admin" ? "admin" : "off";
}

export function judgeConfig() {
  return {
    /** Snapshot with g++ preinstalled; without it every run apt-installs g++ (slow). */
    snapshotId: process.env.JUDGE_SANDBOX_SNAPSHOT || null,
    /** Hard lifetime of one sandbox. */
    sandboxTimeoutMs: intEnv("JUDGE_SANDBOX_TIMEOUT_MS", 5 * 60 * 1000),
    /** Time budget for running tests inside the sandbox. */
    runBudgetSec: intEnv("JUDGE_RUN_BUDGET_SEC", 180),
    /** Benchmark CPU ms on the reference machine; unset = no calibration (factor 1). */
    calibrationRefMs: intEnv("JUDGE_CALIBRATION_REF_MS", 0) || null,
    calibrationMax: floatEnv("JUDGE_CALIBRATION_MAX", 1.5),
    /** Submissions per user per rolling hour. */
    maxPerHour: intEnv("JUDGE_MAX_SUBMISSIONS_PER_HOUR", 20),
    /** A queued/running submission older than this is marked as failed. */
    staleAfterMs: intEnv("JUDGE_STALE_AFTER_MS", 10 * 60 * 1000),
  };
}
