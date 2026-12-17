import { and, eq } from "drizzle-orm";
import { applicationInvoice } from "@/lib/applications/payment";
import { db } from "@/lib/db";
import { applications } from "@/lib/db/schema";
import { invoiceResponse } from "@/lib/reps/invoice-pdf";

/** The application number is easy to share, so the Stripe session id from the payment is needed too. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const app = await db.query.applications.findFirst({
    where: and(eq(applications.reference, q.get("ref") ?? ""), eq(applications.stripeCheckoutSessionId, q.get("session") ?? "")),
  });
  return invoiceResponse(app && (await applicationInvoice(app)));
}
