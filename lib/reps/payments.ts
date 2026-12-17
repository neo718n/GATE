import "server-only";
import { randomUUID } from "crypto";
import { and, asc, desc, eq, inArray, isNull, ne, or, type SQL } from "drizzle-orm";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import {
  accompanyingParents,
  applications,
  repPaymentItems,
  repPayments,
  repTeachers,
  type RepPayment,
} from "@/lib/db/schema";
import { sendApplicationConfirmation } from "@/lib/applications/email";
import { getEdition, isPast } from "@/lib/editions";
import { localizeEdition } from "@/lib/editions-ru";
import type { Locale } from "@/lib/i18n/config";
import { stripe } from "@/lib/stripe";
import { quote, type PersonKind, type Selection } from "./pricing";

// Payments for people registered by a representative.
//
// Two people can try to pay for the same student: the representative and the
// family. Only one checkout may be open per person, so starting a new one
// closes the others. If money still arrives twice, the second payment is kept
// and marked `needsReview` for a manual refund.

/** Everyone a representative has registered for one program, oldest first. */
export async function loadGroup(representativeId: number, editionSlug: string) {
  const [students, teachers] = await Promise.all([
    db.query.applications.findMany({
      where: and(
        eq(applications.representativeId, representativeId),
        eq(applications.editionSlug, editionSlug),
        ne(applications.status, "cancelled"),
      ),
      orderBy: [asc(applications.createdAt), asc(applications.id)],
      with: {
        parents: { where: isNull(accompanyingParents.cancelledAt), orderBy: asc(accompanyingParents.id) },
      },
    }),
    db.query.repTeachers.findMany({
      where: and(
        eq(repTeachers.representativeId, representativeId),
        eq(repTeachers.editionSlug, editionSlug),
        isNull(repTeachers.cancelledAt),
      ),
      orderBy: [asc(repTeachers.createdAt), asc(repTeachers.id)],
    }),
  ]);
  return { students, teachers };
}

export type Group = Awaited<ReturnType<typeof loadGroup>>;

/** The group reduced to what pricing needs. */
export function payables(group: Group) {
  return {
    students: group.students.map((s) => ({ id: s.id, paid: s.status === "paid" })),
    parents: group.students.flatMap((s) => s.parents.map((p) => ({ id: p.id, paid: !!p.paidAt }))),
    teachers: group.teachers.map((t) => ({ id: t.id, paid: !!t.paidAt })),
  };
}

/* ───────────────────────── Closing open checkouts ───────────────────────── */

async function pendingPaymentsFor(sel: Selection): Promise<RepPayment[]> {
  const targets: SQL[] = [];
  if (sel.students.length) targets.push(inArray(repPaymentItems.applicationId, sel.students));
  if (sel.parents.length) targets.push(inArray(repPaymentItems.parentId, sel.parents));
  if (sel.teachers.length) targets.push(inArray(repPaymentItems.teacherId, sel.teachers));
  if (!targets.length) return [];
  const rows = await db
    .selectDistinct({ id: repPaymentItems.paymentId })
    .from(repPaymentItems)
    .where(or(...targets));
  if (!rows.length) return [];
  return db.query.repPayments.findMany({
    where: and(inArray(repPayments.id, rows.map((r) => r.id)), eq(repPayments.status, "pending")),
  });
}

/**
 * Closes open checkouts that include any of these people, recording those that
 * turn out to be paid. Returns false when a payment is still being processed
 * by the bank, in which case nothing new should be started.
 */
export async function releasePayments(sel: Selection, exceptId?: string): Promise<boolean> {
  for (const payment of await pendingPaymentsFor(sel)) {
    if (payment.id === exceptId) continue;
    if (payment.stripeCheckoutSessionId) {
      let session = await stripe.checkout.sessions.retrieve(payment.stripeCheckoutSessionId);
      if (session.status === "open") {
        try {
          session = await stripe.checkout.sessions.expire(session.id);
        } catch {
          // It was completed a moment ago.
          session = await stripe.checkout.sessions.retrieve(session.id);
        }
      }
      if (session.payment_status === "paid") {
        await settleRepPayment(session);
        continue;
      }
      if (session.status !== "expired") return false;
    }
    await db
      .update(repPayments)
      .set({ status: "expired" })
      .where(and(eq(repPayments.id, payment.id), eq(repPayments.status, "pending")));
  }
  return true;
}

/* ───────────────────────── Starting a checkout ───────────────────────── */

export type CheckoutResult =
  | { ok: true; url: string }
  | { ok: false; reason: "nothing_to_pay" | "processing" | "closed" | "failed" };

const LINE_LABELS: Record<Locale, Record<PersonKind, string>> = {
  en: { student: "Student", parent: "Accompanying parent", teacher: "Teacher" },
  ru: { student: "Ученик", parent: "Сопровождающий родитель", teacher: "Учитель" },
};

export async function startRepCheckout(input: {
  representativeId: number;
  editionSlug: string;
  selection: Selection;
  payer: RepPayment["payer"];
  email?: string;
  locale: Locale;
  successUrl: string;
  cancelUrl: string;
}): Promise<CheckoutResult> {
  const base = getEdition(input.editionSlug);
  if (!base || isPast(base)) return { ok: false, reason: "closed" };
  const edition = localizeEdition(base, input.locale);

  // Keep only this representative's people, so nobody can close a checkout that isn't theirs.
  const own = payables(await loadGroup(input.representativeId, input.editionSlug));
  const mine = (kind: keyof Selection) => input.selection[kind].filter((id) => own[kind].some((p) => p.id === id));
  const selection: Selection = { students: mine("students"), parents: mine("parents"), teachers: mine("teachers") };
  if (!(await releasePayments(selection))) return { ok: false, reason: "processing" };

  // Prices come from the database as it is now, never from the browser.
  const q = quote(payables(await loadGroup(input.representativeId, input.editionSlug)), selection);
  if (!q.items.length) return { ok: false, reason: "nothing_to_pay" };

  const id = randomUUID();
  await db.batch([
    db.insert(repPayments).values({
      id,
      representativeId: input.representativeId,
      editionSlug: input.editionSlug,
      payer: input.payer,
      amountCents: q.totalCents,
    }),
    db.insert(repPaymentItems).values(
      q.items.map((i) => ({
        paymentId: id,
        kind: i.kind,
        applicationId: i.kind === "student" ? i.id : null,
        parentId: i.kind === "parent" ? i.id : null,
        teacherId: i.kind === "teacher" ? i.id : null,
        amountCents: i.amountCents,
      })),
    ),
  ]);
  const giveUp = async (reason: "processing" | "failed") => {
    await db
      .update(repPayments)
      .set({ status: "expired" })
      .where(and(eq(repPayments.id, id), eq(repPayments.status, "pending")));
    return { ok: false as const, reason };
  };

  // Someone else may have started paying between the first check and now.
  if (!(await releasePayments(selection, id))) return giveUp("processing");
  const after = quote(payables(await loadGroup(input.representativeId, input.editionSlug)), selection);
  if (after.totalCents !== q.totalCents || after.items.length !== q.items.length) return giveUp("failed");

  const kinds = (["student", "parent", "teacher"] as const)
    .map((kind) => ({ kind, items: q.items.filter((i) => i.kind === kind) }))
    .filter((g) => g.items.length);

  let session: Stripe.Checkout.Session;
  try {
    // G.A.T.E. absorbs the card fee, as it does for individual applications.
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      locale: input.locale,
      ...(input.email ? { customer_email: input.email, payment_intent_data: { receipt_email: input.email } } : {}),
      client_reference_id: id,
      line_items: kinds.map((g) => ({
        quantity: g.items.length,
        price_data: {
          currency: "usd",
          unit_amount: g.items[0].amountCents,
          product_data: {
            name: `${LINE_LABELS[input.locale][g.kind]} — ${edition.name}`,
            description: `${edition.city}, ${edition.dateLabel}`,
          },
        },
      })),
      metadata: { kind: "rep_payment", paymentId: id, locale: input.locale },
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
    });
  } catch (e) {
    console.error("Representative checkout failed:", e);
    return giveUp("failed");
  }

  const [attached] = await db
    .update(repPayments)
    .set({ stripeCheckoutSessionId: session.id })
    .where(and(eq(repPayments.id, id), eq(repPayments.status, "pending")))
    .returning({ id: repPayments.id });
  if (!attached || !session.url) {
    // A newer checkout replaced this one before it was ready.
    await stripe.checkout.sessions.expire(session.id).catch(() => {});
    return giveUp("failed");
  }
  return { ok: true, url: session.url };
}

/* ───────────────────────── Recording a payment ───────────────────────── */

/**
 * Marks everyone covered by a paid checkout as paid. Safe to run repeatedly:
 * the Stripe webhook and the return page may both call it.
 */
export async function settleRepPayment(session: Stripe.Checkout.Session): Promise<void> {
  const id = session.metadata?.paymentId;
  if (!id || session.payment_status !== "paid") return;
  const payment = await db.query.repPayments.findFirst({ where: eq(repPayments.id, id), with: { items: true } });
  if (!payment) throw new Error(`Representative payment ${id} not found`);

  if (payment.status !== "paid") {
    const now = new Date();
    const covered = { amountCents: 0, repPaymentId: id, paidAt: now };
    // One transaction: people already paid by another payment are left alone.
    await db.batch([
      db
        .update(repPayments)
        .set({ status: "paid", paidAt: now, stripePaymentIntentId: (session.payment_intent as string | null) ?? null })
        .where(eq(repPayments.id, id)),
      ...payment.items.map((i) => {
        const paid = { ...covered, amountCents: i.amountCents };
        if (i.applicationId) {
          return db
            .update(applications)
            .set({ ...paid, status: "paid", updatedAt: now })
            .where(and(eq(applications.id, i.applicationId), ne(applications.status, "paid")));
        }
        if (i.parentId) {
          return db
            .update(accompanyingParents)
            .set({ ...paid, cancelledAt: null })
            .where(and(eq(accompanyingParents.id, i.parentId), isNull(accompanyingParents.paidAt)));
        }
        return db
          .update(repTeachers)
          .set({ ...paid, cancelledAt: null })
          .where(and(eq(repTeachers.id, i.teacherId!), isNull(repTeachers.paidAt)));
      }),
    ]);
  }

  const ids = (key: "applicationId" | "parentId" | "teacherId") =>
    payment.items.flatMap((i) => (i[key] ? [i[key]] : []));
  const [students, parents, teachers] = await Promise.all([
    db.query.applications.findMany({ where: inArray(applications.id, ids("applicationId")) }),
    db.query.accompanyingParents.findMany({ where: inArray(accompanyingParents.id, ids("parentId")) }),
    db.query.repTeachers.findMany({ where: inArray(repTeachers.id, ids("teacherId")) }),
  ]);
  if ([...students, ...parents, ...teachers].some((p) => p.repPaymentId !== id) && !payment.needsReview) {
    console.error(`Representative payment ${id} covers someone already paid for — refund needed`);
    await db.update(repPayments).set({ needsReview: true }).where(eq(repPayments.id, id));
  }

  // Sent once per payment, even if an "application received" email went out earlier.
  if (payment.payer === "family" && payment.status !== "paid") {
    const locale: Locale = session.metadata?.locale === "ru" ? "ru" : "en";
    for (const s of students) {
      // The receipt shows the whole payment: the student and any parents on the link.
      await sendApplicationConfirmation({ ...s, amountCents: payment.amountCents, confirmationEmailSentAt: null }, locale).catch((e) => console.error("Application email failed:", e));
    }
  }
}

/** For return pages: records the payment if the visitor arrives before the webhook. */
export async function reconcilePending(where: SQL): Promise<void> {
  const pending = await db.query.repPayments.findMany({
    where: and(where, eq(repPayments.status, "pending")),
    orderBy: desc(repPayments.createdAt),
    limit: 5,
  });
  for (const p of pending) {
    if (!p.stripeCheckoutSessionId) continue;
    try {
      await settleRepPayment(await stripe.checkout.sessions.retrieve(p.stripeCheckoutSessionId));
    } catch (e) {
      console.error("Stripe reconcile failed:", e);
    }
  }
}
