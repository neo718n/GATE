"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { accompanyingParents, applications, representatives, type Representative } from "@/lib/db/schema";
import { getCurrentEdition } from "@/lib/editions";
import { localizePath } from "@/lib/i18n/config";
import { getLocale } from "@/lib/i18n/server";
import { PARTNERS_URL, payUrl } from "@/lib/portal-urls";
import { hasAccess, requireRep } from "@/lib/reps/auth";
import type { BillTo } from "@/lib/reps/invoice";
import { cancelBankTransfer, startBankTransfer, startRepCheckout, type CheckoutResult, type PaymentFailure } from "@/lib/reps/payments";
import { billingSchema, fieldErrors } from "@/lib/reps/validation";

const ids = z.array(z.number().int().positive()).max(500);
const selectionSchema = z.object({ students: ids, parents: ids, teachers: ids });

/** Saves who the representative's invoices are made out to. Issued invoices keep their old details. */
export async function repSaveBilling(raw: unknown): Promise<{ ok: true } | { ok: false; errors: Record<string, string> }> {
  const rep = await requireRep();
  const parsed = billingSchema(await getLocale()).safeParse(raw);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  await db
    .update(representatives)
    .set({ ...parsed.data, billingRegNo: parsed.data.billingRegNo || null, updatedAt: new Date() })
    .where(eq(representatives.id, rep.id));
  revalidatePath("/rep", "layout");
  return { ok: true };
}

/** Null until the representative has filled in their invoice details. */
function repBillTo(rep: Representative): BillTo | null {
  if (!rep.billingName || !rep.billingAddress) return null;
  return {
    name: rep.billingName,
    lines: [
      rep.billingAddress,
      ...(rep.billingRegNo ? [`Registration No. ${rep.billingRegNo}`] : []),
      ...(rep.name === rep.billingName ? [] : [`Attn: ${rep.name}`]),
      rep.email,
    ],
  };
}

/** Issues an invoice for a bank transfer for the people the representative ticked. */
export async function repPayByTransfer(raw: unknown): Promise<{ ok: true; emailed: boolean } | PaymentFailure> {
  const rep = await requireRep();
  const parsed = selectionSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "nothing_to_pay" };
  const billTo = repBillTo(rep);
  if (!billTo) return { ok: false, reason: "billing" };
  const res = await startBankTransfer({
    representativeId: rep.id,
    editionSlug: getCurrentEdition().slug,
    selection: parsed.data,
    payer: "representative",
    billTo,
  });
  revalidatePath("/rep", "layout");
  return res;
}

export async function repCancelTransfer(id: string): Promise<{ ok: boolean }> {
  const rep = await requireRep();
  const ok = await cancelBankTransfer(String(id), rep.id);
  revalidatePath("/rep", "layout");
  return { ok };
}

/** The representative pays by card for the people they ticked. */
export async function repPay(raw: unknown): Promise<CheckoutResult> {
  const rep = await requireRep();
  const parsed = selectionSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "nothing_to_pay" };
  const billTo = repBillTo(rep);
  if (!billTo) return { ok: false, reason: "billing" };
  const locale = await getLocale();
  const page = `${PARTNERS_URL}${localizePath("/payments", locale)}`;
  // loadGroup() only returns this representative's people, so ids that belong
  // to someone else are dropped before anything is charged.
  return startRepCheckout({
    representativeId: rep.id,
    editionSlug: getCurrentEdition().slug,
    selection: parsed.data,
    payer: "representative",
    billTo,
    email: rep.email,
    locale,
    successUrl: `${page}?done=1`,
    cancelUrl: page,
  });
}

/** The family pays for one student, and any parents travelling with them. */
export async function familyPay(token: string): Promise<CheckoutResult> {
  const student = await db.query.applications.findFirst({
    where: eq(applications.payToken, String(token)),
    with: {
      representative: true,
      parents: { where: and(isNull(accompanyingParents.cancelledAt), isNull(accompanyingParents.paidAt)) },
    },
  });
  if (!student?.representative || student.status === "cancelled" || !hasAccess(student.representative)) {
    return { ok: false, reason: "closed" };
  }
  const locale = await getLocale();
  const url = new URL(payUrl(token));
  const page = `${url.origin}${localizePath(url.pathname, locale)}`;
  return startRepCheckout({
    representativeId: student.representative.id,
    editionSlug: student.editionSlug,
    selection: { students: [student.id], parents: student.parents.map((p) => p.id), teachers: [] },
    payer: "family",
    billTo: {
      name: student.guardianName,
      lines: [`Parent or guardian of ${student.firstName} ${student.lastName}`, `${student.city}, ${student.country}`, student.email],
    },
    email: student.email,
    locale,
    successUrl: `${page}?done=1`,
    cancelUrl: page,
  });
}
