import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ArrowRight, Award, Code2, Flame, Layers, Medal, Send, Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { informaticsProblems, informaticsSubmissions, type InformaticsStudent } from "@/lib/db/schema";
import { CATEGORY_GRADES, INFORMATICS_CATEGORIES, VERDICT_HEX, verdictDot, verdictTone } from "@/lib/informatics/labels";
import { ownerWhere, type JudgeViewer } from "@/lib/informatics/owner";
import { VERDICT_LABELS } from "@/lib/informatics/view";
import { bestScoreByProblem } from "@/lib/judge/scoring";
import { LANGUAGE_LABELS, type Language } from "@/lib/judge/types";
import { cn } from "@/lib/utils";

const GOLD = "#C9993A";
const SETS = ["A", "B", "C"] as const;

export async function StudentProfile({ viewer, student }: { viewer: JudgeViewer; student: InformaticsStudent }) {
  const { base } = viewer;

  const [problems, subs] = await Promise.all([
    db
      .select({
        id: informaticsProblems.id,
        slug: informaticsProblems.slug,
        category: informaticsProblems.category,
        problemSet: informaticsProblems.problemSet,
        slot: informaticsProblems.slot,
        title: informaticsProblems.title,
        points: informaticsProblems.points,
      })
      .from(informaticsProblems)
      .where(eq(informaticsProblems.published, true)),
    db
      .select({
        id: informaticsSubmissions.id,
        problemId: informaticsSubmissions.problemId,
        language: informaticsSubmissions.language,
        status: informaticsSubmissions.status,
        verdict: informaticsSubmissions.verdict,
        score: informaticsSubmissions.score,
        maxScore: informaticsSubmissions.maxScore,
        createdAt: informaticsSubmissions.createdAt,
      })
      .from(informaticsSubmissions)
      .where(ownerWhere(viewer.owner))
      .orderBy(desc(informaticsSubmissions.createdAt)),
  ]);

  const byId = new Map(problems.map((p) => [p.id, p]));
  const best = bestScoreByProblem(subs);
  const earned = [...best.values()].reduce((a, b) => a + b, 0);
  const solvedIds = problems.filter((p) => best.get(p.id) === p.points).map((p) => p.id);
  const languages = new Set(subs.filter((s) => s.status === "done").map((s) => s.language));

  const sum = (ps: typeof problems, f: (p: (typeof problems)[number]) => number) => ps.reduce((a, p) => a + f(p), 0);
  const categories = INFORMATICS_CATEGORIES.map((c) => {
    const inCat = problems.filter((p) => p.category === c);
    return {
      c,
      earned: sum(inCat, (p) => best.get(p.id) ?? 0),
      possible: sum(inCat, (p) => p.points),
      sets: SETS.map((s) => {
        const inSet = inCat.filter((p) => p.problemSet === s);
        return { s, earned: sum(inSet, (p) => best.get(p.id) ?? 0), possible: sum(inSet, (p) => p.points) };
      }),
    };
  });

  // Suggest: the problem you worked on last if it is not solved yet, else the first unsolved
  // problem in that category (Category 4 for newcomers).
  const last = subs[0] ? byId.get(subs[0].problemId) : undefined;
  const lastCat = last?.category;
  const resume = last && (best.get(last.id) ?? 0) < last.points ? last : undefined;
  const ordered = (c: number) =>
    problems.filter((p) => p.category === c).sort((a, b) => a.problemSet.localeCompare(b.problemSet) || a.slot - b.slot);
  const suggestion =
    resume ??
    ordered(lastCat ?? 4).find((p) => (best.get(p.id) ?? 0) < p.points) ??
    INFORMATICS_CATEGORIES.flatMap((c) => ordered(c)).find((p) => (best.get(p.id) ?? 0) < p.points);

  const anySetDone = categories.some((c) => c.sets.some((s) => s.possible > 0 && s.earned === s.possible));
  const anyCatDone = categories.some((c) => c.possible > 0 && c.earned === c.possible);
  const achievements = [
    { icon: Send, title: "First submission", note: "Sent your first solution", done: subs.length > 0 },
    { icon: Sparkles, title: "Full score", note: "Solved a problem completely", done: solvedIds.length > 0 },
    { icon: Code2, title: "Bilingual", note: "Submitted in C++ and Python", done: languages.size >= 2 },
    { icon: Flame, title: "Persistent", note: "Made 10 submissions", done: subs.length >= 10 },
    { icon: Layers, title: "Set complete", note: "Full score on a whole set", done: anySetDone },
    { icon: Medal, title: "Category complete", note: "All three sets of a category", done: anyCatDone },
  ];

  const initials = `${student.firstName[0] ?? ""}${student.lastName[0] ?? ""}`.toUpperCase();
  const since = student.createdAt.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  return (
    <div className="flex w-full max-w-5xl flex-col gap-10">
      {/* Hero */}
      <section className="relative overflow-hidden border border-border bg-card">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gate-gold/10 blur-3xl" />
        <div className="relative flex flex-col gap-8 px-7 py-8 md:flex-row md:items-center md:justify-between md:px-10">
          <div className="flex items-center gap-5">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-gate-gold/50 bg-gate-gold/10 font-serif text-2xl text-[#A87A1F]">
              {initials}
            </span>
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-gate-gold">Informatics profile</span>
              <h1 className="font-serif text-4xl font-light text-foreground">
                {student.firstName} {student.lastName}
              </h1>
              <p className="text-xs font-light text-foreground/50">
                {student.email} · since {since}
              </p>
            </div>
          </div>
          <dl className="grid grid-cols-3 divide-x divide-border border border-border bg-background/60">
            {[
              { k: "Points", v: earned },
              { k: "Solved", v: solvedIds.length },
              { k: "Submissions", v: subs.length },
            ].map((d) => (
              <div key={d.k} className="flex flex-col items-center gap-1 px-6 py-3">
                <dd className="font-serif text-3xl font-light leading-none text-foreground lining-nums tabular-nums">{d.v}</dd>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/45">{d.k}</dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Next */}
      {suggestion && (
        <Link
          href={`${base}/${suggestion.slug}`}
          className="group flex items-center justify-between gap-6 border border-gate-gold/40 bg-gradient-to-r from-gate-gold/[0.10] via-gate-gold/[0.04] to-transparent px-6 py-5 transition-colors hover:border-gate-gold"
        >
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-gate-gold">
              {subs.length === 0 ? "Start with this one" : resume ? "Continue where you left off" : "Suggested next"}
            </span>
            <span className="truncate font-serif text-2xl font-light text-foreground lining-nums">
              {suggestion.slot}. {suggestion.title}
            </span>
            <span className="text-[11px] font-light text-foreground/50">
              Category {suggestion.category} · Set {suggestion.problemSet} · {best.get(suggestion.id) ?? 0} / {suggestion.points} points
            </span>
          </span>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gate-gold text-white transition-transform group-hover:translate-x-1">
            <ArrowRight className="h-5 w-5" />
          </span>
        </Link>
      )}

      {/* Progress by category */}
      <section className="flex flex-col gap-4">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">Progress</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {categories.map((cat) => (
            <Link
              key={cat.c}
              href={`${base}?cat=${cat.c}`}
              className="group flex flex-col gap-5 border border-border bg-card px-6 py-5 transition-colors hover:border-gate-gold/60"
            >
              <div className="flex items-baseline justify-between">
                <span className="flex flex-col">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-foreground">Category {cat.c}</span>
                  <span className="text-[11px] font-light text-foreground/45">{CATEGORY_GRADES[cat.c]}</span>
                </span>
                <span className="text-xs tabular-nums text-foreground/55">
                  {cat.earned} / {cat.possible}
                </span>
              </div>
              <div className="flex justify-between">
                {cat.sets.map((s) => (
                  <Ring key={s.s} label={s.s} earned={s.earned} possible={s.possible} />
                ))}
              </div>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Recent */}
        <section className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">Recent submissions</h2>
            {subs.length > 0 && (
              <Link href={`${base}/submissions`} className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/45 hover:text-gate-gold">
                All →
              </Link>
            )}
          </div>
          {subs.length === 0 ? (
            <p className="border border-dashed border-border px-5 py-8 text-center text-sm font-light text-foreground/45">
              Nothing yet. Your submissions will appear here.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border border border-border bg-card">
              {subs.slice(0, 5).map((s) => {
                const p = byId.get(s.problemId);
                const pending = s.status === "queued" || s.status === "running";
                const verdict = s.status === "error" ? null : s.verdict;
                return (
                  <li key={s.id}>
                    <Link href={`${base}/submissions/${s.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-muted/40">
                      <span className="flex min-w-0 items-center gap-3">
                        <span className={cn("h-2 w-2 shrink-0 rounded-full", pending ? "animate-pulse bg-foreground/30" : verdictDot(verdict))} />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-sm text-foreground">{p ? `${p.title}` : `Problem ${s.problemId}`}</span>
                          <span className="text-[11px] font-light text-foreground/45">
                            <span className={pending ? "" : verdictTone(verdict)}>
                              {pending ? "Judging…" : s.status === "error" ? "Judge error" : VERDICT_LABELS[verdict ?? ""] ?? verdict}
                            </span>{" "}
                            · {LANGUAGE_LABELS[s.language as Language] ?? s.language}
                            {p && ` · Cat ${p.category} · Set ${p.problemSet}`}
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
          )}
        </section>

        {/* Achievements */}
        <section className="flex flex-col gap-4">
          <h2 className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">
            <Award className="h-3.5 w-3.5" /> Milestones
          </h2>
          <ul className="grid grid-cols-2 gap-2">
            {achievements.map((a) => (
              <li
                key={a.title}
                title={a.note}
                className={cn(
                  "flex flex-col gap-2 border px-4 py-3",
                  a.done ? "border-gate-gold/40 bg-gate-gold/[0.07]" : "border-dashed border-border bg-transparent",
                )}
              >
                <a.icon className={cn("h-4 w-4", a.done ? "text-gate-gold" : "text-foreground/20")} aria-hidden />
                <span className="flex flex-col">
                  <span className={cn("text-[13px]", a.done ? "text-foreground" : "text-foreground/40")}>{a.title}</span>
                  <span className="text-[11px] font-light leading-snug text-foreground/40">{a.note}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Ring({ label, earned, possible }: { label: string; earned: number; possible: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const frac = possible ? earned / possible : 0;
  const full = possible > 0 && earned === possible;
  return (
    <span className="flex flex-col items-center gap-1.5">
      <svg width="56" height="56" viewBox="0 0 56 56" role="img" aria-label={`Set ${label}: ${earned} of ${possible} points`}>
        <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(11,31,58,0.08)" strokeWidth="4" />
        {frac > 0 && (
          <circle
            cx="28"
            cy="28"
            r={r}
            fill="none"
            stroke={full ? VERDICT_HEX.OK : GOLD}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${c * frac} ${c}`}
            transform="rotate(-90 28 28)"
          />
        )}
        <text x="28" y="32.5" textAnchor="middle" fontSize="13" fontWeight="600" fill={full ? VERDICT_HEX.OK : "#0B1F3A"} opacity={frac > 0 ? 1 : 0.35}>
          {label}
        </text>
      </svg>
      <span className="text-[10px] tabular-nums text-foreground/45">
        {earned}/{possible}
      </span>
    </span>
  );
}
