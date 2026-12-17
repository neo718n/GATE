"use client";

import { OTPInput, type SlotProps } from "input-otp";
import { cn } from "@/lib/utils";

// Code slots styled after Watermelon UI "Input OTP 10": two groups of three
// with a dot between them.
function Slot({ char, hasFakeCaret, isActive }: SlotProps) {
  return (
    <div
      className={cn(
        "relative flex h-14 w-11 items-center justify-center rounded-2xl border bg-white font-serif text-2xl text-ink transition-all sm:w-12",
        isActive ? "border-gate-gold shadow-[0_0_0_4px_rgba(201,153,58,0.18)]" : "border-ink/10",
      )}
    >
      {char}
      {hasFakeCaret && <span className="absolute h-6 w-px animate-pulse bg-ink" />}
    </div>
  );
}

export function CodeInput({
  value,
  onChange,
  onComplete,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  label: string;
}) {
  return (
    <OTPInput
      maxLength={6}
      value={value}
      onChange={onChange}
      onComplete={onComplete}
      autoFocus
      aria-label={label}
      inputMode="numeric"
      autoComplete="one-time-code"
      containerClassName="flex items-center justify-center gap-2"
      render={({ slots }) => (
        <>
          <div className="flex gap-2">{slots.slice(0, 3).map((s, i) => <Slot key={i} {...s} />)}</div>
          <span className="h-2 w-2 rounded-full bg-gate-gold" />
          <div className="flex gap-2">{slots.slice(3).map((s, i) => <Slot key={i} {...s} />)}</div>
        </>
      )}
    />
  );
}
