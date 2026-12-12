// Runs one submission in a fresh Vercel Sandbox and returns raw per-test
// results. The sandbox is single-use: created per submission, always stopped
// (and deleted) in `finally`, 1 vCPU, short timeout, network locked to
// "deny-all" before any contestant code is compiled or run.

import { Sandbox } from "@vercel/sandbox";
import { judgeConfig } from "./config";
import { GRADER_PY } from "./grader-script";
import { lastJsonLine, parseRunOutput } from "./grader-output";
import { calibrationFactor, effectiveTimeLimitMs } from "./scoring";
import type { CheckerKind, JudgeInfo, Language, ProblemSubtask, TestResult, TimeMultipliers } from "./types";

const INBOX = "/tmp/judge-in";

export interface SandboxJudgeInput {
  language: Language;
  code: string;
  /** Presigned GET URL of the problem's test tarball (short expiry). */
  testsUrl: string;
  testsSha256: string;
  subtasks: ProblemSubtask[];
  checker: CheckerKind;
  timeLimitMs: number;
  memoryLimitMb: number;
  timeMultipliers: TimeMultipliers;
}

export type SandboxJudgeOutput =
  | { kind: "compile_error"; compileLog: string; info: JudgeInfo }
  | {
      kind: "judged";
      compileLog: string;
      truncated: boolean;
      tests: Map<string, Omit<TestResult, "name">>;
      info: JudgeInfo;
    };

function credentials() {
  const { VERCEL_TOKEN, VERCEL_TEAM_ID, VERCEL_PROJECT_ID } = process.env;
  // On Vercel the SDK authenticates with the deployment's OIDC token; the
  // access-token trio is only for running the judge elsewhere.
  return VERCEL_TOKEN && VERCEL_TEAM_ID && VERCEL_PROJECT_ID
    ? { token: VERCEL_TOKEN, teamId: VERCEL_TEAM_ID, projectId: VERCEL_PROJECT_ID }
    : {};
}

async function grader(sandbox: Sandbox, args: string[], timeoutMs: number) {
  const r = await sandbox.runCommand({
    cmd: "python3",
    args: ["-I", `${INBOX}/grader.py`, ...args],
    sudo: true,
    timeoutMs,
  });
  const stdout = await r.stdout();
  return { exitCode: r.exitCode, stdout, json: lastJsonLine(stdout) };
}

export async function judgeInSandbox(input: SandboxJudgeInput): Promise<SandboxJudgeOutput> {
  const cfg = judgeConfig();
  const t0 = Date.now();
  const testsHost = new URL(input.testsUrl).hostname;

  const base = {
    resources: { vcpus: 1 },
    timeout: cfg.sandboxTimeoutMs,
    persistent: false,
    tags: { app: "gate-informatics-judge" },
    ...credentials(),
  };
  // With a snapshot, g++ is already there: only the test bucket is reachable.
  // Without one, apt needs the internet until the toolchain is installed.
  const sandbox = cfg.snapshotId
    ? await Sandbox.create({
        ...base,
        source: { type: "snapshot", snapshotId: cfg.snapshotId },
        networkPolicy: { allow: [testsHost] },
      })
    : await Sandbox.create({ ...base, networkPolicy: "allow-all" });

  try {
    if (!cfg.snapshotId) {
      const install = await sandbox.runCommand({
        cmd: "sh",
        args: ["-c", "command -v g++ >/dev/null || (apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq g++)"],
        sudo: true,
        timeoutMs: 180_000,
      });
      if (install.exitCode !== 0) throw new Error("Toolchain install failed");
      await sandbox.update({ networkPolicy: { allow: [testsHost] } });
    }

    const sourceName = input.language === "cpp" ? "sol.cpp" : "sol.py";
    await sandbox.mkDir(INBOX);
    await sandbox.writeFiles([
      { path: `${INBOX}/grader.py`, content: Buffer.from(GRADER_PY), mode: 0o600 },
      { path: `${INBOX}/${sourceName}`, content: Buffer.from(input.code, "utf8"), mode: 0o600 },
      { path: `${INBOX}/url.txt`, content: Buffer.from(input.testsUrl), mode: 0o600 },
    ]);

    const setup = await grader(sandbox, ["setup", INBOX, input.language], 60_000);
    if (setup.json?.ok !== true) throw new Error("Sandbox setup failed");
    const toolchain = typeof setup.json.toolchain === "string" ? setup.json.toolchain : undefined;

    const fetched = await grader(sandbox, ["fetch", `${INBOX}/url.txt`, input.testsSha256], 180_000);
    if (fetched.json?.ok !== true) throw new Error(`Test download failed: ${String(fetched.json?.error ?? "unknown")}`);

    // Fail closed: no contestant code runs unless the network is cut.
    await sandbox.update({ networkPolicy: "deny-all" });

    const compiled = await grader(sandbox, ["compile", input.language], 90_000);
    if (!compiled.json) throw new Error("Compile step returned no result");
    const compileLog = typeof compiled.json?.log === "string" ? compiled.json.log : "";
    const compileMs = typeof compiled.json?.ms === "number" ? compiled.json.ms : null;
    if (compiled.json?.ok !== true) {
      return {
        kind: "compile_error",
        compileLog: compileLog || "Compilation failed.",
        info: { calibrationFactor: 1, benchMs: null, timeLimitMs: 0, compileMs, totalMs: Date.now() - t0, toolchain, sandboxId: sandbox.name },
      };
    }

    const bench = await grader(sandbox, ["calibrate"], 90_000);
    const benchMs = typeof bench.json?.benchMs === "number" ? bench.json.benchMs : null;
    const factor = calibrationFactor(benchMs, cfg.calibrationRefMs, cfg.calibrationMax);
    const tl = effectiveTimeLimitMs(input.timeLimitMs, input.language, input.timeMultipliers, factor);

    const plan = {
      language: input.language,
      timeLimitMs: tl,
      memoryLimitMb: input.memoryLimitMb,
      checker: input.checker,
      budgetSec: cfg.runBudgetSec,
      subtasks: input.subtasks.map((s) => s.tests),
    };
    await sandbox.writeFiles([{ path: `${INBOX}/plan.json`, content: Buffer.from(JSON.stringify(plan)), mode: 0o600 }]);

    const run = await grader(sandbox, ["run", `${INBOX}/plan.json`], (cfg.runBudgetSec + 60) * 1000);
    const known = new Set(input.subtasks.flatMap((s) => s.tests));
    const parsed = parseRunOutput(run.stdout, known);

    return {
      kind: "judged",
      compileLog,
      truncated: parsed.truncated,
      tests: parsed.tests,
      info: { calibrationFactor: factor, benchMs, timeLimitMs: tl, compileMs, totalMs: Date.now() - t0, toolchain, sandboxId: sandbox.name },
    };
  } finally {
    await sandbox.stop().catch((e) => console.error("[judge] sandbox stop failed", e));
    await sandbox.delete().catch((e) => console.error("[judge] sandbox delete failed", e));
  }
}
