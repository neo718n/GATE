import "server-only";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { informaticsEvents } from "@/lib/db/schema";
import { classifyUserAgent, countryFromHeaders, ipFromHeaders } from "@/lib/certificates/log";
import { decodeHeader, hashIpStable, referrerHost } from "@/lib/downloads/log";

// Page views of the public judge (/informatics) for /admin/informatics.

export const EVENT_KINDS = ["gate_view", "list_view", "problem_view", "profile_view"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

const DEDUPE_MS = 30 * 60_000;

export function isEventKind(v: unknown): v is EventKind {
  return typeof v === "string" && (EVENT_KINDS as readonly string[]).includes(v);
}

/** Geo fields from the Vercel edge headers (null when running locally). */
export function geoFromHeaders(headers: Headers) {
  return {
    countryCode: countryFromHeaders(headers),
    region: decodeHeader(headers.get("x-vercel-ip-country-region")),
    city: decodeHeader(headers.get("x-vercel-ip-city")),
  };
}

export interface LogEventArgs {
  kind: EventKind;
  problemId: number | null;
  studentId: number | null;
  visitorId: string | null;
  locale: string | null;
  headers: Headers;
}

/** Stores a page view unless the same visitor saw the same page in the last 30 minutes. Never throws. */
export async function logInformaticsEvent(a: LogEventArgs): Promise<void> {
  try {
    const ipHash = hashIpStable(ipFromHeaders(a.headers));
    const who = a.visitorId ? eq(informaticsEvents.visitorId, a.visitorId) : eq(informaticsEvents.ipHash, ipHash);
    const samePage =
      a.problemId === null ? isNull(informaticsEvents.problemId) : eq(informaticsEvents.problemId, a.problemId);
    const recent = await db
      .select({ id: informaticsEvents.id })
      .from(informaticsEvents)
      .where(
        and(
          eq(informaticsEvents.kind, a.kind),
          samePage,
          gt(informaticsEvents.createdAt, new Date(Date.now() - DEDUPE_MS)),
          a.studentId === null ? who : or(who, eq(informaticsEvents.studentId, a.studentId)),
        ),
      )
      .limit(1);
    if (recent.length > 0) return;

    await db.insert(informaticsEvents).values({
      kind: a.kind,
      problemId: a.problemId,
      studentId: a.studentId,
      visitorId: a.visitorId,
      ipHash,
      ...geoFromHeaders(a.headers),
      userAgentClass: classifyUserAgent(a.headers.get("user-agent")),
      referrerHost: referrerHost(a.headers),
      locale: a.locale,
    });
  } catch {
    // Analytics must never break the page.
  }
}
