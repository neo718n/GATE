// GET /api/informatics/submissions/:id — status polling for the owner (or an admin).

import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getCurrentSession } from "@/lib/authz";
import { db } from "@/lib/db";
import { informaticsSubmissions } from "@/lib/db/schema";
import { judgeAccessForRole } from "@/lib/informatics/access";
import { judgeConfig } from "@/lib/judge/config";
import { expireStaleSubmissions } from "@/lib/judge/judge-submission";
import { toSubmissionView } from "@/lib/informatics/view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const access = judgeAccessForRole((session.user as { role?: string }).role);

  const id = Number.parseInt((await params).id, 10);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const load = () => db.query.informaticsSubmissions.findFirst({ where: eq(informaticsSubmissions.id, id) });
  let sub = await load();
  if (!sub || (sub.userId !== session.user.id && !access.isAdmin)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const pending = sub.status === "queued" || sub.status === "running";
  if (pending && Date.now() - sub.createdAt.getTime() > judgeConfig().staleAfterMs) {
    await expireStaleSubmissions(sub.userId);
    sub = (await load()) ?? sub;
  }

  return NextResponse.json(toSubmissionView(sub), { headers: { "Cache-Control": "no-store" } });
}
