import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { LOCALE_COOKIE } from "@/lib/i18n/config";
import { getPresignedDownloadUrl } from "@/lib/r2";
import { findSampleFile } from "@/lib/samples-2027";
import { logDownload, VISITOR_COOKIE } from "@/lib/downloads/log";

// Public, anonymous download of a GATE 2027 sample paper.
// 1. log the download (file, country/region/city, anonymous visitor id),
// 2. redirect to a 5-minute presigned R2 URL, so every download passes through here.
export const dynamic = "force-dynamic";

const VISITOR_ID_RE = /^[0-9a-f-]{36}$/;

export async function GET(req: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  const file = findSampleFile(fileId);
  if (!file) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const jar = await cookies();
  const existing = jar.get(VISITOR_COOKIE)?.value;
  const visitorId = existing && VISITOR_ID_RE.test(existing) ? existing : randomUUID();
  const locale = jar.get(LOCALE_COOKIE)?.value === "ru" ? "ru" : "en";

  await logDownload({
    fileId: file.id,
    subject: file.subject,
    category: file.category,
    fileKind: file.kind,
    locale,
    visitorId,
    headers: req.headers,
  });

  let url: string;
  try {
    url = await getPresignedDownloadUrl(file.key, 300, file.filename);
  } catch {
    return NextResponse.json({ error: "File temporarily unavailable" }, { status: 503 });
  }

  const res = NextResponse.redirect(url, 302);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex");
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
