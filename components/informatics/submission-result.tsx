"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { formatMemory, verdictTone } from "@/lib/informatics/labels";
import type { JudgeProfile } from "@/lib/informatics/owner";
import type { SubmissionView } from "@/lib/informatics/view";
import { VERDICT_LABELS } from "@/lib/informatics/view";
import { cn } from "@/lib/utils";

const isPending = (s: SubmissionView) => s.status === "queued" || s.status === "running";

export function SubmissionResult({ initial, profile }: { initial: SubmissionView; profile: JudgeProfile }) {
  const [view, setView] = useState(initial);
  const pending = isPending(view);
  const id = view.id;

  // Poll while the submission is queued or running (2 s, backing off to 5 s).
  useEffect(() => {
    if (!pending) return;
    let delay = 2000;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await fetch(`/api/informatics/submissions/${id}?profile=${profile}`, { cache: "no-store" });
        if (res.ok) {
          const next = (await res.json()) as SubmissionView;
          if (cancelled) return;
          setView(next);
          if (!isPending(next)) return;
        }
      } catch {
        // transient network error: keep polling
      }
      delay = Math.min(delay + 1000, 5000);
      if (!cancelled) timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, delay);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, pending, profile]);

  if (pending) {
    return (
      <div className="flex items-center gap-4 border border-border bg-card px-6 py-6" aria-live="polite">
        <Loader2 className="h-5 w-5 animate-spin text-gate-gold" />
        <div className="flex flex-col gap-0.5">
          <p className="text-sm text-foreground">{view.status === "queued" ? "Waiting for the judge…" : "Running your code on the tests…"}</p>
          <p className="text-xs font-light text-foreground/50">This usually takes under a minute. You can leave this page; the result is saved.</p>
        </div>
      </div>
    );
  }

  if (view.status === "error") {
    return (
      <div className="border border-destructive/30 bg-destructive/5 px-6 py-5" role="alert">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-destructive mb-1">Not judged</p>
        <p className="text-sm font-light text-destructive/80">{view.error}</p>
      </div>
    );
  }

  const label = VERDICT_LABELS[view.verdict ?? ""] ?? view.verdict;
  const scored = view.subtaskResults ?? [];

  return (
    <div className="flex flex-col gap-6" aria-live="polite">
      <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-6 border border-border bg-card px-6 py-6">
        <div className="flex items-end gap-2">
          <span className="font-serif text-6xl font-light text-foreground tabular-nums leading-none">{view.score ?? 0}</span>
          <span className="text-2xl font-light text-foreground/35 mb-1">/ {view.maxScore}</span>
        </div>
        <div className="flex flex-col justify-end gap-1.5 sm:border-l sm:border-border sm:pl-6">
          <p className={cn("text-lg font-light", verdictTone(view.verdict))}>{label}</p>
          <p className="text-[11px] font-light text-foreground/45">
            {view.timeLimitMs ? `Time limit used: ${view.timeLimitMs} ms per test` : null}
            {view.timeLimitMs && view.toolchain ? " · " : null}
            {view.toolchain}
          </p>
        </div>
      </div>

      {view.verdict === "CE" && (
        <section className="flex flex-col gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">Compiler output</p>
          <pre className="border border-destructive/25 bg-card px-5 py-4 font-mono text-[12px] leading-[1.55] text-foreground/80 overflow-x-auto max-h-96 whitespace-pre-wrap">
            {view.compileLog}
          </pre>
        </section>
      )}

      {scored.length > 0 && (
        <section className="flex flex-col gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">Subtasks</p>
          <ul className="flex flex-col border border-border bg-card divide-y divide-border">
            {scored.map((st) => {
              const run = st.tests.filter((t) => t.verdict !== "SKIPPED");
              const passed = st.tests.filter((t) => t.verdict === "OK").length;
              return (
                <li key={st.index}>
                  <details className="group">
                    <summary className="grid cursor-pointer list-none grid-cols-[4.5rem_1fr_auto_auto] items-center gap-4 px-5 py-3.5 hover:bg-muted/30">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/45">
                        Subtask {st.index}
                      </span>
                      <span className={cn("text-sm", verdictTone(st.verdict))}>
                        {VERDICT_LABELS[st.verdict] ?? st.verdict}
                        <span className="ml-2 text-[11px] font-light text-foreground/40">
                          {passed} / {st.tests.length} tests passed
                        </span>
                      </span>
                      <span className="text-sm tabular-nums text-foreground">
                        {st.points}
                        <span className="text-foreground/35"> / {st.maxPoints}</span>
                      </span>
                      <ChevronDown className="h-4 w-4 text-foreground/30 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="border-t border-border px-5 py-3">
                      {run.length === 0 ? (
                        <p className="text-xs font-light text-foreground/45">Not run: a required subtask already failed.</p>
                      ) : (
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-[10px] font-semibold uppercase tracking-[0.15em] text-foreground/35">
                              <th className="py-1.5 pr-4 font-semibold">Test</th>
                              <th className="py-1.5 pr-4 font-semibold">Result</th>
                              <th className="py-1.5 pr-4 font-semibold text-right">Time</th>
                              <th className="py-1.5 font-semibold text-right">Memory</th>
                            </tr>
                          </thead>
                          <tbody>
                            {st.tests.map((t) => (
                              <tr key={t.name} className="border-t border-border/60">
                                <td className="py-1.5 pr-4 font-mono text-foreground/60">{t.name}</td>
                                <td className={cn("py-1.5 pr-4", verdictTone(t.verdict))}>
                                  {VERDICT_LABELS[t.verdict] ?? t.verdict}
                                </td>
                                <td className="py-1.5 pr-4 text-right tabular-nums text-foreground/60">
                                  {t.timeMs === null ? "—" : `${t.timeMs} ms`}
                                </td>
                                <td className="py-1.5 text-right tabular-nums text-foreground/60">{formatMemory(t.memoryKb)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] font-light text-foreground/45">
            Each subtask stops at its first failed test; the remaining tests are marked “Not run”.
          </p>
        </section>
      )}

      {view.verdict !== "CE" && view.compileLog && (
        <details className="border border-border bg-card">
          <summary className="cursor-pointer list-none px-5 py-3 text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">
            Compiler warnings
          </summary>
          <pre className="border-t border-border px-5 py-4 font-mono text-[12px] leading-[1.55] text-foreground/70 overflow-x-auto max-h-72 whitespace-pre-wrap">
            {view.compileLog}
          </pre>
        </details>
      )}
    </div>
  );
}
