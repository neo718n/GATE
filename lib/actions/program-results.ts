"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { writeAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/authz";
import { db } from "@/lib/db";
import { applicationResults, applications, resultPublications } from "@/lib/db/schema";
import { getEdition } from "@/lib/editions";
import { readResults } from "@/lib/results/csv";

const refresh = () => {
  revalidatePath("/admin/program-results");
  revalidatePath("/rep", "layout");
};

/** Saves every row or, if anything is wrong, none of them. */
export async function adminImportResults(
  editionSlug: string,
  csv: string,
): Promise<{ ok: true; saved: number } | { ok: false; errors: string[] }> {
  const session = await requireRole(["super_admin", "admin"]);
  if (!getEdition(editionSlug)) return { ok: false, errors: ["Unknown program."] };
  const { rows, errors } = readResults(String(csv));
  if (errors.length) return { ok: false, errors };

  const people = await db.query.applications.findMany({
    where: and(
      eq(applications.editionSlug, editionSlug),
      ne(applications.status, "cancelled"),
      inArray(applications.reference, rows.map((r) => r.reference)),
    ),
    columns: { id: true, reference: true, subject: true },
  });
  const byReference = new Map(people.map((p) => [p.reference, p]));
  const missing = rows.filter((r) => !byReference.has(r.reference));
  if (missing.length) return { ok: false, errors: missing.map((r) => `${r.reference}: no such participant in this program.`) };

  await db
    .insert(applicationResults)
    .values(
      rows.map(({ reference, ...r }) => {
        const { id, subject } = byReference.get(reference)!;
        return { ...r, applicationId: id, subject };
      }),
    )
    .onConflictDoUpdate({
      target: applicationResults.applicationId,
      set: {
        score: sql`excluded.score`,
        maxScore: sql`excluded.max_score`,
        award: sql`excluded.award`,
        topics: sql`excluded.topics`,
        certificateCode: sql`excluded.certificate_code`,
        updatedAt: new Date(),
      },
    });
  await writeAuditLog(session.user.id, "program_results.imported", "edition", editionSlug, { rows: rows.length });
  refresh();
  return { ok: true, saved: rows.length };
}

export async function adminSetResultsPublished(editionSlug: string, published: boolean): Promise<{ ok: boolean }> {
  const session = await requireRole(["super_admin", "admin"]);
  if (!getEdition(editionSlug)) return { ok: false };
  if (published) {
    await db.insert(resultPublications).values({ editionSlug, publishedBy: session.user.id }).onConflictDoNothing();
  } else {
    await db.delete(resultPublications).where(eq(resultPublications.editionSlug, editionSlug));
  }
  await writeAuditLog(session.user.id, published ? "program_results.published" : "program_results.hidden", "edition", editionSlug);
  refresh();
  return { ok: true };
}
