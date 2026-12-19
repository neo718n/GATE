"use client";

// Tabs over the statement pane, with a sliding gold underline (after Watermelon
// UI "Fluid Tabs"). All panels are server-rendered; only visibility changes.

import { useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

export function PaneTabs({ tabs }: { tabs: { key: string; label: string; badge?: string; panel: React.ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.key);
  return (
    <div className="flex flex-col">
      <div role="tablist" className="sticky top-0 z-10 flex gap-1 border-b border-border bg-background/95 backdrop-blur">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`tab-${t.key}`}
            aria-selected={active === t.key}
            aria-controls={`panel-${t.key}`}
            onClick={() => setActive(t.key)}
            className={cn(
              "relative flex items-center gap-1.5 px-4 pb-3 pt-2 text-[11px] font-semibold uppercase tracking-[0.2em] transition-colors",
              active === t.key ? "text-foreground" : "text-foreground/40 hover:text-foreground/70",
            )}
          >
            {t.label}
            {t.badge && <span className="rounded-full bg-muted px-1.5 py-px text-[10px] tracking-normal text-foreground/60">{t.badge}</span>}
            {active === t.key && (
              <motion.span layoutId="inf-pane-tab" className="absolute inset-x-3 -bottom-px h-0.5 bg-gate-gold" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
            )}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.key} role="tabpanel" id={`panel-${t.key}`} aria-labelledby={`tab-${t.key}`} hidden={active !== t.key} className="pt-5">
          {t.panel}
        </div>
      ))}
    </div>
  );
}
