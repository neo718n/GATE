import { eq } from "drizzle-orm";
import { applicationInvoice } from "@/lib/applications/payment";
import { requireRole } from "@/lib/authz";
import { db } from "@/lib/db";
import { applications } from "@/lib/db/schema";
import { invoiceResponse } from "@/lib/reps/invoice-pdf";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireRole(["super_admin", "admin"]);
  const id = Number((await params).id);
  const app = Number.isInteger(id) ? await db.query.applications.findFirst({ where: eq(applications.id, id) }) : undefined;
  return invoiceResponse(app && (await applicationInvoice(app)));
}
