import "server-only";
import fs from "node:fs";
import path from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { EdSquareInvoicePDF } from "@/components/invoices/edsquare-invoice-pdf";
import type { RepPayment } from "@/lib/db/schema";
import { invoiceDate } from "./invoice";

const logo = () =>
  `data:image/png;base64,${fs.readFileSync(path.join(process.cwd(), "public/partners/edsquare-transparent.png")).toString("base64")}`;

export type InvoicedPayment = Pick<
  RepPayment,
  "id" | "status" | "method" | "invoice" | "invoiceNumber" | "paidAt" | "createdAt" | "stripePaymentIntentId" | "bankReference"
>;

/** True when this payment has an invoice to show: paid, or waiting for a bank transfer. */
export const hasInvoice = (p: Pick<RepPayment, "status" | "method" | "invoiceNumber">) =>
  !!p.invoiceNumber && (p.status === "paid" || (p.status === "pending" && p.method === "bank"));

export async function renderInvoice(p: InvoicedPayment): Promise<Buffer> {
  const { invoice, invoiceNumber, paidAt } = p;
  if (!invoice || !invoiceNumber || !hasInvoice(p)) throw new Error(`Payment ${p.id} has no invoice`);
  return renderToBuffer(
    <EdSquareInvoicePDF
      logo={logo()}
      data={{
        ...invoice,
        number: invoiceNumber,
        // A transfer is invoiced before it is paid; a card payment at the moment it is paid.
        issuedOn: invoiceDate(p.method === "bank" ? p.createdAt : (paidAt ?? p.createdAt)),
        payment: paidAt
          ? {
              paidOn: invoiceDate(paidAt),
              method: p.method === "bank" ? "Bank transfer" : "Card, processed by Stripe",
              reference: (p.method === "bank" ? p.bankReference : p.stripePaymentIntentId) ?? p.id,
            }
          : undefined,
      }}
    />,
  );
}

export async function invoiceResponse(p: InvoicedPayment | undefined): Promise<Response> {
  if (!p || !hasInvoice(p)) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(await renderInvoice(p)), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${p.invoiceNumber}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
