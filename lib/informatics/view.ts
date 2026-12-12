// What a student may see of a submission (shared by the polling route and
// the server-rendered pages). Internal failure details stay server-side.

import type { InformaticsSubmission } from "@/lib/db/schema";
import type { Language, SubmissionStatus, SubtaskResult } from "@/lib/judge/types";

const PUBLIC_ERRORS = new Set(["Judging time budget exceeded", "Judging did not finish in time"]);

export interface SubmissionView {
  id: number;
  problemId: number;
  language: Language;
  status: SubmissionStatus;
  verdict: string | null;
  score: number | null;
  maxScore: number;
  subtaskResults: SubtaskResult[] | null;
  compileLog: string | null;
  error: string | null;
  timeLimitMs: number | null;
  toolchain: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export function toSubmissionView(s: InformaticsSubmission): SubmissionView {
  return {
    id: s.id,
    problemId: s.problemId,
    language: s.language as Language,
    status: s.status,
    verdict: s.verdict,
    score: s.score,
    maxScore: s.maxScore,
    subtaskResults: s.subtaskResults ?? null,
    compileLog: s.compileLog,
    error:
      s.status === "error"
        ? PUBLIC_ERRORS.has(s.errorMessage ?? "")
          ? s.errorMessage
          : "The judge could not process this submission. Please submit again."
        : null,
    timeLimitMs: s.judgeInfo?.timeLimitMs || null,
    toolchain: s.judgeInfo?.toolchain ?? null,
    createdAt: s.createdAt.toISOString(),
    finishedAt: s.finishedAt ? s.finishedAt.toISOString() : null,
  };
}

export const VERDICT_LABELS: Record<string, string> = {
  OK: "Accepted",
  PARTIAL: "Partial score",
  CE: "Compilation error",
  WA: "Wrong answer",
  TLE: "Time limit exceeded",
  MLE: "Memory limit exceeded",
  RE: "Runtime error",
  OLE: "Output limit exceeded",
  SKIPPED: "Not run",
};
