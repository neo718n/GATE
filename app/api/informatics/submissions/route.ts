// POST /api/informatics/submissions — submit a solution.
// Body: { problemId: number, language: "cpp" | "python", code: string, profile?: "user" | "student" }
// `profile` says which area submits: "student" = the public judge (/informatics,
// Informatics student session), "user" (default) = the dashboard (site account).
// Responds immediately with { id }; judging runs after the response (after()).

import { after, NextResponse, type NextRequest } from "next/server";
import { and, count, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { informaticsProblems, informaticsSubmissions } from "@/lib/db/schema";
import { viewerForRequest } from "@/lib/informatics/guard";
import { ownerValues, ownerWhere } from "@/lib/informatics/owner";
import { judgeConfig, MAX_CODE_BYTES } from "@/lib/judge/config";
import { expireStaleSubmissions, judgeSubmission } from "@/lib/judge/judge-submission";
import { maxScore } from "@/lib/judge/scoring";
import { LANGUAGES, type Language } from "@/lib/judge/types";

export const runtime = "nodejs";
// Judging (sandbox boot + compile + tests) runs inside this invocation via after().
export const maxDuration = 300;

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // same-origin fetches from older browsers omit it
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail(403, "Cross-origin request refused");

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail(400, "Invalid request body.");
  }
  const { problemId, language, code, profile } = (body ?? {}) as Record<string, unknown>;

  const viewer = await viewerForRequest(profile === "student" ? "student" : "user");
  if (!viewer) return fail(401, "Please sign in to submit.");

  if (typeof problemId !== "number" || !Number.isInteger(problemId)) return fail(400, "Unknown problem.");
  if (typeof language !== "string" || !LANGUAGES.includes(language as Language)) return fail(400, "Choose C++ or Python.");
  if (typeof code !== "string" || code.trim() === "") return fail(400, "Your code is empty.");
  const codeBytes = Buffer.byteLength(code, "utf8");
  if (codeBytes > MAX_CODE_BYTES) return fail(413, `Code is larger than ${MAX_CODE_BYTES / 1024} KB.`);
  if (code.includes("\u0000")) return fail(400, "Code contains a NUL character.");

  const problem = await db.query.informaticsProblems.findFirst({ where: eq(informaticsProblems.id, problemId) });
  if (!problem || (!problem.published && !viewer.isAdmin)) return fail(404, "Unknown problem.");

  const { owner } = viewer;
  const cfg = judgeConfig();
  await expireStaleSubmissions(owner);

  const [{ active }] = await db
    .select({ active: count() })
    .from(informaticsSubmissions)
    .where(and(ownerWhere(owner), inArray(informaticsSubmissions.status, ["queued", "running"])));
  if (active > 0) return fail(429, "Your previous submission is still being judged. Please wait for it to finish.");

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const [{ recent }] = await db
    .select({ recent: count() })
    .from(informaticsSubmissions)
    .where(and(ownerWhere(owner), gte(informaticsSubmissions.createdAt, hourAgo)));
  if (!viewer.isAdmin && recent >= cfg.maxPerHour) {
    return fail(429, `You can submit up to ${cfg.maxPerHour} times per hour. Please try again later.`);
  }

  let id: number;
  try {
    const [row] = await db
      .insert(informaticsSubmissions)
      .values({
        ...ownerValues(owner),
        problemId: problem.id,
        language,
        code,
        codeBytes,
        maxScore: maxScore(problem.subtasks),
      })
      .returning({ id: informaticsSubmissions.id });
    id = row.id;
  } catch (e) {
    // one_active_per_user / one_active_per_student: a parallel request won the race.
    const err = e as { code?: string; cause?: { code?: string; message?: string } };
    if (err?.code === "23505" || err?.cause?.code === "23505" || /one_active_per_/.test(String(err?.cause?.message ?? e))) {
      return fail(429, "Your previous submission is still being judged. Please wait for it to finish.");
    }
    throw e;
  }

  after(() => judgeSubmission(id));
  return NextResponse.json({ id }, { status: 202 });
}
