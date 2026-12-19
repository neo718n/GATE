import "katex/dist/katex.min.css";
import "./informatics.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { ChevronLeft, Clock, Cpu, Trophy } from "lucide-react";
import { db } from "@/lib/db";
import { informaticsProblems, informaticsSubmissions } from "@/lib/db/schema";
import { CATEGORY_GRADES, formatSeconds, verdictDot, verdictTone } from "@/lib/informatics/labels";
import { ownerWhere, type JudgeViewer } from "@/lib/informatics/owner";
import { SECTION_MARKER } from "@/lib/informatics/statement";
import { VERDICT_LABELS } from "@/lib/informatics/view";
import { MAX_CODE_BYTES } from "@/lib/judge/config";
import { languageMultiplier } from "@/lib/judge/scoring";
import { LANGUAGE_LABELS, type Language } from "@/lib/judge/types";
import { ExampleBlock } from "./example-block";
import { OnboardingStrip } from "./onboarding-strip";
import { PaneTabs } from "./pane-tabs";
import { SplitPane } from "./split-pane";
import { Workspace } from "./workspace";

export async function ProblemView({ viewer, slug }: { viewer: JudgeViewer; slug: string }) {
  const { isAdmin, base } = viewer;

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
    .where(and(ownerWhere(viewer.owner), eq(informaticsSubmissions.problemId, problem.id)))
    .orderBy(desc(informaticsSubmissions.createdAt))
    .limit(20);

  const best = recent.reduce((m, s) => Math.max(m, s.score ?? 0), 0);
  const [head, tail = ""] = problem.statementHtml.split(SECTION_MARKER);
  const pyMult = languageMultiplier("python", problem.timeMultipliers);

  const statement = (
    <article className="flex flex-col gap-8 pb-10 pr-3">
      <OnboardingStrip />
      <div className="inf-statement" dangerouslySetInnerHTML={{ __html: head }} />

      <section className="flex flex-col gap-3">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.25em] text-gate-gold">Subtasks</h2>
        <div className="overflow-x-auto border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[10px] font-semibold uppercase tracking-[0.15em] text-foreground/40">
                <th className="px-4 py-2 font-semibold">#</th>
                <th className="py-2 pr-4 font-semibold">Points</th>
                <th className="py-2 pr-4 font-semibold">Additional constraints</th>
                <th className="py-2 pr-4 font-semibold whitespace-nowrap">Required</th>
              </tr>
            </thead>
            <tbody className="inf-statement">
              {problem.subtasks.map((st) => (
                <tr key={st.index} className="border-t border-border align-top">
                  <td className="px-4 py-2.5 tabular-nums text-foreground/60">{st.index}</td>
                  <td className="py-2.5 pr-4 tabular-nums">{st.points}</td>
                  <td className="py-2.5 pr-4 font-light">
                    {st.constraintsHtml ? (
                      <span dangerouslySetInnerHTML={{ __html: st.constraintsHtml }} />
                    ) : (
                      st.constraints ?? "No additional constraints"
                    )}
                  </td>
                  <td className="py-2.5 pr-4 font-light text-foreground/60 whitespace-nowrap">{st.required || "–"}</td>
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
  );

  const submissions =
    recent.length === 0 ? (
      <p className="border border-dashed border-border px-5 py-8 text-center text-sm font-light text-foreground/45">
        No submissions yet. Write your solution on the right and press Submit.
      </p>
    ) : (
      <div className="flex flex-col gap-3 pb-10 pr-3">
        <ul className="flex flex-col divide-y divide-border border border-border bg-card">
          {recent.map((s) => {
            const pending = s.status === "queued" || s.status === "running";
            const verdict = s.status === "error" ? null : s.verdict;
            return (
              <li key={s.id}>
                <Link
                  href={`${base}/submissions/${s.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                >
                  <span className="flex items-center gap-3">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${pending ? "animate-pulse bg-foreground/30" : verdictDot(verdict)}`} />
                    <span className="flex flex-col">
                      <span className={`text-sm ${pending ? "text-foreground/50" : verdictTone(verdict)}`}>
                        {pending ? "Judging…" : s.status === "error" ? "Judge error" : VERDICT_LABELS[verdict ?? ""] ?? verdict}
                      </span>
                      <span className="text-[11px] font-light text-foreground/40">
                        #{s.id} · {LANGUAGE_LABELS[s.language as Language] ?? s.language} ·{" "}
                        {s.createdAt.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </span>
                  </span>
                  <span className="text-sm tabular-nums text-foreground/70">
                    {s.score ?? "–"} / {s.maxScore}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <Link href={`${base}/submissions`} className="w-fit text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/45 hover:text-gate-gold">
          All my submissions →
        </Link>
      </div>
    );

  const help = (
    <div className="flex flex-col gap-5 pb-10 pr-3 text-sm font-light leading-relaxed text-foreground/75">
      {[
        ["Input and output", "Read from standard input and write to standard output. Print only what the statement asks for: no prompts, no extra text."],
        ["Python", `Python 3 gets ${pyMult}× the C++ time limit. For large inputs read everything at once: data = sys.stdin.buffer.read().split().`],
        ["C++", "Compiled with g++ -O2 -std=gnu++20. Use long long when values may exceed about 2·10⁹, and add ios::sync_with_stdio(false); cin.tie(nullptr); for fast input."],
        ["Scoring", "Each subtask is all-or-nothing. Your score for the problem is the best result over all your submissions."],
        ["Keyboard", "Ctrl/⌘ + Enter submits. Ctrl/⌘ + S saves the draft (it also autosaves). Tab indents."],
      ].map(([k, v]) => (
        <div key={k} className="flex flex-col gap-1 border-l-2 border-gate-gold/40 pl-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-foreground/55">{k}</p>
          <p>{v}</p>
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex w-full max-w-none flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-border pb-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Link
            href={`${base}?cat=${problem.category}`}
            className="inline-flex w-fit items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/45 transition-colors hover:text-gate-gold"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Category {problem.category} · {CATEGORY_GRADES[problem.category]} · Set {problem.problemSet}
          </Link>
          <h1 className="font-serif text-3xl font-light text-foreground lining-nums md:text-[34px]">
            <span className="mr-3 text-gate-gold">{problem.slot}.</span>
            {problem.title}
            {!problem.published && <span className="ml-3 align-middle text-xs uppercase tracking-[0.2em] text-foreground/40">Draft</span>}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-foreground/70">
          <Chip icon={<Clock className="h-3.5 w-3.5" />} label={formatSeconds(problem.timeLimitMs)} note={`Py ×${pyMult}`} />
          <Chip icon={<Cpu className="h-3.5 w-3.5" />} label={`${problem.memoryLimitMb} MB`} />
          <Chip
            icon={<Trophy className="h-3.5 w-3.5" />}
            label={`${best} / ${problem.points}`}
            note="best"
            gold={best === problem.points && best > 0}
          />
        </div>
      </header>

      <SplitPane
        left={
          <PaneTabs
            tabs={[
              { key: "statement", label: "Statement", panel: statement },
              { key: "subs", label: "Submissions", badge: recent.length ? String(recent.length) : undefined, panel: submissions },
              { key: "help", label: "Help", panel: help },
            ]}
          />
        }
        right={
          <Workspace
            problemId={problem.id}
            maxBytes={MAX_CODE_BYTES}
            timeLimitMs={problem.timeLimitMs}
            pythonMultiplier={pyMult}
            base={base}
            profile={viewer.owner.kind}
          />
        }
      />
    </div>
  );
}

function Chip({ icon, label, note, gold }: { icon: React.ReactNode; label: string; note?: string; gold?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 border px-2.5 py-1 ${gold ? "border-gate-gold/50 bg-gate-gold/10 text-foreground" : "border-border bg-card"}`}
    >
      <span className={gold ? "text-gate-gold" : "text-foreground/40"}>{icon}</span>
      <span className="tabular-nums">{label}</span>
      {note && <span className="text-[11px] font-light text-foreground/40">{note}</span>}
    </span>
  );
}
