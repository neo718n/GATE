"use client";

import { useEffect, useState } from "react";
import { animate, motion, useReducedMotion } from "motion/react";
import { Check, ChevronDown, Lightbulb } from "lucide-react";
import { verdictHint } from "@/lib/informatics/hints";
import { formatMemory, verdictDot, verdictTone, VERDICT_HEX } from "@/lib/informatics/labels";
import type { JudgeProfile } from "@/lib/informatics/owner";
import type { SubmissionView } from "@/lib/informatics/view";
import { VERDICT_LABELS } from "@/lib/informatics/view";
import type { SubtaskResult } from "@/lib/judge/types";
import { cn } from "@/lib/utils";

const isPending = (s: SubmissionView) => s.status === "queued" || s.status === "running";

/** Polls while the submission is queued or running (2 s, backing off to 5 s). */
export function useSubmissionPolling(initial: SubmissionView, profile: JudgeProfile) {
  const [view, setView] = useState(initial);
  const pending = isPending(view);
  const id = view.id;

  useEffect(() => {
    // A new submission replaces the old one (drawer reuse).
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset when the parent passes a new submission
    setView(initial);
  }, [initial]);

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

  return view;
}

export function SubmissionResult({
  initial,
  profile,
  compact = false,
}: {
  initial: SubmissionView;
  profile: JudgeProfile;
  /** Inside the editor drawer: tighter spacing, no toolchain line. */
  compact?: boolean;
}) {
  const view = useSubmissionPolling(initial, profile);
  return <ResultBody view={view} compact={compact} />;
}

export function ResultBody({ view, compact = false }: { view: SubmissionView; compact?: boolean }) {
  const pending = isPending(view);

  if (pending) return <JudgingState status={view.status} compact={compact} />;

  if (view.status === "error") {
    return (
      <div className="border border-[#B3362B]/25 bg-[#B3362B]/[0.04] px-5 py-4" role="alert">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B3362B]">Not judged</p>
        <p className="text-sm font-light text-foreground/75">{view.error}</p>
      </div>
    );
  }

  const label = VERDICT_LABELS[view.verdict ?? ""] ?? view.verdict;
  const scored = view.subtaskResults ?? [];
  const full = view.verdict === "OK" && (view.score ?? 0) === view.maxScore && view.maxScore > 0;
  const hint = verdictHint(view.verdict, view.language);

  return (
    <div className={cn("flex flex-col", compact ? "gap-4" : "gap-6")} aria-live="polite">
      <div className={cn("relative grid grid-cols-[auto_1fr] items-center gap-5 overflow-hidden border border-border bg-card", compact ? "px-5 py-4" : "px-6 py-6")}>
        <div className="flex items-end gap-2">
          <ScoreCounter value={view.score ?? 0} className={cn("font-serif font-light leading-none text-foreground lining-nums tabular-nums", compact ? "text-5xl" : "text-6xl")} />
          <span className={cn("mb-1 font-light text-foreground/35", compact ? "text-xl" : "text-2xl")}>/ {view.maxScore}</span>
        </div>
        <div className="flex min-w-0 items-center justify-between gap-4 border-l border-border pl-5">
          <div className="flex min-w-0 flex-col gap-1">
            <p className={cn("text-lg font-medium", verdictTone(view.verdict))}>{full ? "Full score. Problem solved." : label}</p>
            {!compact && (view.timeLimitMs || view.toolchain) && (
              <p className="truncate text-[11px] font-light text-foreground/45">
                {view.timeLimitMs ? `Time limit ${view.timeLimitMs} ms per test` : null}
                {view.timeLimitMs && view.toolchain ? " · " : null}
                {view.toolchain}
              </p>
            )}
            {scored.length > 0 && <SubtaskBar subtasks={scored} />}
          </div>
          {full && <GoldSeal size={compact ? 52 : 64} />}
        </div>
      </div>

      {hint && !full && (
        <div className="flex gap-3 border border-gate-gold/30 bg-gate-gold/[0.06] px-5 py-4">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-gate-gold" aria-hidden />
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-semibold text-foreground">{hint.title}</p>
            <ul className="flex flex-col gap-1">
              {hint.tips.map((tip) => (
                <li key={tip} className="text-[13px] font-light leading-relaxed text-foreground/70">
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {view.verdict === "CE" && (
        <section className="flex flex-col gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">Compiler output</p>
          <pre className="max-h-96 overflow-x-auto whitespace-pre-wrap border border-border bg-[#FFFDF8] px-5 py-4 font-mono text-[12px] leading-[1.55] text-[#1B2433]">
            {view.compileLog}
          </pre>
        </section>
      )}

      {scored.length > 0 && (
        <section className="flex flex-col gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">Subtasks</p>
          <ul className="flex flex-col divide-y divide-border border border-border bg-card">
            {scored.map((st, i) => (
              <SubtaskRow key={st.index} st={st} order={i} />
            ))}
          </ul>
          <p className="text-[11px] font-light text-foreground/45">
            A subtask scores only if all its tests pass; it stops at the first failed test.
          </p>
        </section>
      )}

      {view.verdict !== "CE" && view.compileLog && (
        <details className="border border-border bg-card">
          <summary className="cursor-pointer list-none px-5 py-3 text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">
            Compiler warnings
          </summary>
          <pre className="max-h-72 overflow-x-auto whitespace-pre-wrap border-t border-border px-5 py-4 font-mono text-[12px] leading-[1.55] text-foreground/70">
            {view.compileLog}
          </pre>
        </details>
      )}
    </div>
  );
}

/* ───────────────────────── Pieces ───────────────────────── */

const STEPS = [
  { key: "queued", label: "Queued" },
  { key: "running", label: "Compiling & running" },
  { key: "done", label: "Result" },
] as const;

function JudgingState({ status, compact }: { status: string; compact: boolean }) {
  const current = status === "queued" ? 0 : 1;
  return (
    <div className={cn("flex flex-col gap-4 border border-border bg-card", compact ? "px-5 py-4" : "px-6 py-6")} aria-live="polite">
      <ol className="flex items-center gap-3">
        {STEPS.map((s, i) => (
          <li key={s.key} className="flex items-center gap-3">
            <span className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                {i === current && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gate-gold/60" />}
                <span className={cn("relative inline-flex h-2.5 w-2.5 rounded-full", i < current ? "bg-[#1F7A4D]" : i === current ? "bg-gate-gold" : "bg-foreground/15")} />
              </span>
              <span className={cn("text-[11px] font-semibold uppercase tracking-[0.16em]", i <= current ? "text-foreground" : "text-foreground/35")}>{s.label}</span>
            </span>
            {i < STEPS.length - 1 && <span className="h-px w-6 bg-border sm:w-10" />}
          </li>
        ))}
      </ol>
      <p className="text-xs font-light text-foreground/55">
        Your code runs on the hidden tests in a fresh sandbox. This usually takes 10–30 seconds; the result is saved if you leave.
      </p>
    </div>
  );
}

function ScoreCounter({ value, className }: { value: number; className?: string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no animation for reduced motion
      setShown(value);
      return;
    }
    const controls = animate(0, value, { duration: 0.8, ease: "easeOut", onUpdate: (v) => setShown(Math.round(v)) });
    return () => controls.stop();
  }, [value, reduce]);
  return <span className={className}>{shown}</span>;
}

/** Gold seal for a full score: the ring and tick draw themselves once. */
export function GoldSeal({ size = 64 }: { size?: number }) {
  const reduce = useReducedMotion();
  const draw = (delay: number) =>
    reduce ? {} : { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: 0.6, delay, ease: "easeInOut" as const } };
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="shrink-0"
      aria-label="Full score"
      role="img"
      initial={reduce ? false : { scale: 0.85, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 18 }}
    >
      <circle cx="32" cy="32" r="30" fill="#C9993A" fillOpacity="0.1" />
      <motion.circle cx="32" cy="32" r="27" fill="none" stroke="#C9993A" strokeWidth="2" {...draw(0)} />
      <motion.circle cx="32" cy="32" r="22" fill="none" stroke="#C9993A" strokeWidth="0.75" strokeDasharray="2 3" {...draw(0.2)} />
      <motion.path d="M21 33 L29 41 L44 24" fill="none" stroke="#A87A1F" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" {...draw(0.45)} />
    </motion.svg>
  );
}

/** One segment per subtask, width by points, colour by verdict. */
export function SubtaskBar({ subtasks }: { subtasks: SubtaskResult[] }) {
  const scored = subtasks.filter((s) => s.maxPoints > 0);
  if (scored.length === 0) return null;
  return (
    <div className="mt-1 flex h-1.5 w-full max-w-xs gap-1" aria-hidden>
      {scored.map((s) => (
        <span
          key={s.index}
          className="h-full rounded-full"
          style={{ flexGrow: s.maxPoints, backgroundColor: s.points === s.maxPoints ? VERDICT_HEX.OK : s.verdict === "SKIPPED" ? "rgba(11,31,58,0.10)" : (VERDICT_HEX[s.verdict] ?? "rgba(11,31,58,0.15)") }}
        />
      ))}
    </div>
  );
}

function SubtaskRow({ st, order }: { st: SubtaskResult; order: number }) {
  const reduce = useReducedMotion();
  const run = st.tests.filter((t) => t.verdict !== "SKIPPED");
  const passed = st.tests.filter((t) => t.verdict === "OK").length;
  return (
    <li>
      <details className="group">
        <summary className="grid cursor-pointer list-none grid-cols-[5rem_1fr_auto_auto] items-center gap-4 px-5 py-3.5 hover:bg-muted/30">
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/45">Subtask {st.index}</span>
          <span className="flex min-w-0 flex-col gap-1.5">
            <span className={cn("text-sm", verdictTone(st.verdict))}>
              {VERDICT_LABELS[st.verdict] ?? st.verdict}
              <span className="ml-2 text-[11px] font-light text-foreground/40">
                {passed} / {st.tests.length} tests
              </span>
            </span>
            <span className="flex flex-wrap gap-[3px]" aria-hidden>
              {st.tests.map((t, i) => (
                <motion.span
                  key={t.name}
                  className={cn("h-1.5 w-1.5 rounded-full", verdictDot(t.verdict === "SKIPPED" ? null : t.verdict))}
                  initial={reduce ? false : { opacity: 0, scale: 0.4 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: reduce ? 0 : order * 0.12 + i * 0.03 }}
                />
              ))}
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
                  <th className="py-1.5 pr-4 text-right font-semibold">Time</th>
                  <th className="py-1.5 text-right font-semibold">Memory</th>
                </tr>
              </thead>
              <tbody>
                {st.tests.map((t) => (
                  <tr key={t.name} className="border-t border-border/60">
                    <td className="py-1.5 pr-4 font-mono text-foreground/60">{t.name}</td>
                    <td className={cn("py-1.5 pr-4", verdictTone(t.verdict))}>
                      <span className="inline-flex items-center gap-1.5">
                        {t.verdict === "OK" && <Check className="h-3 w-3" aria-hidden />}
                        {VERDICT_LABELS[t.verdict] ?? t.verdict}
                      </span>
                    </td>
                    <td className="py-1.5 pr-4 text-right tabular-nums text-foreground/60">{t.timeMs === null ? "—" : `${t.timeMs} ms`}</td>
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
}
