"use client";

import { useLocale } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const LABEL = {
  en: { paid: "Paid", unpaid: "Not paid", free: "Free place", invoiced: "Invoice open" },
  ru: { paid: "Оплачено", unpaid: "Не оплачено", free: "Бесплатно", invoiced: "Счёт выставлен" },
};

export type PayState = keyof (typeof LABEL)["en"];

export function StatusPill({ state }: { state: PayState }) {
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-semibold",
        state === "paid" && "bg-[#1f7a4d]/10 text-[#1f7a4d]",
        (state === "free" || state === "invoiced") && "bg-gate-gold/15 text-[#8a6420]",
        state === "unpaid" && "bg-ivory-2 text-ink-2",
      )}
    >
      {LABEL[useLocale()][state]}
    </span>
  );
}
