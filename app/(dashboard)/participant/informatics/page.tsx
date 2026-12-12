import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { ArrowUpRight } from "lucide-react";
import { db } from "@/lib/db";
import { informaticsProblems, informaticsSubmissions } from "@/lib/db/schema";
import { requireJudgeAccess } from "@/lib/informatics/guard";
import { CATEGORY_GRADES, formatSeconds, INFORMATICS_CATEGORIES } from "@/lib/informatics/labels";
import { bestScoreByProblem } from "@/lib/judge/scoring";
import { cn } from "@/lib/utils";

export const metadata = { title: "Informatics · Sample problems" };

export default async function InformaticsProblemsPage({
  searchParams,
}: {
  searchParams: Promise<{ cat?: string }>;
}) {
  const { session, isAdmin } = await requireJudgeAccess();
  const { cat } = await searchParams;
  const category = INFORMATICS_CATEGORIES.find((c) => String(c) === cat) ?? 4;

  const problems = await db
    .select({
      id: informaticsProblems.id,
      slug: informaticsProblems.slug,
      problemSet: informaticsProblems.problemSet,
      slot: informaticsProblems.slot,
      title: informaticsProblems.title,
      points: informaticsProblems.points,
      timeLimitMs: informaticsProblems.timeLimitMs,
      memoryLimitMb: informaticsProblems.memoryLimitMb,
      published: informaticsProblems.published,
    })
    .from(informaticsProblems)
    .where(
      isAdmin
        ? eq(informaticsProblems.category, category)
        : and(eq(informaticsProblems.category, category), eq(informaticsProblems.published, true)),
    )
    .orderBy(asc(informaticsProblems.problemSet), asc(informaticsProblems.slot));

  const mine = problems.length
    ? await db
        .select({
          problemId: informaticsSubmissions.problemId,
          score: informaticsSubmissions.score,
          status: informaticsSubmissions.status,
        })
        .from(informaticsSubmissions)
        .where(
          and(
            eq(informaticsSubmissions.userId, session.user.id),
            inArray(
              informaticsSubmissions.problemId,
              problems.map((p) => p.id),
            ),
          ),
        )
    : [];
  const best = bestScoreByProblem(mine);
  const tried = new Set(mine.map((m) => m.problemId));

  const sets = ["A", "B"].map((s) => ({ set: s, items: problems.filter((p) => p.problemSet === s) }));
  const earned = problems.reduce((s, p) => s + (best.get(p.id) ?? 0), 0);
  const possible = problems.reduce((s, p) => s + p.points, 0);

  return (
    <div className="flex flex-col gap-8 max-w-4xl">
      <div className="flex flex-col gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-gate-gold">Informatics</span>
        <h1 className="font-serif text-4xl font-light text-foreground">Sample problems</h1>
        <p className="text-sm font-light text-foreground/60 mt-1 max-w-2xl">
          The two GATE 2027 sample sets for your category. Submit C++ or Python; every subtask is scored on hidden
          tests, exactly as in the Final.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border">
        <nav className="flex gap-1" aria-label="Category">
          {INFORMATICS_CATEGORIES.map((c) => (
            <Link
              key={c}
              href={`/participant/informatics?cat=${c}`}
              aria-current={c === category ? "page" : undefined}
              className={cn(
                "flex flex-col gap-0.5 px-4 pb-3 pt-1 border-b-2 -mb-px transition-colors",
                c === category
                  ? "border-gate-gold text-foreground"
                  : "border-transparent text-foreground/45 hover:text-foreground",
              )}
            >
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em]">Category {c}</span>
              <span className="text-[11px] font-light">{CATEGORY_GRADES[c]}</span>
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-5 pb-3">
          {possible > 0 && (
            <span className="text-xs font-light text-foreground/60">
              <span className="font-serif text-lg text-foreground tabular-nums">{earned}</span> / {possible} points
            </span>
          )}
          <Link
            href="/participant/informatics/submissions"
            className="text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/60 hover:text-gate-gold transition-colors"
          >
            My submissions
          </Link>
        </div>
      </div>

      {problems.length === 0 ? (
        <div className="border border-border bg-card px-6 py-12 text-center">
          <p className="text-sm font-light text-foreground/50">No problems for Category {category} yet.</p>
        </div>
      ) : (
        sets.map(({ set, items }) =>
          items.length === 0 ? null : (
            <section key={set} className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">Set {set}</p>
                <p className="text-[11px] font-light text-foreground/40">
                  {items.reduce((s, p) => s + p.points, 0)} points
                </p>
              </div>
              <ol className="flex flex-col border border-border bg-card divide-y divide-border">
                {items.map((p) => {
                  const score = best.get(p.id);
                  const full = score === p.points;
                  return (
                    <li key={p.id}>
                      <Link
                        href={`/participant/informatics/${p.slug}`}
                        className="group grid grid-cols-[3rem_1fr_auto] items-center gap-4 px-5 py-4 hover:bg-muted/40 transition-colors"
                      >
                        <span className="font-serif text-2xl font-light text-foreground/30 tabular-nums">{p.slot}</span>
                        <span className="flex flex-col gap-1 min-w-0">
                          <span className="flex items-center gap-2 text-sm text-foreground">
                            <span className="truncate">{p.title}</span>
                            {!p.published && (
                              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-foreground/40 border border-border px-1.5 py-0.5">
                                Draft
                              </span>
                            )}
                          </span>
                          <span className="text-[11px] font-light text-foreground/45">
                            {formatSeconds(p.timeLimitMs)} · {p.memoryLimitMb} MB · {p.points} points
                          </span>
                        </span>
                        <span className="flex items-center gap-4">
                          <span className="flex flex-col items-end gap-1.5 w-24">
                            <span
                              className={cn(
                                "text-xs tabular-nums",
                                full ? "text-green-600" : score ? "text-gate-gold" : "text-foreground/35",
                              )}
                            >
                              {tried.has(p.id) ? `${score ?? 0} / ${p.points}` : "Not tried"}
                            </span>
                            <span className="h-[3px] w-full bg-muted overflow-hidden" aria-hidden>
                              <span
                                className={cn("block h-full", full ? "bg-green-600" : "bg-gate-gold")}
                                style={{ width: `${((score ?? 0) / p.points) * 100}%` }}
                              />
                            </span>
                          </span>
                          <ArrowUpRight className="h-4 w-4 text-foreground/25 group-hover:text-gate-gold transition-colors" />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>
          ),
        )
      )}
    </div>
  );
}
