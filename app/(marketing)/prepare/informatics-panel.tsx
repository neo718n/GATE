"use client";

import { ArrowUpRight, Code2 } from "lucide-react";
import { Link } from "@/lib/i18n/client";
import type { GradeBand } from "@/lib/prepare";

// Informatics has no PDF samples: the sample problems are solved on the
// online judge at /informatics (C++ or Python, hidden tests).
const CATEGORIES: { category: 4 | 5 | 6; band: GradeBand }[] = [
  { category: 4, band: "7–8" },
  { category: 5, band: "9–10" },
  { category: 6, band: "11–12" },
];

export const INFORMATICS_BANDS: GradeBand[] = CATEGORIES.map((c) => c.band);

export function InformaticsPanel({ band, ru }: { band: GradeBand | null; ru: boolean }) {
  const rows = CATEGORIES.filter((c) => !band || c.band === band);
  return (
    <div className="grid grid-cols-1 gap-6 rounded-[1.75rem] border border-line bg-white p-6 md:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-10">
      <div className="flex flex-col gap-3">
        <span className="inline-flex w-fit items-center gap-2 rounded-full bg-ivory-2 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-gate-gold">
          <Code2 className="h-3.5 w-3.5" aria-hidden />
          {ru ? "Информатика · онлайн" : "Informatics · online"}
        </span>
        <h3 className="font-serif text-2xl font-medium leading-tight text-ink md:text-3xl">
          {ru ? "Решайте задачи прямо на сайте" : "Solve the sample problems online"}
        </h3>
        <p className="text-[15px] leading-relaxed text-ink-2">
          {ru
            ? "Пишите решение на C++ или Python, и система сразу проверит его на скрытых тестах — как на Финале. Нужны только имя и почта: код для входа придёт на email."
            : "Write your solution in C++ or Python and it is checked on hidden tests right away, just like in the Final. All you need is your name and email: a sign-in code arrives by email."}
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {rows.map((c) => (
          <li key={c.category}>
            <Link
              href={`/informatics?cat=${c.category}`}
              className="group flex items-center gap-4 rounded-[1.25rem] border border-line bg-ivory/40 px-5 py-4 transition-all duration-300 hover:border-gate-gold hover:bg-white hover:shadow-[0_20px_40px_-25px_rgba(11,31,58,0.4)]"
            >
              <span className="font-serif text-3xl tabular-nums text-gate-gold">{c.category}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] font-semibold text-ink">
                  {ru ? `Категория ${c.category} · ${c.band} классы` : `Category ${c.category} · Grades ${c.band}`}
                </span>
                <span className="text-[12px] text-ink-3">
                  {ru ? "3 варианта · 12 задач · C++ и Python" : "3 sets · 12 problems · C++ and Python"}
                </span>
              </span>
              <span className="hidden text-[13px] font-semibold text-ink-2 transition-colors group-hover:text-gate-gold sm:inline">
                {ru ? "Решать" : "Solve online"}
              </span>
              <ArrowUpRight className="h-5 w-5 shrink-0 text-ink-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-gate-gold" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
