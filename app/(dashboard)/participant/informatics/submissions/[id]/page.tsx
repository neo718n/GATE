import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ChevronLeft } from "lucide-react";
import { LocalDate } from "@/components/ui/local-date";
import { db } from "@/lib/db";
import { informaticsProblems, informaticsSubmissions } from "@/lib/db/schema";
import { requireJudgeAccess } from "@/lib/informatics/guard";
import { toSubmissionView } from "@/lib/informatics/view";
import { LANGUAGE_LABELS } from "@/lib/judge/types";
import { SubmissionResult } from "./submission-result";

export const metadata = { title: "Informatics · Submission" };

export default async function InformaticsSubmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, isAdmin } = await requireJudgeAccess();
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isInteger(id)) notFound();

  const sub = await db.query.informaticsSubmissions.findFirst({ where: eq(informaticsSubmissions.id, id) });
  if (!sub || (sub.userId !== session.user.id && !isAdmin)) notFound();
  const problem = await db.query.informaticsProblems.findFirst({ where: eq(informaticsProblems.id, sub.problemId) });
  if (!problem) notFound();

  const view = toSubmissionView(sub);

  return (
    <div className="flex flex-col gap-8 max-w-4xl">
      <div className="flex flex-col gap-3">
        <Link
          href={`/participant/informatics/${problem.slug}`}
          className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/45 hover:text-gate-gold transition-colors w-fit"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          {problem.title}
        </Link>
        <div className="flex flex-col gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-gate-gold">
            Submission #{sub.id}
          </span>
          <h1 className="font-serif text-4xl font-light text-foreground">{problem.title}</h1>
          <p className="text-xs font-light text-foreground/50">
            {LANGUAGE_LABELS[view.language] ?? view.language} · {(sub.codeBytes / 1024).toFixed(1)} KB · sent{" "}
            <LocalDate date={view.createdAt} showTime />
          </p>
        </div>
      </div>

      <SubmissionResult initial={view} />

      <details className="group border border-border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3 text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50 hover:text-foreground">
          Source code
          <span className="font-light normal-case tracking-normal text-foreground/40 group-open:hidden">Show</span>
          <span className="hidden font-light normal-case tracking-normal text-foreground/40 group-open:inline">Hide</span>
        </summary>
        <pre className="border-t border-border px-5 py-4 font-mono text-[13px] leading-[1.55] text-foreground overflow-x-auto max-h-[600px]">
          {sub.code}
        </pre>
      </details>

      <div className="flex gap-3">
        <Link
          href={`/participant/informatics/${problem.slug}`}
          className="inline-flex h-11 items-center px-5 rounded-xl bg-gate-gold text-gate-800 text-sm font-semibold hover:bg-gate-gold-2 transition-colors"
        >
          Back to the problem
        </Link>
        <Link
          href="/participant/informatics/submissions"
          className="inline-flex h-11 items-center px-5 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-foreground/5 transition-colors"
        >
          All submissions
        </Link>
      </div>
    </div>
  );
}
