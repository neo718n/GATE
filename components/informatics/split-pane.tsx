"use client";

// Two resizable panes (statement | editor) on desktop; tabs on small screens.
// No dependency: pointer capture on the handle, width saved in localStorage.

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

const KEY = "gate-informatics-split";
const MIN = 28;
const MAX = 68;

export function SplitPane({
  left,
  right,
  leftLabel = "Statement",
  rightLabel = "Code",
}: {
  left: React.ReactNode;
  right: React.ReactNode;
  leftLabel?: string;
  rightLabel?: string;
}) {
  const [pct, setPct] = useState(45);
  const [dragging, setDragging] = useState(false);
  const [mobileTab, setMobileTab] = useState<"left" | "right">("left");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const v = Number(localStorage.getItem(KEY));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    if (v >= MIN && v <= MAX) setPct(v);
  }, []);

  const commit = (v: number) => {
    const n = Math.min(MAX, Math.max(MIN, v));
    setPct(n);
    localStorage.setItem(KEY, String(Math.round(n)));
  };

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || !box.current) return;
    const r = box.current.getBoundingClientRect();
    commit(((e.clientX - r.left) / r.width) * 100);
  }
  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowLeft") commit(pct - 2);
    if (e.key === "ArrowRight") commit(pct + 2);
  }

  return (
    <>
      {/* Small screens: tabs */}
      <div className="flex flex-col gap-4 lg:hidden">
        <div role="tablist" className="sticky top-16 z-10 flex border-b border-border bg-background/90 backdrop-blur">
          {(["left", "right"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={mobileTab === k}
              onClick={() => setMobileTab(k)}
              className={cn("relative flex-1 py-3 text-[11px] font-semibold uppercase tracking-[0.2em]", mobileTab === k ? "text-foreground" : "text-foreground/40")}
            >
              {k === "left" ? leftLabel : rightLabel}
              {mobileTab === k && <motion.span layoutId="inf-mobile-tab" className="absolute inset-x-6 -bottom-px h-0.5 bg-gate-gold" />}
            </button>
          ))}
        </div>
        <div hidden={mobileTab !== "left"}>{left}</div>
        <div hidden={mobileTab !== "right"} className="h-[78vh]">
          {right}
        </div>
      </div>

      {/* Desktop: resizable split */}
      <div ref={box} className={cn("hidden h-[calc(100vh-7.5rem)] min-h-[620px] lg:flex", dragging && "select-none")}>
        <div className="min-w-0 overflow-y-auto pr-1" style={{ width: `${pct}%` }}>
          {left}
        </div>
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize panels"
          aria-valuenow={Math.round(pct)}
          aria-valuemin={MIN}
          aria-valuemax={MAX}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          onKeyDown={onKeyDown}
          onDoubleClick={() => commit(45)}
          className="group relative mx-1.5 w-2 shrink-0 cursor-col-resize outline-none"
        >
          <span
            className={cn(
              "absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border transition-colors group-hover:bg-gate-gold group-focus-visible:bg-gate-gold",
              dragging && "bg-gate-gold",
            )}
          />
          <span className="absolute left-1/2 top-1/2 h-8 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground/15 transition-colors group-hover:bg-gate-gold" />
        </div>
        <div className="min-w-0 flex-1">{right}</div>
      </div>
    </>
  );
}
