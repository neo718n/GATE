// Judges one stored submission end to end: claim it (queued -> running),
// run it in a sandbox, store the per-subtask results. Called from the submit
// route via next/server after(), so it runs after the response is sent.

import { and, eq, inArray, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { informaticsProblems, informaticsSubmissions } from "@/lib/db/schema";
import { ownerWhere, type JudgeOwner } from "@/lib/informatics/owner";
import { getPresignedDownloadUrl } from "@/lib/r2";
import { judgeConfig } from "./config";
import { judgeInSandbox } from "./sandbox";
import { aggregateSubtasks, overallVerdict, totalScore } from "./scoring";
import type { CheckerKind, Language } from "./types";

export async function judgeSubmission(submissionId: number): Promise<void> {
  // Atomic claim: only one worker may move a submission out of "queued".
  const [sub] = await db
    .update(informaticsSubmissions)
    .set({ status: "running", startedAt: new Date() })
    .where(and(eq(informaticsSubmissions.id, submissionId), eq(informaticsSubmissions.status, "queued")))
    .returning();
  if (!sub) return;

  try {
    const problem = await db.query.informaticsProblems.findFirst({
      where: eq(informaticsProblems.id, sub.problemId),
    });
    if (!problem) throw new Error("Problem not found");

    const testsUrl = await getPresignedDownloadUrl(problem.testsKey, 15 * 60);
    const out = await judgeInSandbox({
      language: sub.language as Language,
      code: sub.code,
      testsUrl,
      testsSha256: problem.testsSha256,
      subtasks: problem.subtasks,
      checker: problem.checker as CheckerKind,
      timeLimitMs: problem.timeLimitMs,
      memoryLimitMb: problem.memoryLimitMb,
      timeMultipliers: problem.timeMultipliers,
    });

    if (out.kind === "compile_error") {
      await db
        .update(informaticsSubmissions)
        .set({
          status: "done",
          verdict: "CE",
          score: 0,
          subtaskResults: null,
          compileLog: out.compileLog,
          judgeInfo: out.info,
          finishedAt: new Date(),
        })
        .where(eq(informaticsSubmissions.id, sub.id));
      return;
    }

    const subtaskResults = aggregateSubtasks(problem.subtasks, out.tests);
    await db
      .update(informaticsSubmissions)
      .set({
        status: out.truncated ? "error" : "done",
        verdict: out.truncated ? null : overallVerdict(subtaskResults),
        score: out.truncated ? null : totalScore(subtaskResults),
        subtaskResults,
        compileLog: out.compileLog || null,
        errorMessage: out.truncated ? "Judging time budget exceeded" : null,
        judgeInfo: out.info,
        finishedAt: new Date(),
      })
      .where(eq(informaticsSubmissions.id, sub.id));
  } catch (e) {
    console.error(`[judge] submission ${sub.id} failed`, e);
    await db
      .update(informaticsSubmissions)
      .set({
        status: "error",
        errorMessage: (e instanceof Error ? e.message : String(e)).slice(0, 500),
        finishedAt: new Date(),
      })
      .where(eq(informaticsSubmissions.id, sub.id));
  }
}

/**
 * Marks queued/running submissions that are older than the stale threshold
 * as failed (e.g. the function was killed mid-run), so they no longer block
 * the owner's one-active-submission slot.
 */
export async function expireStaleSubmissions(owner: JudgeOwner): Promise<void> {
  const cutoff = new Date(Date.now() - judgeConfig().staleAfterMs);
  await db
    .update(informaticsSubmissions)
    .set({ status: "error", errorMessage: "Judging did not finish in time", finishedAt: new Date() })
    .where(
      and(
        ownerWhere(owner),
        inArray(informaticsSubmissions.status, ["queued", "running"]),
        lt(informaticsSubmissions.createdAt, cutoff),
      ),
    );
}
