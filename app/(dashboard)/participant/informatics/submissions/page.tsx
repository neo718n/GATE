import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ChevronLeft } from "lucide-react";
import { LocalDate } from "@/components/ui/local-date";
import { db } from "@/lib/db";
import { informaticsProblems, informaticsSubmissions } from "@/lib/db/schema";
import { requireJudgeAccess } from "@/lib/informatics/guard";
import { verdictTone } from "@/lib/informatics/labels";
import { VERDICT_LABELS } from "@/lib/informatics/view";
import { LANGUAGE_LABELS, type Language } from "@/lib/judge/types";

export const metadata = { title: "Informatics · My submissions" };

export default async function InformaticsSubmissionsPage() {
  const { session } = await requireJudgeAccess();

  const rows = await db
    .select({
      id: informaticsSubmissions.id,
      language: informaticsSubmissions.language,
      status: informaticsSubmissions.status,
      verdict: informaticsSubmissions.verdict,
      score: informaticsSubmissions.score,
      maxScore: informaticsSubmissions.maxScore,
      createdAt: informaticsSubmissions.createdAt,
      title: informaticsProblems.title,
      slug: informaticsProblems.slug,
      category: informaticsProblems.category,
      problemSet: informaticsProblems.problemSet,
      slot: informaticsProblems.slot,
    })
    .from(informaticsSubmissions)
    .innerJoin(informaticsProblems, eq(informaticsProblems.id, informaticsSubmissions.problemId))
    .where(eq(informaticsSubmissions.userId, session.user.id))
    .orderBy(desc(informaticsSubmissions.createdAt))
    .limit(100);

  return (
    <div className="flex flex-col gap-8 max-w-4xl">
      <div className="flex flex-col gap-3">
        <Link
          href="/participant/informatics"
          className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/45 hover:text-gate-gold transition-colors w-fit"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Problems
        </Link>
        <div className="flex flex-col gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-gate-gold">Informatics</span>
          <h1 className="font-serif text-4xl font-light text-foreground">My submissions</h1>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="border border-border bg-card px-6 py-12 text-center">
          <p className="text-sm font-light text-foreground/50">You have not submitted anything yet.</p>
        </div>
      ) : (
        <div className="border border-border bg-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[10px] font-semibold uppercase tracking-[0.15em] text-foreground/40 border-b border-border">
                <th className="px-5 py-3 font-semibold">#</th>
                <th className="px-5 py-3 font-semibold">Problem</th>
                <th className="px-5 py-3 font-semibold">Language</th>
                <th className="px-5 py-3 font-semibold">Result</th>
                <th className="px-5 py-3 font-semibold text-right">Score</th>
                <th className="px-5 py-3 font-semibold text-right">Sent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => {
                const pending = r.status === "queued" || r.status === "running";
                const label = pending
                  ? "Judging…"
                  : r.status === "error"
                    ? "Judge error"
                    : VERDICT_LABELS[r.verdict ?? ""] ?? r.verdict;
                return (
                  <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-5 py-3">
                      <Link href={`/participant/informatics/submissions/${r.id}`} className="font-mono text-xs text-foreground/60 hover:text-gate-gold">
                        {r.id}
                      </Link>
                    </td>
                    <td className="px-5 py-3">
                      <Link href={`/participant/informatics/${r.slug}`} className="text-foreground hover:text-gate-gold">
                        {r.title}
                      </Link>
                      <span className="block text-[10px] font-light text-foreground/40">
                        Cat {r.category} · Set {r.problemSet} · Problem {r.slot}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs font-light text-foreground/60">
                      {LANGUAGE_LABELS[r.language as Language] ?? r.language}
                    </td>
                    <td className="px-5 py-3">
                      <Link
                        href={`/participant/informatics/submissions/${r.id}`}
                        className={`text-xs ${pending || r.status === "error" ? "text-foreground/50" : verdictTone(r.verdict)} hover:underline`}
                      >
                        {label}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums text-xs">
                      {r.score ?? "–"} / {r.maxScore}
                    </td>
                    <td className="px-5 py-3 text-right text-[11px] font-light text-foreground/50 whitespace-nowrap">
                      <LocalDate date={r.createdAt.toISOString()} showTime />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
