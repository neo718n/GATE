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
  representatives,
  type RepPayment,
} from "@/lib/db/schema";
import { sendApplicationConfirmation } from "@/lib/applications/email";
import { getEdition, isPast } from "@/lib/editions";
import { localizeEdition } from "@/lib/editions-ru";
import type { Locale } from "@/lib/i18n/config";
import { stripe } from "@/lib/stripe";
import { addCardFee, cardFeeLabel } from "./card-fee";
import { cardRate } from "./card-rate";
import { sendInvoice } from "./emails";
import { bankTransfer, invoiceItems, invoiceNumber, invoiceProgramme, type BankDetails, type BillTo } from "./invoice";
import { quote, repPrices, type PersonKind, type Prices, type Quote, type Selection } from "./pricing";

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

/** The prices agreed with this representative, or the standard ones. */
export async function pricesFor(representativeId: number): Promise<Prices> {
  const rep = await db.query.representatives.findFirst({
    where: eq(representatives.id, representativeId),
    columns: { studentPriceCents: true, parentPriceCents: true, teacherPriceCents: true },
  });
  return repPrices(rep ?? {});
}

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

/** Why a new payment can't start: the bank is still processing one, or an unpaid invoice is open. */
export type Blocked = "processing" | "invoiced";

/**
 * Closes open checkouts that include any of these people, recording those that
 * turn out to be paid. Returns why nothing new should be started, or null. An
 * invoice awaiting a bank transfer is never closed here: the money may be on
 * its way, so only the representative can cancel it.
 */
export async function releasePayments(sel: Selection, exceptId?: string): Promise<Blocked | null> {
  const pending = (await pendingPaymentsFor(sel)).filter((p) => p.id !== exceptId);
  if (pending.some((p) => p.method === "bank")) return "invoiced";
  for (const payment of pending) {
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
        await settleCheckout(session);
        continue;
      }
      if (session.status !== "expired") return "processing";
    }
    await expire(payment.id);
  }
  return null;
}

const expire = (id: string) =>
  db
    .update(repPayments)
    .set({ status: "expired" })
    .where(and(eq(repPayments.id, id), eq(repPayments.status, "pending")));

/* ───────────────────────── Starting a payment ───────────────────────── */

export type PaymentFailure = { ok: false; reason: "nothing_to_pay" | "closed" | "failed" | "billing" | Blocked };
export type CheckoutResult = { ok: true; url: string } | PaymentFailure;

type PaymentInput = {
  representativeId: number;
  editionSlug: string;
  selection: Selection;
  payer: RepPayment["payer"];
  billTo: BillTo;
};

/**
 * Records a pending payment with its price and invoice, after closing any
 * other open checkout for the same people.
 */
async function openPayment(input: PaymentInput, bank?: BankDetails): Promise<{ ok: true; payment: RepPayment; quote: Quote; feeCents: number } | PaymentFailure> {
  const edition = getEdition(input.editionSlug);
  if (!edition || isPast(edition)) return { ok: false, reason: "closed" };

  // Keep only this representative's people, so nobody can close a checkout that isn't theirs.
  const own = payables(await loadGroup(input.representativeId, input.editionSlug));
  const mine = (kind: keyof Selection) => input.selection[kind].filter((id) => own[kind].some((p) => p.id === id));
  const selection: Selection = { students: mine("students"), parents: mine("parents"), teachers: mine("teachers") };
  const blocked = await releasePayments(selection);
  if (blocked) return { ok: false, reason: blocked };

  // Prices come from the database as it is now, never from the browser.
  const [group, prices] = await Promise.all([loadGroup(input.representativeId, input.editionSlug), pricesFor(input.representativeId)]);
  const q = quote(payables(group), selection, prices);
  if (!q.items.length) return { ok: false, reason: "nothing_to_pay" };

  // The payer covers the card fee, so our price arrives in full. Transfers have none.
  const feeCents = bank ? 0 : addCardFee(q.totalCents, await cardRate()).feeCents;
  const id = randomUUID();
  const [[payment]] = await db.batch([
    db
      .insert(repPayments)
      .values({
        id,
        representativeId: input.representativeId,
        editionSlug: input.editionSlug,
        payer: input.payer,
        method: bank ? "bank" : "card",
        amountCents: q.totalCents + feeCents,
        invoiceNumber: await freeInvoiceNumber(),
        invoice: {
          billTo: input.billTo,
          programme: invoiceProgramme(edition),
          items: [...invoiceItems(group, q), ...(feeCents ? [{ description: cardFeeLabel(feeCents, q.totalCents + feeCents, "en"), amountCents: feeCents }] : [])],
          bank,
          freeTeachers: q.freeTeachers,
        },
      })
      .returning(),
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

  // Someone else may have started paying between the first check and now.
  const late = await releasePayments(selection, id);
  const after = quote(payables(await loadGroup(input.representativeId, input.editionSlug)), selection, await pricesFor(input.representativeId));
  if (late || after.totalCents !== q.totalCents || after.items.length !== q.items.length) {
    await expire(id);
    return { ok: false, reason: late ?? "failed" };
  }
  return { ok: true, payment, quote: q, feeCents };
}

/** Representatives' payments and individual applications share one set of numbers. */
export async function freeInvoiceNumber(): Promise<string> {
  for (;;) {
    const number = invoiceNumber();
    const used = await Promise.all([
      db.query.repPayments.findFirst({ where: eq(repPayments.invoiceNumber, number), columns: { id: true } }),
      db.query.applications.findFirst({ where: eq(applications.invoiceNumber, number), columns: { id: true } }),
    ]);
    if (!used.some(Boolean)) return number;
  }
}

const LINE_LABELS: Record<Locale, Record<PersonKind, string>> = {
  en: { student: "Student", parent: "Accompanying parent", teacher: "Teacher" },
  ru: { student: "Ученик", parent: "Сопровождающий родитель", teacher: "Учитель" },
};

/** Card payment, by the representative or by a family. */
export async function startRepCheckout(
  input: PaymentInput & { email?: string; locale: Locale; successUrl: string; cancelUrl: string },
): Promise<CheckoutResult> {
  const opened = await openPayment(input);
  if (!opened.ok) return opened;
  const { quote: q, feeCents, payment: { id } } = opened;
  const edition = localizeEdition(getEdition(input.editionSlug)!, input.locale);
  const giveUp = async () => {
    await expire(id);
    return { ok: false as const, reason: "failed" as const };
  };

  const kinds = (["student", "parent", "teacher"] as const)
    .map((kind) => ({ kind, items: q.items.filter((i) => i.kind === kind) }))
    .filter((g) => g.items.length);

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      locale: input.locale,
      ...(input.email ? { customer_email: input.email, payment_intent_data: { receipt_email: input.email } } : {}),
      client_reference_id: id,
      line_items: [...kinds.map((g) => ({
        quantity: g.items.length,
        price_data: {
          currency: "usd",
          unit_amount: g.items[0].amountCents,
          product_data: {
            name: `${LINE_LABELS[input.locale][g.kind]} — ${edition.name}`,
            description: `${edition.city}, ${edition.dateLabel}`,
          },
        },
      })), {
        quantity: 1,
        price_data: { currency: "usd", unit_amount: feeCents, product_data: { name: cardFeeLabel(feeCents, q.totalCents + feeCents, input.locale) } },
      }],
      metadata: { kind: "rep_payment", paymentId: id, locale: input.locale },
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
    });
  } catch (e) {
    console.error("Representative checkout failed:", e);
    return giveUp();
  }

  const [attached] = await db
    .update(repPayments)
    .set({ stripeCheckoutSessionId: session.id })
    .where(and(eq(repPayments.id, id), eq(repPayments.status, "pending")))
    .returning({ id: repPayments.id });
  if (!attached || !session.url) {
    // A newer checkout replaced this one before it was ready.
    await stripe.checkout.sessions.expire(session.id).catch(() => {});
    return giveUp();
  }
  return { ok: true, url: session.url };
}

/** Issues an invoice to be paid by bank transfer, and emails it to the representative. */
export async function startBankTransfer(input: PaymentInput): Promise<{ ok: true; emailed: boolean } | PaymentFailure> {
  const edition = getEdition(input.editionSlug);
  const bank = edition && bankTransfer(edition);
  if (!bank) return { ok: false, reason: "closed" };
  const opened = await openPayment(input, bank);
  if (!opened.ok) return opened;
  return { ok: true, emailed: await emailInvoice(opened.payment) };
}

/** Cancels an unpaid bank invoice, so its people can be paid for another way. */
export async function cancelBankTransfer(id: string, representativeId: number): Promise<boolean> {
  const rows = await db
    .update(repPayments)
    .set({ status: "expired" })
    .where(
      and(
        eq(repPayments.id, id),
        eq(repPayments.representativeId, representativeId),
        eq(repPayments.method, "bank"),
        eq(repPayments.status, "pending"),
      ),
    )
    .returning({ id: repPayments.id });
  return rows.length > 0;
}

/** Sends the invoice to whoever pays. Never throws: it can always be downloaded. */
async function emailInvoice(payment: RepPayment): Promise<boolean> {
  try {
    await sendInvoice(payment, payment.payer === "family" ? await familyEmail(payment.id) : await repEmail(payment.representativeId));
    return true;
  } catch (e) {
    console.error(`Invoice email for payment ${payment.id} failed:`, e);
    return false;
  }
}

const repEmail = async (id: number) =>
  (await db.query.representatives.findFirst({ where: eq(representatives.id, id), columns: { email: true } }))!.email;

/** A family pays for one student and the parents travelling with them. */
async function familyEmail(paymentId: string): Promise<string> {
  const [item] = await db.query.repPaymentItems.findMany({
    where: eq(repPaymentItems.paymentId, paymentId),
    with: { application: { columns: { email: true } }, parent: { with: { application: { columns: { email: true } } } } },
    limit: 1,
  });
  return (item.application ?? item.parent!.application).email;
}

/* ───────────────────────── Recording a payment ───────────────────────── */

/** Records a paid Stripe checkout. The webhook and the return page may both call it. */
export async function settleCheckout(session: Stripe.Checkout.Session): Promise<void> {
  const id = session.metadata?.paymentId;
  if (!id || session.payment_status !== "paid") return;
  await settlePayment(
    id,
    { paidAt: new Date(), stripePaymentIntentId: (session.payment_intent as string | null) ?? null },
    session.metadata?.locale === "ru" ? "ru" : "en",
  );
}

/** Records that a bank transfer arrived, also for an invoice cancelled in the meantime. */
export async function settleBankTransfer(id: string, proof: { paidAt: Date; bankReference: string; confirmedBy: string }): Promise<boolean> {
  const payment = await db.query.repPayments.findFirst({
    where: and(eq(repPayments.id, id), eq(repPayments.method, "bank"), ne(repPayments.status, "paid")),
  });
  if (!payment) return false;
  await settlePayment(id, proof);
  return true;
}

/** Marks everyone covered by a payment as paid. Safe to run repeatedly. */
async function settlePayment(
  id: string,
  proof: { paidAt: Date } & Partial<Pick<RepPayment, "stripePaymentIntentId" | "bankReference" | "confirmedBy">>,
  locale: Locale = "en",
): Promise<void> {
  const payment = await db.query.repPayments.findFirst({ where: eq(repPayments.id, id), with: { items: true } });
  if (!payment) throw new Error(`Representative payment ${id} not found`);

  if (payment.status !== "paid") {
    const { paidAt } = proof;
    const now = new Date();
    const covered = { repPaymentId: id, paidAt };
    // One transaction: people already paid by another payment are left alone.
    await db.batch([
      db
        .update(repPayments)
        .set({ status: "paid", ...proof })
        .where(and(eq(repPayments.id, id), ne(repPayments.status, "paid"))),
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

  // Whoever stamps the payment first sends the emails, so they go out once.
  const [toNotify] = await db
    .update(repPayments)
    .set({ receiptSentAt: new Date() })
    .where(and(eq(repPayments.id, id), isNull(repPayments.receiptSentAt)))
    .returning();
  if (!toNotify) return;
  if (payment.payer === "family") {
    for (const s of students) {
      // Shows the whole payment, and goes out even if an "application received" email did earlier.
      await sendApplicationConfirmation({ ...s, amountCents: payment.amountCents, confirmationEmailSentAt: null }, locale).catch((e) =>
        console.error("Application email failed:", e),
      );
    }
  }
  if (toNotify.invoiceNumber) await emailInvoice(toNotify);
}

/** For return pages: records the payment if the visitor arrives before the webhook. */
export async function reconcilePending(where: SQL): Promise<void> {
  const pending = await db.query.repPayments.findMany({
    where: and(where, eq(repPayments.status, "pending"), eq(repPayments.method, "card")),
    orderBy: desc(repPayments.createdAt),
    limit: 5,
  });
  for (const p of pending) {
    if (!p.stripeCheckoutSessionId) continue;
    try {
      await settleCheckout(await stripe.checkout.sessions.retrieve(p.stripeCheckoutSessionId));
    } catch (e) {
      console.error("Stripe reconcile failed:", e);
    }
  }
}
