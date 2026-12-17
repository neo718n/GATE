import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { repPayments } from "@/lib/db/schema";
import { invoiceResponse } from "@/lib/reps/invoice-pdf";

/** Only a payment made by the family itself, for the student this link belongs to. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const payment = await db.query.repPayments.findFirst({
    where: and(eq(repPayments.id, id), eq(repPayments.payer, "family")),
    with: {
      items: {
        with: { application: { columns: { payToken: true } }, parent: { with: { application: { columns: { payToken: true } } } } },
      },
    },
  });
  const own = payment?.items.some((i) => (i.application ?? i.parent?.application)?.payToken === token);
  return invoiceResponse(own ? payment : undefined);
}
