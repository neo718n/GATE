import Link from "next/link";
import { and, asc, eq, ne } from "drizzle-orm";
import { requireRole } from "@/lib/authz";
import { AWARD_LABELS } from "@/lib/awards";
import { db } from "@/lib/db";
import { applicationResults, applications, representatives, resultPublications } from "@/lib/db/schema";
import { getCurrentEdition, getEdition, getEditions } from "@/lib/editions";
import { ResultsToolbar } from "./client";

const th = "px-5 py-3";
const td = "px-5 py-3 align-top";

export default async function ProgramResultsPage({ searchParams }: { searchParams: Promise<{ program?: string }> }) {
  await requireRole(["super_admin", "admin"]);
  const edition = getEdition((await searchParams).program ?? "") ?? getCurrentEdition();
  const [rows, publication, used] = await Promise.all([
    db
      .select({ app: applications, result: applicationResults, rep: representatives.name })
      .from(applications)
      .leftJoin(applicationResults, eq(applicationResults.applicationId, applications.id))
      .leftJoin(representatives, eq(representatives.id, applications.representativeId))
      .where(and(eq(applications.editionSlug, edition.slug), ne(applications.status, "cancelled")))
      .orderBy(asc(applications.subject), asc(applications.grade), asc(applications.lastName)),
    db.query.resultPublications.findFirst({ where: eq(resultPublications.editionSlug, edition.slug) }),
    db.selectDistinct({ slug: applications.editionSlug }).from(applications),
  ]);
  const entered = rows.filter((r) => r.result).length;
  const programs = getEditions().filter((e) => e.slug === edition.slug || used.some((u) => u.slug === e.slug));

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-gate-gold">{edition.name}</span>
        <h1 className="font-serif text-4xl font-light text-foreground">Program results</h1>
        <p className="max-w-2xl text-sm text-foreground/60">
          Download the sheet, fill in scores and topics (for example &ldquo;5 of 8&rdquo;), save it as CSV and upload it. Never put
          questions or answer keys in it. Representatives see only their own students, and only after you publish.
        </p>
        {programs.length > 1 && (
          <nav className="mt-2 flex flex-wrap gap-4 text-sm">
            {programs.map((e) => (
              <Link
                key={e.slug}
                href={`/admin/program-results?program=${e.slug}`}
                className={e.slug === edition.slug ? "font-semibold text-foreground" : "text-foreground/60 hover:text-foreground"}
              >
                {e.name}
              </Link>
            ))}
          </nav>
        )}
      </div>

      <p className="text-sm text-foreground">
        <strong>
          {entered} of {rows.length}
        </strong>{" "}
        participants have a result.{" "}
        {publication ? (
          <span className="font-semibold text-green-700">
            Published on {publication.publishedAt.toLocaleDateString("en-GB")}. New uploads appear to representatives at once.
          </span>
        ) : (
          <span className="text-foreground/60">Not published yet.</span>
        )}
      </p>
      <ResultsToolbar slug={edition.slug} name={edition.name} published={!!publication} entered={entered} total={rows.length} />

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-border bg-muted/40 text-left text-[10px] uppercase tracking-[0.2em] text-foreground/55">
            <tr>
              <th className={th}>Participant</th>
              <th className={th}>Subject</th>
              <th className={th}>Representative</th>
              <th className={th}>Score</th>
              <th className={th}>Award</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ app, result, rep }) => (
              <tr key={app.id} className="border-b border-border last:border-0">
                <td className={td}>
                  <div className="font-semibold text-foreground">
                    {app.firstName} {app.lastName}
                  </div>
                  <div className="text-xs text-foreground/55">{app.reference}</div>
                </td>
                <td className={`${td} text-foreground/70`}>
                  {result?.subject ?? app.subject}, grade {app.grade}
                </td>
                <td className={`${td} text-foreground/70`}>{rep ?? "—"}</td>
                <td className={`${td} font-semibold tabular-nums text-foreground`}>{result ? `${result.score} / ${result.maxScore}` : "—"}</td>
                <td className={`${td} text-foreground/70`}>{result?.award ? AWARD_LABELS[result.award] : "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-12 text-center text-foreground/50">
                  No one registered for this program yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
