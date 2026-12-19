"use client";

// First-visit explainer: how standard input/output works. Dismissed for good.

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Terminal, X } from "lucide-react";

const KEY = "gate-informatics-onboarded";

export function OnboardingStrip() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the dismissal flag once
    setShow(localStorage.getItem(KEY) !== "1");
  }, []);
  const close = () => {
    localStorage.setItem(KEY, "1");
    setShow(false);
  };
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, height: 0, marginBottom: 0 }}
          className="relative mb-5 flex gap-4 border border-gate-gold/30 bg-gate-gold/[0.06] px-5 py-4"
        >
          <Terminal className="mt-0.5 h-5 w-5 shrink-0 text-gate-gold" aria-hidden />
          <div className="flex min-w-0 flex-col gap-2 pr-6">
            <p className="text-sm font-semibold text-foreground">New here? How your program talks to the judge</p>
            <p className="text-[13px] font-light leading-relaxed text-foreground/70">
              Your program reads the input from the keyboard (standard input) and prints only the answer. Don&apos;t print prompts
              like “Enter n:”. Each subtask scores when all its tests pass; submit as often as you like.
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <pre className="border border-border bg-[#FFFDF8] px-3 py-2 text-[12px] leading-relaxed text-[#1B2433]" style={{ fontFamily: "var(--font-code, ui-monospace), ui-monospace, monospace" }}>
{`long long n;
cin >> n;
cout << n * 2 << "\\n";`}
              </pre>
              <pre className="border border-border bg-[#FFFDF8] px-3 py-2 text-[12px] leading-relaxed text-[#1B2433]" style={{ fontFamily: "var(--font-code, ui-monospace), ui-monospace, monospace" }}>
{`n = int(input())
print(n * 2)`}
              </pre>
            </div>
          </div>
          <button type="button" onClick={close} aria-label="Dismiss" className="absolute right-3 top-3 rounded p-1 text-foreground/40 hover:bg-muted hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
