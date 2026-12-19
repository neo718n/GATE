import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { db } from "@/lib/db";
import { informaticsProblems, informaticsSubmissions } from "@/lib/db/schema";
import { CATEGORY_GRADES, formatSeconds, INFORMATICS_CATEGORIES, VERDICT_HEX } from "@/lib/informatics/labels";
import { ownerWhere, type JudgeViewer } from "@/lib/informatics/owner";
import { bestScoreByProblem } from "@/lib/judge/scoring";
import type { SubtaskResult } from "@/lib/judge/types";
import { cn } from "@/lib/utils";

const OK = VERDICT_HEX.OK;
const GOLD = "#C9993A";

/** `cat` is the raw ?cat= value; anything unknown shows Category 4. */
export async function ProblemList({ viewer, cat }: { viewer: JudgeViewer; cat?: string }) {
  const { isAdmin, base } = viewer;
  const category = INFORMATICS_CATEGORIES.find((c) => String(c) === cat) ?? 4;

  const problems = await db
    .select({
      id: informaticsProblems.id,
      slug: informaticsProblems.slug,
      problemSet: informaticsProblems.problemSet,
      slot: informaticsProblems.slot,
      title: informaticsProblems.title,
      points: informaticsProblems.points,
      subtasks: informaticsProblems.subtasks,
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
          subtaskResults: informaticsSubmissions.subtaskResults,
          createdAt: informaticsSubmissions.createdAt,
        })
        .from(informaticsSubmissions)
        .where(
          and(
            ownerWhere(viewer.owner),
            inArray(
              informaticsSubmissions.problemId,
              problems.map((p) => p.id),
            ),
          ),
        )
    : [];
  const best = bestScoreByProblem(mine);
  const tried = new Set(mine.map((m) => m.problemId));

  // Subtask results of the best finished submission per problem, for the segmented bar.
  const bestRuns = new Map<number, SubtaskResult[]>();
  for (const m of mine) {
    if (m.status !== "done" || m.score === null || !m.subtaskResults) continue;
    if (m.score >= (best.get(m.problemId) ?? 0) && !bestRuns.has(m.problemId)) bestRuns.set(m.problemId, m.subtaskResults);
  }

  // "Continue": the latest unfinished problem you worked on, else the first one not tried.
  const latest = [...mine].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const unfinished = latest.find((m) => {
    const p = problems.find((x) => x.id === m.problemId);
    return p && (best.get(p.id) ?? 0) < p.points;
  });
  const next =
    problems.find((p) => p.id === unfinished?.problemId) ?? problems.find((p) => !tried.has(p.id) && p.published);
  const nextIsResume = !!unfinished && next?.id === unfinished.problemId;

  const sets = ["A", "B", "C"].map((s) => ({ set: s, items: problems.filter((p) => p.problemSet === s) }));
  const earned = problems.reduce((s, p) => s + (best.get(p.id) ?? 0), 0);
  const possible = problems.reduce((s, p) => s + p.points, 0);
  const solved = problems.filter((p) => best.get(p.id) === p.points).length;

  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <div className="flex flex-col gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-gate-gold">Informatics</span>
        <h1 className="font-serif text-4xl font-light text-foreground">Sample problems</h1>
        <p className="mt-1 max-w-2xl text-sm font-light text-foreground/60">
          The three GATE 2027 sample sets for your category. Submit C++ or Python; every subtask is scored on hidden
          tests, exactly as in the Final.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border">
        <nav className="flex gap-1" aria-label="Category">
          {INFORMATICS_CATEGORIES.map((c) => (
            <Link
              key={c}
              href={`${base}?cat=${c}`}
              aria-current={c === category ? "page" : undefined}
              className={cn(
                "-mb-px flex flex-col gap-0.5 border-b-2 px-4 pb-3 pt-1 transition-colors",
                c === category ? "border-gate-gold text-foreground" : "border-transparent text-foreground/45 hover:text-foreground",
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
              <span className="font-serif text-lg text-foreground lining-nums tabular-nums">{earned}</span> / {possible} points
              <span className="mx-2 text-foreground/25">·</span>
              {solved} / {problems.length} solved
            </span>
          )}
          <Link
            href={`${base}/submissions`}
            className="text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/60 transition-colors hover:text-gate-gold"
          >
            My submissions
          </Link>
        </div>
      </div>

      {next && (
        <Link
          href={`${base}/${next.slug}`}
          className="group relative flex items-center justify-between gap-6 overflow-hidden border border-gate-gold/40 bg-gradient-to-r from-gate-gold/[0.10] via-gate-gold/[0.04] to-transparent px-6 py-5 transition-colors hover:border-gate-gold"
        >
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-gate-gold">
              {nextIsResume ? "Continue where you left off" : tried.size === 0 ? "Start here" : "Up next"}
            </span>
            <span className="truncate font-serif text-2xl font-light text-foreground lining-nums">
              Set {next.problemSet} · {next.slot}. {next.title}
            </span>
            <span className="text-[11px] font-light text-foreground/50">
              {nextIsResume ? `${best.get(next.id) ?? 0} / ${next.points} points so far` : `${next.points} points · ${formatSeconds(next.timeLimitMs)} · ${next.memoryLimitMb} MB`}
            </span>
          </span>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gate-gold text-white transition-transform group-hover:translate-x-1">
            <ArrowRight className="h-5 w-5" />
          </span>
        </Link>
      )}

      {problems.length === 0 ? (
        <div className="border border-border bg-card px-6 py-12 text-center">
          <p className="text-sm font-light text-foreground/50">No problems for Category {category} yet.</p>
        </div>
      ) : (
        sets.map(({ set, items }) => {
          if (items.length === 0) return null;
          const setPossible = items.reduce((s, p) => s + p.points, 0);
          const setEarned = items.reduce((s, p) => s + (best.get(p.id) ?? 0), 0);
          return (
            <section key={set} className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">Set {set}</p>
                <span className="flex items-center gap-3">
                  <span className="h-1 w-24 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <span
                      className="block h-full rounded-full"
                      style={{ width: `${(setEarned / setPossible) * 100}%`, backgroundColor: setEarned === setPossible ? OK : GOLD }}
                    />
                  </span>
                  <span className="text-[11px] font-light tabular-nums text-foreground/45">
                    {setEarned} / {setPossible}
                  </span>
                </span>
              </div>
              <ol className="flex flex-col divide-y divide-border border border-border bg-card">
                {items.map((p) => {
                  const score = best.get(p.id) ?? 0;
                  const full = score === p.points;
                  const state = full ? "full" : score > 0 ? "partial" : tried.has(p.id) ? "tried" : "new";
                  const run = bestRuns.get(p.id);
                  const scored = p.subtasks.filter((s) => s.points > 0);
                  return (
                    <li key={p.id}>
                      <Link
                        href={`${base}/${p.slug}`}
                        className="group grid grid-cols-[2rem_2.5rem_1fr_auto] items-center gap-3 px-5 py-4 transition-colors hover:bg-muted/40"
                      >
                        <StatusIcon state={state} />
                        <span className="font-serif text-2xl font-light text-foreground/30 lining-nums tabular-nums">{p.slot}</span>
                        <span className="flex min-w-0 flex-col gap-1">
                          <span className="flex items-center gap-2 text-sm text-foreground">
                            <span className="truncate">{p.title}</span>
                            {!p.published && (
                              <span className="border border-border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-foreground/40">
                                Draft
                              </span>
                            )}
                          </span>
                          <span className="flex items-center gap-2 text-[11px] font-light text-foreground/45">
                            <Pips n={p.slot} />
                            {formatSeconds(p.timeLimitMs)} · {p.memoryLimitMb} MB · {p.points} points
                          </span>
                        </span>
                        <span className="flex items-center gap-4">
                          <span className="flex w-28 flex-col items-end gap-1.5">
                            <span
                              className={cn(
                                "text-xs tabular-nums",
                                full ? "text-[#1F7A4D]" : score ? "text-[#A87A1F]" : "text-foreground/35",
                              )}
                            >
                              {tried.has(p.id) ? `${score} / ${p.points}` : "Not tried"}
                            </span>
                            {/* One segment per scored subtask, green when your best run passed it. */}
                            <span className="flex h-[3px] w-full gap-0.5" aria-hidden>
                              {scored.map((st) => {
                                const r = run?.find((x) => x.index === st.index);
                                const ok = r && r.points === r.maxPoints;
                                return (
                                  <span
                                    key={st.index}
                                    className="h-full rounded-full"
                                    style={{ flexGrow: st.points, backgroundColor: ok ? (full ? OK : GOLD) : "rgba(11,31,58,0.10)" }}
                                  />
                                );
                              })}
                            </span>
                          </span>
                          <ArrowUpRight className="h-4 w-4 text-foreground/25 transition-colors group-hover:text-gate-gold" />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })
      )}
    </div>
  );
}

function StatusIcon({ state }: { state: "full" | "partial" | "tried" | "new" }) {
  const label = { full: "Solved", partial: "Partly solved", tried: "Tried", new: "Not tried" }[state];
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" role="img" aria-label={label}>
      <title>{label}</title>
      {state === "full" ? (
        <>
          <circle cx="9" cy="9" r="8" fill={OK} />
          <path d="M5.5 9.2 L7.9 11.5 L12.5 6.6" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : state === "partial" ? (
        <>
          <circle cx="9" cy="9" r="7.25" fill="none" stroke={GOLD} strokeWidth="1.5" />
          <path d="M9 1.75 A7.25 7.25 0 0 1 9 16.25 Z" fill={GOLD} />
        </>
      ) : (
        <circle
          cx="9"
          cy="9"
          r="7.25"
          fill="none"
          stroke={state === "tried" ? "#B3362B" : "rgba(11,31,58,0.22)"}
          strokeWidth="1.5"
          strokeDasharray={state === "new" ? "2.5 2.5" : undefined}
        />
      )}
    </svg>
  );
}

/** Difficulty by slot: problems in a set get harder from 1 to 4. */
function Pips({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`Difficulty ${n} of 4`} title={`Difficulty ${n} of 4`}>
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={cn("h-1.5 w-1.5 rounded-full", i <= n ? "bg-gate-gold" : "bg-foreground/10")} />
      ))}
    </span>
  );
}
