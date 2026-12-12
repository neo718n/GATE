// POST /api/informatics/submissions — submit a solution.
// Body: { problemId: number, language: "cpp" | "python", code: string }
// Responds immediately with { id }; judging runs after the response (after()).

import { after, NextResponse, type NextRequest } from "next/server";
import { and, count, eq, gte, inArray } from "drizzle-orm";
import { getCurrentSession } from "@/lib/authz";
import { db } from "@/lib/db";
import { informaticsProblems, informaticsSubmissions } from "@/lib/db/schema";
import { judgeAccessForRole } from "@/lib/informatics/access";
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

  const session = await getCurrentSession();
  if (!session) return fail(401, "Please sign in to submit.");
  if (!session.user.emailVerified) return fail(403, "Please verify your email first.");
  const access = judgeAccessForRole((session.user as { role?: string }).role);
  if (!access.canUse) return fail(403, "The Informatics judge is not available yet.");

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail(400, "Invalid request body.");
  }
  const { problemId, language, code } = (body ?? {}) as Record<string, unknown>;
  if (typeof problemId !== "number" || !Number.isInteger(problemId)) return fail(400, "Unknown problem.");
  if (typeof language !== "string" || !LANGUAGES.includes(language as Language)) return fail(400, "Choose C++ or Python.");
  if (typeof code !== "string" || code.trim() === "") return fail(400, "Your code is empty.");
  const codeBytes = Buffer.byteLength(code, "utf8");
  if (codeBytes > MAX_CODE_BYTES) return fail(413, `Code is larger than ${MAX_CODE_BYTES / 1024} KB.`);
  if (code.includes("\u0000")) return fail(400, "Code contains a NUL character.");

  const problem = await db.query.informaticsProblems.findFirst({ where: eq(informaticsProblems.id, problemId) });
  if (!problem || (!problem.published && !access.isAdmin)) return fail(404, "Unknown problem.");

  const userId = session.user.id;
  const cfg = judgeConfig();
  await expireStaleSubmissions(userId);

  const [{ active }] = await db
    .select({ active: count() })
    .from(informaticsSubmissions)
    .where(and(eq(informaticsSubmissions.userId, userId), inArray(informaticsSubmissions.status, ["queued", "running"])));
  if (active > 0) return fail(429, "Your previous submission is still being judged. Please wait for it to finish.");

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const [{ recent }] = await db
    .select({ recent: count() })
    .from(informaticsSubmissions)
    .where(and(eq(informaticsSubmissions.userId, userId), gte(informaticsSubmissions.createdAt, hourAgo)));
  if (!access.isAdmin && recent >= cfg.maxPerHour) {
    return fail(429, `You can submit up to ${cfg.maxPerHour} times per hour. Please try again later.`);
  }

  let id: number;
  try {
    const [row] = await db
      .insert(informaticsSubmissions)
      .values({
        userId,
        problemId: problem.id,
        language,
        code,
        codeBytes,
        maxScore: maxScore(problem.subtasks),
      })
      .returning({ id: informaticsSubmissions.id });
    id = row.id;
  } catch (e) {
    // informatics_submissions_one_active_per_user: a parallel request won the race.
    const err = e as { code?: string; cause?: { code?: string; message?: string } };
    if (err?.code === "23505" || err?.cause?.code === "23505" || String(err?.cause?.message ?? e).includes("one_active_per_user")) {
      return fail(429, "Your previous submission is still being judged. Please wait for it to finish.");
    }
    throw e;
  }

  after(() => judgeSubmission(id));
  return NextResponse.json({ id }, { status: 202 });
}
