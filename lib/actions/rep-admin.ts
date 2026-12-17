"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { writeAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/authz";
import { db } from "@/lib/db";
import { representatives } from "@/lib/db/schema";
import { sendReviewResult } from "@/lib/reps/emails";

export async function adminAddRepresentative(formData: FormData) {
  const session = await requireRole(["super_admin", "admin"]);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim();
  if (!email.includes("@") || name.length < 2) return { ok: false as const, error: "Name and a valid email are required." };
  const review = { status: "approved" as const, reviewedAt: new Date(), reviewedBy: session.user.id };
  await db
    .insert(representatives)
    .values({
      email,
      name,
      organization: String(formData.get("organization") ?? "").trim() || null,
      phone: String(formData.get("phone") ?? "").trim() || null,
      ...review,
    })
    .onConflictDoUpdate({
      target: representatives.email,
      set: { name, active: true, ...review, updatedAt: new Date() },
    });
  revalidatePath("/admin/representatives");
  return { ok: true as const };
}

/** Accepts or rejects a request. A rejected request can still be accepted later. */
export async function adminReviewRepresentative(id: number, accept: boolean) {
  const session = await requireRole(["super_admin", "admin"]);
  const [rep] = await db
    .update(representatives)
    .set({
      status: accept ? "approved" : "rejected",
      reviewedAt: new Date(),
      reviewedBy: session.user.id,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(representatives.id, id),
        accept ? inArray(representatives.status, ["pending", "rejected"]) : eq(representatives.status, "pending"),
      ),
    )
    .returning();
  revalidatePath("/admin/representatives");
  if (!rep) return { ok: false as const, emailed: false };
  await writeAuditLog(
    session.user.id,
    accept ? "representative.approved" : "representative.rejected",
    "representative",
    rep.id,
  );
  const emailed = await sendReviewResult(rep, accept).then(
    () => true,
    (e) => {
      console.error("Representative review email failed:", e);
      return false;
    },
  );
  return { ok: true as const, emailed };
}

export async function adminSetRepresentativeActive(id: number, active: boolean) {
  await requireRole(["super_admin", "admin"]);
  await db.update(representatives).set({ active, updatedAt: new Date() }).where(eq(representatives.id, id));
  revalidatePath("/admin/representatives");
}
