"use server";

import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { accompanyingParents, applications } from "@/lib/db/schema";
import { getCurrentEdition } from "@/lib/editions";
import { localizePath } from "@/lib/i18n/config";
import { getLocale } from "@/lib/i18n/server";
import { PARTNERS_URL, payUrl } from "@/lib/portal-urls";
import { hasAccess, requireRep } from "@/lib/reps/auth";
import { startRepCheckout, type CheckoutResult } from "@/lib/reps/payments";

const ids = z.array(z.number().int().positive()).max(500);
const selectionSchema = z.object({ students: ids, parents: ids, teachers: ids });

/** The representative pays for the people they ticked. */
export async function repPay(raw: unknown): Promise<CheckoutResult> {
  const rep = await requireRep();
  const parsed = selectionSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "nothing_to_pay" };
  const locale = await getLocale();
  const page = `${PARTNERS_URL}${localizePath("/payments", locale)}`;
  // loadGroup() only returns this representative's people, so ids that belong
  // to someone else are dropped before anything is charged.
  return startRepCheckout({
    representativeId: rep.id,
    editionSlug: getCurrentEdition().slug,
    selection: parsed.data,
    payer: "representative",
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
    email: student.email,
    locale,
    successUrl: `${page}?done=1`,
    cancelUrl: page,
  });
}
