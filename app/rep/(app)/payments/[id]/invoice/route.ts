import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { repPayments } from "@/lib/db/schema";
import { getRepSession } from "@/lib/reps/auth";
import { invoiceResponse } from "@/lib/reps/invoice-pdf";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const rep = await getRepSession();
  if (!rep) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  return invoiceResponse(
    await db.query.repPayments.findFirst({ where: and(eq(repPayments.id, id), eq(repPayments.representativeId, rep.id)) }),
  );
}
