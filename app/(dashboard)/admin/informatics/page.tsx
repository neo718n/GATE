import Link from "next/link";
import { and, asc, desc, eq, gte, isNotNull, ne, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { Clock } from "lucide-react";
import { requireRole } from "@/lib/authz";
import { db } from "@/lib/db";
import {
  informaticsEvents,
  informaticsProblems,
  informaticsStudentOtps,
  informaticsStudents,
  informaticsSubmissions,
} from "@/lib/db/schema";
import { VERDICT_HEX, verdictTone } from "@/lib/informatics/labels";

// Informatics judge analytics (/informatics, the public student judge).
// Only student submissions count; admin test runs from the dashboard are left out.
// Page views come from a client beacon; bots (by user agent) are excluded.

export const metadata = { title: "Informatics analytics" };

const DAY_MS = 24 * 60 * 60 * 1000;
const RANGES = [
  { key: "7", label: "7 days", days: 7 },
  { key: "30", label: "30 days", days: 30 },
  { key: "90", label: "90 days", days: 90 },
  { key: "all", label: "All time", days: null },
] as const;
const VERDICTS = ["OK", "PARTIAL", "WA", "TLE", "MLE", "RE", "OLE", "CE"] as const;
const VERDICT_LABEL: Record<string, string> = {
  OK: "Full score",
  PARTIAL: "Partial",
  WA: "Wrong answer",
  TLE: "Time limit",
  MLE: "Memory limit",
  RE: "Runtime error",
  OLE: "Output limit",
  CE: "Compile error",
};

function timeAgo(d: Date | null): string {
  if (!d) return "—";
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

const countryName = new Intl.DisplayNames(["en"], { type: "region" });
function country(code: string | null): string {
  if (!code) return "Unknown";
  try {
    return `${countryName.of(code) ?? code} (${code})`;
  } catch {
    return code;
  }
}

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export default async function InformaticsAnalyticsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  await requireRole(["admin", "super_admin"]);

  const rangeKey = (await searchParams).range;
  const range = RANGES.find((r) => r.key === rangeKey) ?? RANGES[1];
  const now = new Date();
  const since = range.days === null ? null : new Date(now.getTime() - range.days * DAY_MS);
  const chartDays = range.days === null ? 90 : Math.max(range.days, 14);
  const chartSince = new Date(now.getTime() - (chartDays - 1) * DAY_MS);

  const E = informaticsEvents;
  const S = informaticsSubmissions;
  const O = informaticsStudentOtps;
  const ST = informaticsStudents;

  const inRange = (col: Parameters<typeof gte>[0]): SQL | undefined => (since ? gte(col, since) : undefined);
  const human = ne(E.userAgentClass, "bot");
  const byStudent = isNotNull(S.studentId);
  const visitor = sql<number>`count(distinct coalesce(${E.visitorId}, ${E.ipHash}))::int`;
  const day = (col: SQLWrapper) => sql<string>`date_trunc('day', ${col})::date::text`;

  const [
    [studentTotals],
    [newStudents],
    [subTotals],
    [visitorTotals],
    [gateTotals],
    [otpTotals],
    verdicts,
    languages,
    perStudentProblem,
    problems,
    views,
    dailyVisitors,
    dailySubs,
    dailyStudents,
    studentCountries,
    visitorCountries,
    cities,
    sources,
    students,
    recent,
  ] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)::int`, countries: sql<number>`count(distinct ${ST.countryCode})::int` })
      .from(ST),
    db.select({ cnt: sql<number>`count(*)::int` }).from(ST).where(inRange(ST.createdAt)),
    db
      .select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(distinct ${S.studentId})::int`,
        solvers: sql<number>`count(distinct ${S.studentId}) filter (where ${S.verdict} = 'OK')::int`,
        fullSolves: sql<number>`count(distinct (${S.studentId}, ${S.problemId})) filter (where ${S.verdict} = 'OK')::int`,
      })
      .from(S)
      .where(and(byStudent, inRange(S.createdAt))),
    db.select({ visitors: visitor }).from(E).where(and(human, inRange(E.createdAt))),
    db
      .select({ visitors: visitor })
      .from(E)
      .where(and(human, eq(E.kind, "gate_view"), inRange(E.createdAt))),
    db
      .select({
        requested: sql<number>`count(distinct ${O.email})::int`,
        confirmed: sql<number>`count(distinct ${O.email}) filter (where ${O.usedAt} is not null)::int`,
        codes: sql<number>`count(*)::int`,
      })
      .from(O)
      .where(inRange(O.createdAt)),
    db
      .select({ verdict: S.verdict, cnt: sql<number>`count(*)::int` })
      .from(S)
      .where(and(byStudent, isNotNull(S.verdict), inRange(S.createdAt)))
      .groupBy(S.verdict),
    db
      .select({
        language: S.language,
        cnt: sql<number>`count(*)::int`,
        people: sql<number>`count(distinct ${S.studentId})::int`,
      })
      .from(S)
      .where(and(byStudent, inRange(S.createdAt)))
      .groupBy(S.language),
    // All time: one row per (student, problem) drives the problem and student tables.
    db
      .select({
        studentId: S.studentId,
        problemId: S.problemId,
        tries: sql<number>`count(*)::int`,
        best: sql<number>`coalesce(max(${S.score}), 0)::int`,
        solved: sql<boolean>`bool_or(${S.verdict} = 'OK')`,
        last: sql<Date>`max(${S.createdAt})`.mapWith(S.createdAt),
      })
      .from(S)
      .where(byStudent)
      .groupBy(S.studentId, S.problemId),
    db
      .select({
        id: informaticsProblems.id,
        slug: informaticsProblems.slug,
        title: informaticsProblems.title,
        category: informaticsProblems.category,
        set: informaticsProblems.problemSet,
        slot: informaticsProblems.slot,
        points: informaticsProblems.points,
        published: informaticsProblems.published,
      })
      .from(informaticsProblems)
      .orderBy(asc(informaticsProblems.category), asc(informaticsProblems.problemSet), asc(informaticsProblems.slot)),
    db
      .select({ problemId: E.problemId, cnt: sql<number>`count(*)::int`, people: visitor })
      .from(E)
      .where(and(human, eq(E.kind, "problem_view")))
      .groupBy(E.problemId),
    db
      .select({ day: day(E.createdAt), cnt: visitor })
      .from(E)
      .where(and(human, gte(E.createdAt, chartSince)))
      .groupBy(sql`1`),
    db
      .select({ day: day(S.createdAt), cnt: sql<number>`count(*)::int` })
      .from(S)
      .where(and(byStudent, gte(S.createdAt, chartSince)))
      .groupBy(sql`1`),
    db
      .select({ day: day(ST.createdAt), cnt: sql<number>`count(*)::int` })
      .from(ST)
      .where(gte(ST.createdAt, chartSince))
      .groupBy(sql`1`),
    db
      .select({ code: ST.countryCode, cnt: sql<number>`count(*)::int` })
      .from(ST)
      .groupBy(ST.countryCode)
      .orderBy(sql`count(*) desc`),
    db
      .select({ code: E.countryCode, cnt: visitor })
      .from(E)
      .where(and(human, inRange(E.createdAt)))
      .groupBy(E.countryCode)
      .orderBy(sql`2 desc`),
    db
      .select({ city: ST.city, code: ST.countryCode, cnt: sql<number>`count(*)::int` })
      .from(ST)
      .where(isNotNull(ST.city))
      .groupBy(ST.city, ST.countryCode)
      .orderBy(sql`count(*) desc`)
      .limit(20),
    db
      .select({ host: E.referrerHost, cnt: visitor })
      .from(E)
      .where(and(human, inRange(E.createdAt)))
      .groupBy(E.referrerHost)
      .orderBy(sql`2 desc`)
      .limit(15),
    db.select().from(ST).orderBy(desc(ST.createdAt)),
    db
      .select({
        id: S.id,
        createdAt: S.createdAt,
        language: S.language,
        status: S.status,
        verdict: S.verdict,
        score: S.score,
        maxScore: S.maxScore,
        first: ST.firstName,
        last: ST.lastName,
        title: informaticsProblems.title,
        category: informaticsProblems.category,
        slot: informaticsProblems.slot,
      })
      .from(S)
      .innerJoin(ST, eq(ST.id, S.studentId))
      .innerJoin(informaticsProblems, eq(informaticsProblems.id, S.problemId))
      .orderBy(desc(S.createdAt))
      .limit(30),
  ]);

  // ---- per problem (all time) ----
  const viewMap = new Map(views.map((v) => [v.problemId, v]));
  const probAgg = new Map<number, { tries: number; people: number; solved: number; bestSum: number }>();
  const studAgg = new Map<number, { subs: number; solved: number; points: number; tried: number; last: Date | null }>();
  for (const r of perStudentProblem) {
    const p = probAgg.get(r.problemId) ?? { tries: 0, people: 0, solved: 0, bestSum: 0 };
    p.tries += r.tries;
    p.people += 1;
    p.bestSum += r.best;
    if (r.solved) p.solved += 1;
    probAgg.set(r.problemId, p);
    if (r.studentId === null) continue;
    const s = studAgg.get(r.studentId) ?? { subs: 0, solved: 0, points: 0, tried: 0, last: null };
    s.subs += r.tries;
    s.tried += 1;
    s.points += r.best;
    if (r.solved) s.solved += 1;
    if (!s.last || r.last > s.last) s.last = r.last;
    studAgg.set(r.studentId, s);
  }
  const problemRows = problems.filter((p) => p.published || probAgg.has(p.id));

  // ---- students (all time), most points first ----
  const studentRows = students
    .map((s) => ({ ...s, ...(studAgg.get(s.id) ?? { subs: 0, solved: 0, points: 0, tried: 0, last: null }) }))
    .sort((a, b) => b.points - a.points || (b.last?.getTime() ?? 0) - (a.last?.getTime() ?? 0));

  // ---- funnel (selected range) ----
  const funnel = [
    { label: "Visited the judge", hint: "distinct browsers", value: visitorTotals?.visitors ?? 0 },
    { label: "Saw the sign-in form", hint: "not signed in yet", value: gateTotals?.visitors ?? 0 },
    { label: "Asked for a code", hint: "distinct emails", value: otpTotals?.requested ?? 0 },
    { label: "Signed in", hint: "code confirmed", value: otpTotals?.confirmed ?? 0 },
    { label: "Submitted a solution", hint: "students", value: subTotals?.active ?? 0 },
    { label: "Got a full score", hint: "on at least one problem", value: subTotals?.solvers ?? 0 },
  ];
  const funnelMax = Math.max(1, ...funnel.map((f) => f.value));

  // ---- daily series ----
  const series = (rows: Array<{ day: string; cnt: number }>) => {
    const m = new Map(rows.map((r) => [r.day, r.cnt]));
    return Array.from({ length: chartDays }, (_, i) => {
      const iso = new Date(chartSince.getTime() + i * DAY_MS).toISOString().slice(0, 10);
      return { label: iso, cnt: m.get(iso) ?? 0 };
    });
  };

  const verdictTotal = verdicts.reduce((a, v) => a + v.cnt, 0);
  const verdictMap = new Map(verdicts.map((v) => [v.verdict, v.cnt]));
  const langTotal = languages.reduce((a, l) => a + l.cnt, 0);
  const periodLabel = range.days === null ? "all time" : `last ${range.days} days`;

  return (
    <div className="flex max-w-7xl flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-gate-gold">Admin · Informatics</span>
          <h1 className="font-serif text-4xl font-light text-foreground">Informatics analytics</h1>
          <p className="mt-1 max-w-2xl text-sm font-light text-foreground/60">
            The public judge at /informatics. Student submissions only (admin test runs are left out). Visitors are
            distinct browsers; bots are excluded. Page views are recorded from the release of this page on.
          </p>
        </div>
        <nav aria-label="Period" className="flex border border-border bg-card p-1">
          {RANGES.map((r) => (
            <Link
              key={r.key}
              href={r.key === "30" ? "/admin/informatics" : `/admin/informatics?range=${r.key}`}
              aria-current={r.key === range.key ? "page" : undefined}
              className={`px-3.5 py-1.5 text-xs font-medium transition-colors ${
                r.key === range.key ? "bg-gate-gold text-white" : "text-foreground/60 hover:text-foreground"
              }`}
            >
              {r.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Kpi label="Students" value={studentTotals?.total ?? 0} sub={`+${newStudents?.cnt ?? 0} in ${periodLabel}`} accent />
        <Kpi label="Active students" value={subTotals?.active ?? 0} sub={`submitted, ${periodLabel}`} />
        <Kpi label="Submissions" value={subTotals?.total ?? 0} sub={periodLabel} />
        <Kpi label="Full solves" value={subTotals?.fullSolves ?? 0} sub="student × problem pairs" />
        <Kpi label="Visitors" value={visitorTotals?.visitors ?? 0} sub={`${studentTotals?.countries ?? 0} student countries`} />
      </div>

      <section className="border border-border bg-card p-6">
        <header className="mb-5 flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">Funnel, {periodLabel}</h2>
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/40">
            {otpTotals?.codes ?? 0} codes emailed
          </span>
        </header>
        <ol className="flex flex-col gap-3">
          {funnel.map((f, i) => {
            const prev = i > 0 ? funnel[i - 1]!.value : null;
            return (
              <li key={f.label} className="grid grid-cols-[13rem_1fr_7rem] items-center gap-4">
                <div className="flex flex-col">
                  <span className="text-sm text-foreground">{f.label}</span>
                  <span className="text-[11px] text-foreground/45">{f.hint}</span>
                </div>
                <div className="h-7 bg-muted/30">
                  {f.value > 0 && (
                    <div
                      className="flex h-7 items-center bg-gate-gold/75 px-2 text-xs font-semibold text-white"
                      style={{ width: `${Math.max(3, (f.value / funnelMax) * 100)}%` }}
                    >
                      {f.value}
                    </div>
                  )}
                </div>
                <span className="text-right text-xs text-foreground/55">
                  {f.value}
                  {prev !== null && prev > 0 && <span className="ml-1.5 text-foreground/40">· {pct(f.value, prev)}% of prev</span>}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="mt-4 text-[11px] text-foreground/45">
          Steps come from different sources (beacon, emails, submissions), so a later step can exceed an earlier one,
          for example when students signed in before page views were recorded.
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <DailyChart title="Visitors per day" rows={series(dailyVisitors)} />
        <DailyChart title="New students per day" rows={series(dailyStudents)} />
        <DailyChart title="Submissions per day" rows={series(dailySubs)} />
      </div>

      <section className="border border-border bg-card">
        <header className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">By problem, all time</h2>
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/40">
            low solve rate = too hard or unclear
          </span>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/30">
              <tr className="text-left text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/50">
                <th className="px-4 py-3">Problem</th>
                <th className="px-4 py-3 text-right">Opened</th>
                <th className="px-4 py-3 text-right">Tried</th>
                <th className="px-4 py-3 text-right">Full score</th>
                <th className="px-4 py-3 text-right">Solve rate</th>
                <th className="px-4 py-3 text-right">Avg best</th>
                <th className="px-4 py-3 text-right">Subs / student</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {problemRows.map((p) => {
                const a = probAgg.get(p.id);
                const v = viewMap.get(p.id);
                const rate = a ? pct(a.solved, a.people) : null;
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5">
                      <span className="mr-2 font-mono text-[10px] text-foreground/45">
                        C{p.category}·{p.set}·{p.slot}
                      </span>
                      <span className="text-foreground/85">{p.title}</span>
                      {!p.published && <span className="ml-2 text-[10px] uppercase text-foreground/40">hidden</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right text-foreground/70">{v?.people ?? 0}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-foreground">{a?.people ?? 0}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-[#1F7A4D]">{a?.solved ?? 0}</td>
                    <td className="px-4 py-2.5 text-right">
                      {rate === null ? (
                        <span className="text-foreground/30">—</span>
                      ) : (
                        <span className={rate < 25 ? "text-[#B3362B]" : rate < 60 ? "text-[#A87A1F]" : "text-[#1F7A4D]"}>
                          {rate}%
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right text-foreground/70">
                      {a ? `${Math.round(a.bestSum / a.people)} / ${p.points}` : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right text-foreground/70">
                      {a ? (a.tries / a.people).toFixed(1) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section className="border border-border bg-card p-6">
          <header className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">Verdicts, {periodLabel}</h2>
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/40">
              {verdictTotal} judged
            </span>
          </header>
          {verdictTotal === 0 ? (
            <p className="py-6 text-center text-sm font-light text-foreground/50">No judged submissions yet.</p>
          ) : (
            <>
              <div className="flex h-3 w-full overflow-hidden rounded-full" role="img" aria-label="Verdict distribution">
                {VERDICTS.map((v) => {
                  const c = verdictMap.get(v) ?? 0;
                  return c > 0 ? (
                    <div key={v} style={{ width: `${(c / verdictTotal) * 100}%`, background: VERDICT_HEX[v] }} title={`${v}: ${c}`} />
                  ) : null;
                })}
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2">
                {VERDICTS.map((v) => (
                  <li key={v} className="flex items-center gap-2 text-xs">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: VERDICT_HEX[v] }} />
                    <span className="flex-1 text-foreground/75">{VERDICT_LABEL[v]}</span>
                    <span className="font-semibold text-foreground">{verdictMap.get(v) ?? 0}</span>
                    <span className="w-9 text-right text-foreground/45">{pct(verdictMap.get(v) ?? 0, verdictTotal)}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="border border-border bg-card p-6">
          <header className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">Languages, {periodLabel}</h2>
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/40">
              submissions · students
            </span>
          </header>
          {langTotal === 0 ? (
            <p className="py-6 text-center text-sm font-light text-foreground/50">No submissions yet.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {languages
                .sort((a, b) => b.cnt - a.cnt)
                .map((l) => (
                  <li key={l.language} className="flex items-center gap-4">
                    <span className="w-20 text-sm text-foreground">{l.language === "cpp" ? "C++" : "Python"}</span>
                    <div className="h-2 flex-1 rounded-full bg-muted/40">
                      <div className="h-2 rounded-full bg-gate-gold/70" style={{ width: `${(l.cnt / langTotal) * 100}%` }} />
                    </div>
                    <span className="w-10 text-right text-sm font-semibold text-foreground">{l.cnt}</span>
                    <span className="w-10 text-right text-xs text-foreground/50">{l.people}</span>
                  </li>
                ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <Breakdown
          title="Students by country"
          unit="students, all time"
          rows={studentCountries.map((r) => ({ key: r.code ?? "?", label: country(r.code), cnt: r.cnt }))}
        />
        <Breakdown
          title="Visitors by country"
          unit={`visitors, ${periodLabel}`}
          rows={visitorCountries.map((r) => ({ key: r.code ?? "?", label: country(r.code), cnt: r.cnt }))}
        />
        <Breakdown
          title="Students by city"
          unit="students, all time"
          rows={cities.map((r) => ({
            key: `${r.code}|${r.city}`,
            label: [r.city, r.code].filter(Boolean).join(", "),
            cnt: r.cnt,
          }))}
        />
        <Breakdown
          title="Where visitors come from"
          unit={`visitors, ${periodLabel}`}
          rows={sources.map((r) => ({ key: r.host ?? "direct", label: r.host ?? "Direct / gate-assessment.org", cnt: r.cnt }))}
        />
      </div>

      <section className="border border-border bg-card">
        <header className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">Students</h2>
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/40">
            {studentRows.length} · most points first
          </span>
        </header>
        {studentRows.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm font-light text-foreground/50">No students yet.</p>
        ) : (
          <div className="max-h-[640px] overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-card">
                <tr className="text-left text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/50">
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3 text-right">Points</th>
                  <th className="px-4 py-3 text-right">Solved</th>
                  <th className="px-4 py-3 text-right">Tried</th>
                  <th className="px-4 py-3 text-right">Subs</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3">Last submit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {studentRows.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 text-foreground/90">
                      {s.firstName} {s.lastName}
                    </td>
                    <td className="px-4 py-2.5">
                      <a href={`mailto:${s.email}`} className="text-foreground/60 hover:text-gate-gold">
                        {s.email}
                      </a>
                    </td>
                    <td className="px-4 py-2.5 text-foreground/60">
                      {[s.city, s.countryCode].filter(Boolean).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-foreground">{s.points}</td>
                    <td className="px-4 py-2.5 text-right text-[#1F7A4D]">{s.solved}</td>
                    <td className="px-4 py-2.5 text-right text-foreground/70">{s.tried}</td>
                    <td className="px-4 py-2.5 text-right text-foreground/70">{s.subs}</td>
                    <td className="px-4 py-2.5 text-foreground/55">{s.createdAt.toISOString().slice(0, 10)}</td>
                    <td className="px-4 py-2.5 text-foreground/55">{timeAgo(s.last)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="border border-border bg-card">
        <header className="border-b border-border px-6 py-4">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">Recent submissions</h2>
        </header>
        {recent.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm font-light text-foreground/50">No submissions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/30">
                <tr className="text-left text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/50">
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Problem</th>
                  <th className="px-4 py-3">Language</th>
                  <th className="px-4 py-3">Verdict</th>
                  <th className="px-4 py-3 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recent.map((r) => (
                  <tr key={r.id}>
                    <td className="inline-flex items-center gap-1.5 px-4 py-3 text-foreground/70">
                      <Clock className="h-3 w-3 text-foreground/40" aria-hidden />
                      {timeAgo(r.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-foreground/85">
                      {r.first} {r.last}
                    </td>
                    <td className="px-4 py-3 text-foreground/70">
                      Cat {r.category} · {r.slot}. {r.title}
                    </td>
                    <td className="px-4 py-3 text-foreground/70">{r.language === "cpp" ? "C++" : "Python"}</td>
                    <td className={`px-4 py-3 font-semibold ${verdictTone(r.verdict)}`}>
                      {r.verdict ?? (r.status === "error" ? "Not judged" : r.status)}
                    </td>
                    <td className="px-4 py-3 text-right text-foreground/80">
                      {r.score ?? "—"} / {r.maxScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Kpi({ label, value, sub, accent }: { label: string; value: number; sub?: string; accent?: boolean }) {
  return (
    <div className="flex flex-col gap-1 border border-border bg-card p-5">
      <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/50">{label}</span>
      <span className={`font-serif text-3xl font-light lining-nums ${accent ? "text-gate-gold" : "text-foreground"}`}>
        {value.toLocaleString("en-US")}
      </span>
      {sub && <span className="text-[11px] text-foreground/50">{sub}</span>}
    </div>
  );
}

function DailyChart({ title, rows }: { title: string; rows: Array<{ label: string; cnt: number }> }) {
  const max = Math.max(1, ...rows.map((d) => d.cnt));
  const total = rows.reduce((a, d) => a + d.cnt, 0);
  return (
    <section className="border border-border bg-card p-5">
      <header className="mb-3 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">{title}</h2>
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/40">
          {total} · peak {max}
        </span>
      </header>
      <div role="img" aria-label={`${title}. Total ${total}, peak ${max}.`} className="flex h-24 w-full items-end gap-px">
        {rows.map((d) => (
          <div key={d.label} className="group flex h-full flex-1 flex-col justify-end">
            <div
              className="w-full rounded-t-[1px] bg-gate-gold/70 transition-colors group-hover:bg-gate-gold"
              style={{ height: `${d.cnt === 0 ? 2 : Math.max(6, (d.cnt / max) * 100)}%`, opacity: d.cnt === 0 ? 0.25 : 1 }}
              title={`${d.label}: ${d.cnt}`}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] text-foreground/40">
        <span>{rows[0]?.label}</span>
        <span>{rows[rows.length - 1]?.label}</span>
      </div>
    </section>
  );
}

function Breakdown({
  title,
  unit,
  rows,
}: {
  title: string;
  unit: string;
  rows: Array<{ key: string; label: string; cnt: number }>;
}) {
  const max = Math.max(1, ...rows.map((r) => r.cnt));
  return (
    <section className="border border-border bg-card">
      <header className="flex items-center justify-between border-b border-border px-6 py-4">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">{title}</h2>
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/40">{unit}</span>
      </header>
      {rows.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm font-light text-foreground/50">No data yet.</p>
      ) : (
        <ul className="max-h-80 divide-y divide-border overflow-auto">
          {rows.map((r) => (
            <li key={r.key} className="flex items-center gap-4 px-6 py-2.5">
              <span className="w-52 shrink-0 truncate text-sm font-light text-foreground">{r.label}</span>
              <div className="h-1.5 flex-1 rounded-full bg-muted/40">
                <div className="h-1.5 rounded-full bg-gate-gold/70" style={{ width: `${(r.cnt / max) * 100}%` }} />
              </div>
              <span className="w-10 text-right text-sm font-semibold text-foreground">{r.cnt}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
