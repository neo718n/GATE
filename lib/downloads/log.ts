import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { fileDownloads } from "@/lib/db/schema";
import { classifyUserAgent, countryFromHeaders, ipFromHeaders } from "@/lib/certificates/log";

export const VISITOR_COOKIE = "gate_vid";

/** Salted hash with a stable salt, so the same device counts once across days. */
export function hashIpStable(ip: string | null): string {
  const salt = process.env.IP_HASH_SALT ?? "";
  return createHash("sha256")
    .update(`${ip ?? "unknown"}|downloads|${salt}`)
    .digest("hex")
    .slice(0, 16);
}

export function decodeHeader(v: string | null): string | null {
  if (!v) return null;
  try {
    return decodeURIComponent(v).slice(0, 100);
  } catch {
    return v.slice(0, 100);
  }
}

export function referrerHost(headers: Headers): string | null {
  const ref = headers.get("referer");
  if (!ref) return null;
  try {
    return new URL(ref).host.slice(0, 100);
  } catch {
    return null;
  }
}

export interface DownloadLogArgs {
  fileId: string;
  subject: string | null;
  category: number | null;
  fileKind: string | null;
  locale: string | null;
  visitorId: string | null;
  headers: Headers;
}

export async function logDownload(a: DownloadLogArgs): Promise<void> {
  try {
    await db.insert(fileDownloads).values({
      fileId: a.fileId,
      subject: a.subject,
      category: a.category,
      fileKind: a.fileKind,
      locale: a.locale,
      visitorId: a.visitorId,
      ipHash: hashIpStable(ipFromHeaders(a.headers)),
      countryCode: countryFromHeaders(a.headers),
      region: decodeHeader(a.headers.get("x-vercel-ip-country-region")),
      city: decodeHeader(a.headers.get("x-vercel-ip-city")),
      userAgentClass: classifyUserAgent(a.headers.get("user-agent")),
      referrerHost: referrerHost(a.headers),
    });
  } catch {
    // Logging must never block the download.
  }
}
