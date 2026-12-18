// GET /api/informatics/submissions/:id?profile=user|student — status polling
// for the owner (or an admin, dashboard area only).

import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { informaticsSubmissions } from "@/lib/db/schema";
import { viewerForRequest } from "@/lib/informatics/guard";
import { ownsSubmission, type JudgeOwner } from "@/lib/informatics/owner";
import { judgeConfig } from "@/lib/judge/config";
import { expireStaleSubmissions } from "@/lib/judge/judge-submission";
import { toSubmissionView } from "@/lib/informatics/view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const profile = req.nextUrl.searchParams.get("profile") === "student" ? "student" : "user";
  const viewer = await viewerForRequest(profile);
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = Number.parseInt((await params).id, 10);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const load = () => db.query.informaticsSubmissions.findFirst({ where: eq(informaticsSubmissions.id, id) });
  let sub = await load();
  if (!sub || (!ownsSubmission(viewer.owner, sub) && !viewer.isAdmin)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const pending = sub.status === "queued" || sub.status === "running";
  if (pending && Date.now() - sub.createdAt.getTime() > judgeConfig().staleAfterMs) {
    const owner: JudgeOwner = sub.studentId
      ? { kind: "student", studentId: sub.studentId }
      : { kind: "user", userId: sub.userId! };
    await expireStaleSubmissions(owner);
    sub = (await load()) ?? sub;
  }

  return NextResponse.json(toSubmissionView(sub), { headers: { "Cache-Control": "no-store" } });
}
