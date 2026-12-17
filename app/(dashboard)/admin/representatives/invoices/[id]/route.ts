import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/authz";
import { db } from "@/lib/db";
import { repPayments } from "@/lib/db/schema";
import { invoiceResponse } from "@/lib/reps/invoice-pdf";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireRole(["super_admin", "admin"]);
  return invoiceResponse(await db.query.repPayments.findFirst({ where: eq(repPayments.id, (await params).id) }));
}
