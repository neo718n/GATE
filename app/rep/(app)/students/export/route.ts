import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { applications } from "@/lib/db/schema";
import { getRepSession } from "@/lib/reps/auth";
import { csvResponse } from "@/lib/results/csv";

const COLUMNS = [
  ["reference", "Application"],
  ["firstName", "First name"],
  ["lastName", "Last name"],
  ["dateOfBirth", "Date of birth"],
  ["gender", "Gender"],
  ["country", "Country"],
  ["city", "City"],
  ["school", "School"],
  ["grade", "Grade"],
  ["subject", "Subject"],
  ["email", "Email"],
  ["contactMethod", "Contact via"],
  ["contactValue", "Contact"],
  ["guardianName", "Guardian"],
  ["guardianPhone", "Guardian phone"],
  ["paidAt", "Paid on"],
  ["createdAt", "Added"],
] as const;

export async function GET() {
  const rep = await getRepSession();
  if (!rep) return new Response("Unauthorized", { status: 401 });
  const rows = await db.query.applications.findMany({
    where: and(eq(applications.representativeId, rep.id), ne(applications.status, "cancelled")),
    orderBy: desc(applications.createdAt),
  });
  return csvResponse(
    [COLUMNS.map(([, h]) => h), ...rows.map((r) => COLUMNS.map(([k]) => r[k]))],
    `gate-students-${new Date().toISOString().slice(0, 10)}.csv`,
  );
}
