import "server-only";
import { cardFeeLabel } from "@/lib/reps/card-fee";
import { and, eq, isNull, ne } from "drizzle-orm";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { applications, type Application } from "@/lib/db/schema";
import { getEdition } from "@/lib/editions";
import type { Locale } from "@/lib/i18n/config";
import { familyBillTo, invoiceProgramme, studentItem } from "@/lib/reps/invoice";
import { renderInvoice, type InvoicedPayment } from "@/lib/reps/invoice-pdf";
import { freeInvoiceNumber } from "@/lib/reps/payments";
import { sendApplicationConfirmation } from "./email";

// Payments by families who apply on the website without a representative.

/**
 * Records a paid checkout and emails the confirmation with the invoice. The
 * webhook and the success page may both call it; only the first one does
 * anything.
 */
export async function settleApplication(id: number, session: Stripe.Checkout.Session, locale: Locale): Promise<void> {
  if (session.payment_status !== "paid") return;
  const now = new Date();
  const [app] = await db
    .update(applications)
    .set({ status: "paid", paidAt: now, stripePaymentIntentId: (session.payment_intent as string | null) ?? null, updatedAt: now })
    .where(and(eq(applications.id, id), ne(applications.status, "paid")))
    .returning();
  if (!app) return;
  try {
    // Without an invoice the confirmation still goes out; it can be downloaded later.
    const invoice = await applicationInvoice(app)
      .then(async (p) => p && { filename: `${p.invoiceNumber}.pdf`, content: (await renderInvoice(p)).toString("base64") })
      .catch((e) => void console.error(`Invoice for application ${app.reference} failed:`, e));
    await sendApplicationConfirmation(app, locale, invoice ?? undefined);
  } catch (e) {
    console.error("Application email failed:", e);
  }
}

/**
 * The invoice of a paid individual application, issued the first time it is
 * needed. That also covers people who paid before invoices existed.
 */
export async function applicationInvoice(app: Application): Promise<InvoicedPayment | undefined> {
  const edition = getEdition(app.editionSlug);
  if (app.source !== "individual" || app.status !== "paid" || !app.amountCents || !edition) return undefined;
  // The amount charged includes the card fee; payments made before 18 December 2026 have none.
  const net = Math.min(app.amountCents, (edition.price?.amount ?? Infinity) * 100);
  let { invoice, invoiceNumber } = app;
  if (!invoice || !invoiceNumber) {
    await db
      .update(applications)
      .set({
        invoiceNumber: await freeInvoiceNumber(),
        invoice: {
          billTo: familyBillTo(app),
          programme: invoiceProgramme(edition),
          items: [studentItem(app, net), ...(net < app.amountCents ? [{ description: cardFeeLabel(app.amountCents - net, app.amountCents, "en"), amountCents: app.amountCents - net }] : [])],
          freeTeachers: [],
        },
      })
      .where(and(eq(applications.id, app.id), isNull(applications.invoiceNumber)));
    ({ invoice, invoiceNumber } = (await db.query.applications.findFirst({ where: eq(applications.id, app.id) }))!);
  }
  return {
    id: app.reference,
    status: "paid",
    method: "card",
    invoice,
    invoiceNumber,
    paidAt: app.paidAt,
    createdAt: app.createdAt,
    stripePaymentIntentId: app.stripePaymentIntentId,
    bankReference: null,
  };
}
