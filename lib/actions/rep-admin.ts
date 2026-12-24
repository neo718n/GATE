"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { writeAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/authz";
import { db } from "@/lib/db";
import { repPayments, representatives } from "@/lib/db/schema";
import { sendReviewResult } from "@/lib/reps/emails";
import { settleBankTransfer } from "@/lib/reps/payments";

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

/**
 * Sets the prices agreed with one representative, in whole US dollars. An empty
 * field means the standard price. Already-paid people and issued invoices keep
 * the amount they were charged.
 */
export async function adminSetRepresentativePrices(id: number, formData: FormData): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await requireRole(["super_admin", "admin"]);
  const read = (key: string): number | null | undefined => {
    const raw = String(formData.get(key) ?? "").trim().replace(/^\$/, "");
    if (!raw) return null;
    if (!/^\d{1,5}$/.test(raw) || Number(raw) < 1 || Number(raw) > 10_000) return undefined;
    return Number(raw) * 100;
  };
  const prices = { studentPriceCents: read("student"), parentPriceCents: read("parent"), teacherPriceCents: read("teacher") };
  if (Object.values(prices).some((v) => v === undefined)) return { ok: false, error: "Enter whole dollars between 1 and 10,000, or leave a field empty." };
  const [rep] = await db
    .update(representatives)
    .set({ ...(prices as Record<keyof typeof prices, number | null>), updatedAt: new Date() })
    .where(eq(representatives.id, id))
    .returning({ id: representatives.id });
  if (!rep) return { ok: false, error: "Representative not found." };
  await writeAuditLog(session.user.id, "representative.prices_set", "representative", id, prices);
  revalidatePath("/admin/representatives", "layout");
  return { ok: true };
}

/** Confirms that a bank transfer arrived in full. Marks the people on the invoice as paid and emails the paid invoice. */
export async function adminConfirmTransfer(paymentId: string, formData: FormData): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await requireRole(["super_admin", "admin"]);
  const bankReference = String(formData.get("reference") ?? "").trim();
  const day = String(formData.get("date") ?? "");
  const paidAt = new Date(`${day}T04:00:00Z`); // midday in Hong Kong
  if (!/^[\x20-\x7E]{3,60}$/.test(bankReference)) return { ok: false, error: "Enter the bank's reference, in Latin characters." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(paidAt.getTime()) || paidAt.getTime() > Date.now() + 86_400_000) {
    return { ok: false, error: "Enter the date the money arrived." };
  }
  if (!(await settleBankTransfer(String(paymentId), { paidAt, bankReference, confirmedBy: session.user.id }))) {
    return { ok: false, error: "This transfer was already confirmed." };
  }
  const payment = await db.query.repPayments.findFirst({ where: eq(repPayments.id, paymentId) });
  await writeAuditLog(session.user.id, "representative.transfer_confirmed", "rep_payment", paymentId, {
    invoice: payment?.invoiceNumber,
    amountCents: payment?.amountCents,
    bankReference,
  });
  revalidatePath("/admin/representatives", "layout");
  return { ok: true };
}
