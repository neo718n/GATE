// POST /api/informatics/track — page-view beacon of the public judge.
// Body: { kind: "gate_view" | "list_view" | "problem_view" | "profile_view", slug?: string, ref?: string }
// `ref` is document.referrer (the beacon's own Referer is always our page).
// Always answers 204; logging never blocks or fails the page.

import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { informaticsProblems } from "@/lib/db/schema";
import { VISITOR_COOKIE } from "@/lib/downloads/log";
import { LOCALE_COOKIE } from "@/lib/i18n/config";
import { isEventKind, logInformaticsEvent } from "@/lib/informatics/events";
import { studentJudgeOpen } from "@/lib/informatics/guard";
import { getStudent } from "@/lib/informatics/students";

export const runtime = "nodejs";

const VISITOR_ID_RE = /^[0-9a-f-]{36}$/;
const SLUG_RE = /^[a-z0-9-]{1,80}$/;

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

/** External referrer host, or null for direct visits and our own pages. */
function externalHost(ref: unknown, ownHost: string | null): string | null {
  if (typeof ref !== "string" || !ref) return null;
  try {
    const host = new URL(ref).host.slice(0, 100);
    return host && host !== ownHost ? host : null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const res = new NextResponse(null, { status: 204 });
  res.headers.set("Cache-Control", "no-store");
  if (!sameOrigin(req) || !studentJudgeOpen()) return res;

  let body: { kind?: unknown; slug?: unknown; ref?: unknown };
  try {
    body = await req.json();
  } catch {
    return res;
  }
  if (!isEventKind(body.kind)) return res;

  let problemId: number | null = null;
  if (body.kind === "problem_view") {
    if (typeof body.slug !== "string" || !SLUG_RE.test(body.slug)) return res;
    const [p] = await db
      .select({ id: informaticsProblems.id })
      .from(informaticsProblems)
      .where(and(eq(informaticsProblems.slug, body.slug), eq(informaticsProblems.published, true)))
      .limit(1);
    if (!p) return res;
    problemId = p.id;
  }

  const existing = req.cookies.get(VISITOR_COOKIE)?.value;
  const visitorId = existing && VISITOR_ID_RE.test(existing) ? existing : randomUUID();
  const student = body.kind === "gate_view" ? null : await getStudent();

  // The stored referrer is the page the visitor came from, not this beacon's.
  const headers = new Headers(req.headers);
  const ref = externalHost(body.ref, req.headers.get("host"));
  if (ref) headers.set("referer", `https://${ref}/`);
  else headers.delete("referer");

  await logInformaticsEvent({
    kind: body.kind,
    problemId,
    studentId: student?.id ?? null,
    visitorId,
    locale: req.cookies.get(LOCALE_COOKIE)?.value === "ru" ? "ru" : "en",
    headers,
  });

  if (visitorId !== existing) {
    res.cookies.set(VISITOR_COOKIE, visitorId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}
