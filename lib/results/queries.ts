import "server-only";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { applicationResults, applications, resultPublications } from "@/lib/db/schema";

/**
 * A representative's students with their results, for published programs only,
 * newest program first. `result` is null for students who have none.
 */
export async function publishedResults(representativeId: number) {
  const published = await db.query.resultPublications.findMany();
  if (!published.length) return [];
  const rows = await db
    .select({
      id: applications.id,
      editionSlug: applications.editionSlug,
      reference: applications.reference,
      firstName: applications.firstName,
      lastName: applications.lastName,
      grade: applications.grade,
      subject: applications.subject,
      result: applicationResults,
    })
    .from(applications)
    .leftJoin(applicationResults, eq(applicationResults.applicationId, applications.id))
    .where(
      and(
        eq(applications.representativeId, representativeId),
        ne(applications.status, "cancelled"),
        inArray(applications.editionSlug, published.map((p) => p.editionSlug)),
      ),
    )
    .orderBy(asc(applications.lastName), asc(applications.firstName));
  const slugs = [...new Set(rows.map((r) => r.editionSlug))].sort().reverse();
  return slugs.map((slug) => ({ slug, students: rows.filter((r) => r.editionSlug === slug) }));
}

export type ResultStudent = Awaited<ReturnType<typeof publishedResults>>[number]["students"][number];

/** One student's result, or undefined while it isn't published. The caller checks ownership. */
export async function publishedResult(applicationId: number, editionSlug: string) {
  const [publication, result] = await Promise.all([
    db.query.resultPublications.findFirst({ where: eq(resultPublications.editionSlug, editionSlug) }),
    db.query.applicationResults.findFirst({ where: eq(applicationResults.applicationId, applicationId) }),
  ]);
  return publication ? result : undefined;
}
