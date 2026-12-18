"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text).catch(() => {});
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
      className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/40 hover:text-gate-gold transition-colors"
      aria-label={`Copy ${label}`}
    >
      {done ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      {done ? "Copied" : "Copy"}
    </button>
  );
}

export function ExampleBlock({ index, input, output }: { index: number; input: string; output: string }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 border border-border">
      {[
        { label: "Input", text: input },
        { label: "Output", text: output },
      ].map((part, i) => (
        <div key={part.label} className={i === 1 ? "border-t sm:border-t-0 sm:border-l border-border" : undefined}>
          <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-muted/30">
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/50">
              {part.label} {index}
            </span>
            <CopyButton text={part.text} label={`${part.label.toLowerCase()} ${index}`} />
          </div>
          <pre className="px-4 py-3 font-mono text-[13px] leading-[1.55] text-foreground overflow-x-auto max-h-72">
            {part.text}
          </pre>
        </div>
      ))}
    </div>
  );
}
