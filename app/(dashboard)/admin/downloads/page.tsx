import { desc, gte, ne, sql, and } from "drizzle-orm";
import { Clock } from "lucide-react";
import { requireRole } from "@/lib/authz";
import { db } from "@/lib/db";
import { fileDownloads } from "@/lib/db/schema";
import { PAST_SETS_2026, SAMPLE_SETS_2027 } from "@/lib/samples-2027";

// Sample-paper download metrics. Bots (classified by user agent) are excluded.
const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function timeAgo(d: Date): string {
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

export default async function DownloadsPage() {
  await requireRole(["admin", "super_admin"]);

  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS);
  const sevenDaysAgo = new Date(now.getTime() - 7 * DAY_MS);
  const human = ne(fileDownloads.userAgentClass, "bot");
  const uniq = sql<number>`count(distinct coalesce(${fileDownloads.visitorId}, ${fileDownloads.ipHash}))::int`;

  const [[totals], [week], byFile, byCountry, byCity, daily, recent] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        visitors: uniq,
        countries: sql<number>`count(distinct ${fileDownloads.countryCode})::int`,
      })
      .from(fileDownloads)
      .where(human),
    db
      .select({ cnt: sql<number>`count(*)::int`, visitors: uniq })
      .from(fileDownloads)
      .where(and(human, gte(fileDownloads.downloadedAt, sevenDaysAgo))),
    db
      .select({ fileId: fileDownloads.fileId, cnt: sql<number>`count(*)::int`, visitors: uniq })
      .from(fileDownloads)
      .where(human)
      .groupBy(fileDownloads.fileId),
    db
      .select({ code: fileDownloads.countryCode, cnt: sql<number>`count(*)::int`, visitors: uniq })
      .from(fileDownloads)
      .where(human)
      .groupBy(fileDownloads.countryCode)
      .orderBy(sql`count(*) desc`),
    db
      .select({
        city: fileDownloads.city,
        region: fileDownloads.region,
        code: fileDownloads.countryCode,
        cnt: sql<number>`count(*)::int`,
        visitors: uniq,
      })
      .from(fileDownloads)
      .where(human)
      .groupBy(fileDownloads.city, fileDownloads.region, fileDownloads.countryCode)
      .orderBy(sql`count(*) desc`)
      .limit(30),
    db
      .select({
        day: sql<string>`date_trunc('day', ${fileDownloads.downloadedAt})::date::text`,
        cnt: sql<number>`count(*)::int`,
      })
      .from(fileDownloads)
      .where(and(human, gte(fileDownloads.downloadedAt, thirtyDaysAgo)))
      .groupBy(sql`date_trunc('day', ${fileDownloads.downloadedAt})`)
      .orderBy(sql`date_trunc('day', ${fileDownloads.downloadedAt})`),
    db.select().from(fileDownloads).orderBy(desc(fileDownloads.downloadedAt)).limit(50),
  ]);

  const fileMap = new Map(byFile.map((r) => [r.fileId, r]));
  const dailyMap = new Map(daily.map((d) => [d.day, d.cnt]));
  const days: Array<{ label: string; cnt: number }> = [];
  for (let i = 29; i >= 0; i--) {
    const iso = startOfDay(new Date(now.getTime() - i * DAY_MS)).toISOString().slice(0, 10);
    days.push({ label: iso, cnt: dailyMap.get(iso) ?? 0 });
  }
  const maxDay = Math.max(1, ...days.map((d) => d.cnt));

  return (
    <div className="flex max-w-6xl flex-col gap-8">
      <div className="flex flex-col gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-gate-gold">Admin · Prepare</span>
        <h1 className="font-serif text-4xl font-light text-foreground">Paper downloads</h1>
        <p className="mt-1 text-sm font-light text-foreground/60">
          Anonymous downloads from /prepare. Bots are excluded. &ldquo;People&rdquo; = distinct browsers (cookie), or
          distinct anonymised IPs where no cookie was set.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Total downloads" value={totals?.total ?? 0} />
        <Kpi label="People (all time)" value={totals?.visitors ?? 0} accent />
        <Kpi label="Downloads, last 7 days" value={week?.cnt ?? 0} sub={`${week?.visitors ?? 0} people`} />
        <Kpi label="Countries" value={totals?.countries ?? 0} />
      </div>

      <section className="border border-border bg-card p-6">
        <header className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">Downloads per day, last 30 days</h2>
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/40">Peak day: {maxDay}</span>
        </header>
        <div role="img" aria-label={`Downloads per day, last 30 days. Peak ${maxDay}.`} className="flex h-32 w-full items-end gap-1">
          {days.map((d) => (
            <div key={d.label} className="group flex flex-1 flex-col items-center justify-end">
              <div
                className="w-full rounded-t-sm bg-gate-gold/70 transition-colors group-hover:bg-gate-gold"
                style={{ height: `${Math.max(2, (d.cnt / maxDay) * 100)}%` }}
                title={`${d.label}: ${d.cnt}`}
              />
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between font-mono text-[10px] text-foreground/40">
          <span>{days[0]?.label}</span>
          <span>{days[days.length - 1]?.label}</span>
        </div>
      </section>

      <section className="border border-border bg-card">
        <header className="border-b border-border px-6 py-4">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">By paper</h2>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/30">
              <tr className="text-left text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/50">
                <th className="px-4 py-3">Set</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">Questions</th>
                <th className="px-4 py-3 text-right">Solutions</th>
                <th className="px-4 py-3 text-right">People (questions)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {[
                ...SAMPLE_SETS_2027.map((s) => ({ ...s, set: "Sample 2027" })),
                ...PAST_SETS_2026.map((s) => ({ ...s, set: "Summer 2026" })),
              ].map((s) => {
                const q = fileMap.get(s.questions.id);
                const so = fileMap.get(s.solutions.id);
                return (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 text-foreground/60">{s.set}</td>
                    <td className="px-4 py-2.5 text-foreground/80">{s.subject}</td>
                    <td className="px-4 py-2.5 text-foreground/70">
                      Cat {s.category} · Grades {s.grades}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-foreground">{q?.cnt ?? 0}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-foreground">{so?.cnt ?? 0}</td>
                    <td className="px-4 py-2.5 text-right text-foreground/70">{q?.visitors ?? 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <Breakdown
          title="By country"
          rows={byCountry.map((r) => ({ key: r.code ?? "?", label: country(r.code), cnt: r.cnt, visitors: r.visitors }))}
        />
        <Breakdown
          title="Top cities"
          rows={byCity.map((r) => ({
            key: `${r.code}|${r.region}|${r.city}`,
            label: [r.city ?? "Unknown city", r.code].filter(Boolean).join(", "),
            cnt: r.cnt,
            visitors: r.visitors,
          }))}
        />
      </div>

      <section className="border border-border bg-card">
        <header className="border-b border-border px-6 py-4">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">Recent downloads</h2>
        </header>
        {recent.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm font-light text-foreground/50">No downloads yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/30">
                <tr className="text-left text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/50">
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">File</th>
                  <th className="px-4 py-3">Country</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">From</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recent.map((r) => (
                  <tr key={r.id}>
                    <td className="inline-flex items-center gap-1.5 px-4 py-3 text-foreground/70">
                      <Clock className="h-3 w-3 text-foreground/40" aria-hidden />
                      {timeAgo(r.downloadedAt)}
                    </td>
                    <td className="px-4 py-3 text-foreground/80">
                      {r.subject} · Cat {r.category} · {r.fileKind}
                    </td>
                    <td className="px-4 py-3 text-foreground/70">{r.countryCode ?? "—"}</td>
                    <td className="px-4 py-3 text-foreground/70">{r.city ?? "—"}</td>
                    <td className="px-4 py-3 capitalize text-foreground/70">{r.userAgentClass}</td>
                    <td className="px-4 py-3 text-foreground/50">{r.referrerHost ?? "direct"}</td>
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
      <span className={`font-serif text-3xl font-light ${accent ? "text-gate-gold" : "text-foreground"}`}>
        {value.toLocaleString("en-US")}
      </span>
      {sub && <span className="text-[11px] text-foreground/50">{sub}</span>}
    </div>
  );
}

function Breakdown({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ key: string; label: string; cnt: number; visitors: number }>;
}) {
  const max = Math.max(1, ...rows.map((r) => r.cnt));
  return (
    <section className="border border-border bg-card">
      <header className="flex items-center justify-between border-b border-border px-6 py-4">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">{title}</h2>
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/40">downloads · people</span>
      </header>
      {rows.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm font-light text-foreground/50">No data yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((r) => (
            <li key={r.key} className="flex items-center gap-4 px-6 py-2.5">
              <span className="w-48 shrink-0 truncate text-sm font-light text-foreground">{r.label}</span>
              <div className="h-1.5 flex-1 rounded-full bg-muted/40">
                <div className="h-1.5 rounded-full bg-gate-gold/70" style={{ width: `${(r.cnt / max) * 100}%` }} />
              </div>
              <span className="w-10 text-right text-sm font-semibold text-foreground">{r.cnt}</span>
              <span className="w-10 text-right text-xs text-foreground/50">{r.visitors}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
