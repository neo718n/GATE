import { and, asc, eq, ne } from "drizzle-orm";
import { requireRole } from "@/lib/authz";
import { db } from "@/lib/db";
import { applicationResults, applications } from "@/lib/db/schema";
import { getEdition } from "@/lib/editions";
import { FIXED_COLUMNS, csvResponse } from "@/lib/results/csv";

/** Every participant of a program, with the results entered so far, ready to fill in. */
export async function GET(request: Request) {
  await requireRole(["super_admin", "admin"]);
  const edition = getEdition(new URL(request.url).searchParams.get("program") ?? "");
  if (!edition) return new Response("Unknown program", { status: 404 });
  const rows = await db
    .select({ app: applications, result: applicationResults })
    .from(applications)
    .leftJoin(applicationResults, eq(applicationResults.applicationId, applications.id))
    .where(and(eq(applications.editionSlug, edition.slug), ne(applications.status, "cancelled")))
    .orderBy(asc(applications.subject), asc(applications.grade), asc(applications.lastName));
  const entered = [...new Set(rows.flatMap((r) => r.result?.topics.map((t) => t.name) ?? []))];
  const topics = entered.length ? entered : ["Topic 1", "Topic 2", "Topic 3"];

  return csvResponse(
    [
      [...FIXED_COLUMNS, ...topics],
      ...rows.map(({ app, result }) => [
        app.reference,
        `${app.firstName} ${app.lastName}`,
        app.subject,
        app.grade,
        result?.score,
        result?.maxScore,
        result?.award?.replace("_", " "),
        result?.certificateCode,
        ...topics.map((name) => {
          const t = result?.topics.find((x) => x.name === name);
          return t ? `${t.correct} of ${t.total}` : "";
        }),
      ]),
    ],
    `gate-results-${edition.slug}.csv`,
  );
}
