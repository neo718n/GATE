import "katex/dist/katex.min.css";
import "../informatics.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { ChevronLeft } from "lucide-react";
import { db } from "@/lib/db";
import { informaticsProblems, informaticsSubmissions } from "@/lib/db/schema";
import { requireJudgeAccess } from "@/lib/informatics/guard";
import { CATEGORY_GRADES, formatSeconds, verdictTone } from "@/lib/informatics/labels";
import { SECTION_MARKER } from "@/lib/informatics/statement";
import { VERDICT_LABELS } from "@/lib/informatics/view";
import { MAX_CODE_BYTES } from "@/lib/judge/config";
import { languageMultiplier } from "@/lib/judge/scoring";
import { LANGUAGE_LABELS, type Language } from "@/lib/judge/types";
import { ExampleBlock } from "./example-block";
import { SubmitPanel } from "./submit-panel";

export default async function InformaticsProblemPage({ params }: { params: Promise<{ slug: string }> }) {
  const { session, isAdmin } = await requireJudgeAccess();
  const { slug } = await params;

  const problem = await db.query.informaticsProblems.findFirst({ where: eq(informaticsProblems.slug, slug) });
  if (!problem || (!problem.published && !isAdmin)) notFound();

  const recent = await db
    .select({
      id: informaticsSubmissions.id,
      language: informaticsSubmissions.language,
      status: informaticsSubmissions.status,
      verdict: informaticsSubmissions.verdict,
      score: informaticsSubmissions.score,
      maxScore: informaticsSubmissions.maxScore,
      createdAt: informaticsSubmissions.createdAt,
    })
    .from(informaticsSubmissions)
    .where(and(eq(informaticsSubmissions.userId, session.user.id), eq(informaticsSubmissions.problemId, problem.id)))
    .orderBy(desc(informaticsSubmissions.createdAt))
    .limit(8);

  const [head, tail = ""] = problem.statementHtml.split(SECTION_MARKER);
  const pyMult = languageMultiplier("python", problem.timeMultipliers);

  return (
    <div className="flex flex-col gap-8 max-w-6xl">
      <div className="flex flex-col gap-3">
        <Link
          href={`/participant/informatics?cat=${problem.category}`}
          className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/45 hover:text-gate-gold transition-colors w-fit"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Category {problem.category} · {CATEGORY_GRADES[problem.category]} · Set {problem.problemSet}
        </Link>
        <div className="flex flex-col gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-gate-gold">
            Problem {problem.slot}
            {!problem.published && <span className="ml-2 text-foreground/40">· Draft</span>}
          </span>
          <h1 className="font-serif text-4xl font-light text-foreground">{problem.title}</h1>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-4 border border-border bg-card divide-x divide-border mt-2">
          {[
            { k: "Time limit", v: formatSeconds(problem.timeLimitMs), note: `Python ×${pyMult}` },
            { k: "Memory limit", v: `${problem.memoryLimitMb} MB`, note: "Stack included" },
            { k: "Points", v: String(problem.points), note: `${problem.subtasks.filter((s) => s.points > 0).length} scored subtasks` },
            { k: "Input / output", v: "Standard", note: "stdin → stdout" },
          ].map((d) => (
            <div key={d.k} className="px-4 py-3">
              <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/40">{d.k}</dt>
              <dd className="mt-1 flex items-baseline gap-2">
                <span className="text-base text-foreground">{d.v}</span>
                <span className="text-[11px] font-light text-foreground/40">{d.note}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-8 items-start">
        <article className="flex flex-col gap-8 min-w-0 border border-border bg-card px-6 py-7 md:px-8">
          <div className="inf-statement" dangerouslySetInnerHTML={{ __html: head }} />

          <section className="flex flex-col gap-3">
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.25em] text-gate-gold">Subtasks</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[10px] font-semibold uppercase tracking-[0.15em] text-foreground/40">
                    <th className="py-2 pr-4 font-semibold">#</th>
                    <th className="py-2 pr-4 font-semibold">Points</th>
                    <th className="py-2 pr-4 font-semibold">Additional constraints</th>
                    <th className="py-2 font-semibold whitespace-nowrap">Required</th>
                  </tr>
                </thead>
                <tbody className="inf-statement">
                  {problem.subtasks.map((st) => (
                    <tr key={st.index} className="border-t border-border align-top">
                      <td className="py-2.5 pr-4 tabular-nums text-foreground/60">{st.index}</td>
                      <td className="py-2.5 pr-4 tabular-nums">{st.points}</td>
                      <td className="py-2.5 pr-4 font-light">
                        {st.constraintsHtml ? (
                          <span dangerouslySetInnerHTML={{ __html: st.constraintsHtml }} />
                        ) : (
                          st.constraints ?? "No additional constraints"
                        )}
                      </td>
                      <td className="py-2.5 font-light text-foreground/60 whitespace-nowrap">{st.required || "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] font-light text-foreground/45">
              A subtask scores only if every one of its tests passes. Subtask 0 is the examples and gives no points.
            </p>
          </section>

          {problem.examples.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-[10px] font-semibold uppercase tracking-[0.25em] text-gate-gold">Examples</h2>
              {problem.examples.map((ex, i) => (
                <ExampleBlock key={i} index={i + 1} input={ex.input} output={ex.output} />
              ))}
            </section>
          )}

          {tail.trim() && <div className="inf-statement" dangerouslySetInnerHTML={{ __html: tail }} />}
        </article>

        <aside className="flex flex-col gap-6 xl:sticky xl:top-6">
          <SubmitPanel
            problemId={problem.id}
            maxBytes={MAX_CODE_BYTES}
            timeLimitMs={problem.timeLimitMs}
            pythonMultiplier={pyMult}
          />

          <section className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">Your submissions</p>
              {recent.length > 0 && (
                <Link
                  href="/participant/informatics/submissions"
                  className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/40 hover:text-gate-gold"
                >
                  All
                </Link>
              )}
            </div>
            {recent.length === 0 ? (
              <p className="text-xs font-light text-foreground/40 border border-dashed border-border px-4 py-4">
                No submissions yet.
              </p>
            ) : (
              <ul className="flex flex-col border border-border bg-card divide-y divide-border">
                {recent.map((s) => {
                  const pending = s.status === "queued" || s.status === "running";
                  const verdict = s.status === "error" ? null : s.verdict;
                  return (
                    <li key={s.id}>
                      <Link
                        href={`/participant/informatics/submissions/${s.id}`}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-muted/40 transition-colors"
                      >
                        <span className="flex flex-col">
                          <span className={`text-xs ${pending ? "text-foreground/50" : verdictTone(verdict)}`}>
                            {pending ? "Judging…" : s.status === "error" ? "Judge error" : VERDICT_LABELS[verdict ?? ""] ?? verdict}
                          </span>
                          <span className="text-[10px] font-light text-foreground/40">
                            #{s.id} · {LANGUAGE_LABELS[s.language as Language] ?? s.language}
                          </span>
                        </span>
                        <span className="text-xs tabular-nums text-foreground/70">
                          {s.score ?? "–"} / {s.maxScore}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
