"use client";

import { AnimatePresence, motion } from "motion/react";
import { Download } from "lucide-react";
import type { Locale } from "@/lib/i18n/config";
import { PREP_SUBJECT_RU, type PrepResource, type PrepSubject } from "@/lib/prepare";
import { sampleDownloadHref, type SampleFile, type SampleSet } from "@/lib/samples-2027";
import { cn } from "@/lib/utils";

// GATE 2027 sample papers: one panel per subject, one row per grade, two labelled
// downloads per row. Pattern adapted from Watermelon UI file rows (file-upload-2)
// and grouped list rows (accordion-8), re-implemented with site tokens.

const SUBJECT_ORDER: PrepSubject[] = ["Mathematics", "English", "Physics", "Chemistry"];

const RANGE: Record<Locale, Record<string, string>> = {
  en: { Mathematics: "Grades 1–12", English: "Grades 1–12", Physics: "Grades 7–12", Chemistry: "Grades 7–12" },
  ru: { Mathematics: "1–12 классы", English: "1–12 классы", Physics: "7–12 классы", Chemistry: "7–12 классы" },
};

const SUBJECT_RU_FULL: Partial<Record<PrepSubject, string>> = { English: "Английский язык" };

const T = {
  en: {
    grades: (g: string) => `Grades ${g}`,
    category: (c: number) => `Category ${c}`,
    q: "Questions",
    s: "Solutions",
    pp: (n: number) => `${n} pp`,
    aria: (subj: string, g: string, kind: "q" | "s", n: number) =>
      `Download ${subj}, grades ${g}, ${kind === "q" ? "questions" : "solutions"} (PDF, ${n} pages)`,
  },
  ru: {
    grades: (g: string) => `${g} классы`,
    category: (c: number) => `Категория ${c}`,
    q: "Задания",
    s: "Решения",
    pp: (n: number) => `${n} стр.`,
    aria: (subj: string, g: string, kind: "q" | "s", n: number) =>
      `Скачать: ${subj.toLowerCase()}, ${g} классы, ${kind === "q" ? "задания" : "решения"} (PDF, ${n} стр.)`,
  },
} as const;

const btn =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-gold focus-visible:ring-offset-2 sm:h-9 sm:min-w-[8.75rem]";
const primary = "bg-ink text-ivory hover:bg-gate-gold hover:text-ink";
const secondary = "border border-line bg-white text-ink hover:border-gate-gold hover:text-gate-gold";

function FileLink({
  file,
  label,
  aria,
  variant,
  locale,
}: {
  file: SampleFile;
  label: string;
  aria: string;
  variant: "primary" | "secondary";
  locale: Locale;
}) {
  return (
    // Plain <a>: /api routes are not localised; the route logs the download, then redirects.
    <a
      href={sampleDownloadHref(file.id)}
      rel="nofollow"
      aria-label={aria}
      className={cn(btn, variant === "primary" ? primary : secondary)}
    >
      <Download className="size-3.5" aria-hidden />
      {label}
      <span className="font-normal tabular-nums opacity-60">· {T[locale].pp(file.pages)}</span>
    </a>
  );
}

export function SampleGroups({ items, locale }: { items: PrepResource[]; locale: Locale }) {
  const t = T[locale];
  const sets = items.map((r) => r.sample).filter((s): s is SampleSet => Boolean(s));
  const groups = SUBJECT_ORDER.map((subject) => ({
    subject,
    sets: sets.filter((s) => s.subject === subject),
  })).filter((g) => g.sets.length > 0);

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-6">
      <AnimatePresence mode="popLayout" initial={false}>
        {groups.map((g) => {
          const subjectName =
            locale === "ru" ? (SUBJECT_RU_FULL[g.subject] ?? PREP_SUBJECT_RU[g.subject]) : g.subject;
          const slug = g.subject.toLowerCase();
          return (
            <motion.section
              key={g.subject}
              layout
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              aria-labelledby={`sample-${slug}`}
              className="overflow-hidden rounded-[1.75rem] border border-line bg-white"
            >
              <header className="flex items-baseline justify-between gap-4 px-5 pb-4 pt-5 sm:px-6 sm:pt-6">
                <h3 id={`sample-${slug}`} className="font-serif text-2xl font-medium leading-none text-ink md:text-[28px]">
                  {subjectName}
                </h3>
                <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-3">
                  {RANGE[locale][g.subject]}
                </span>
              </header>
              <ul className="divide-y divide-line border-t border-line">
                <AnimatePresence mode="popLayout" initial={false}>
                  {g.sets.map((s) => (
                    <motion.li
                      key={s.id}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-ivory-2/50 sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:py-3.5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-4">
                        <span
                          aria-hidden
                          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-ivory-2 font-serif text-xl tabular-nums text-gate-gold"
                        >
                          {s.category}
                        </span>
                        <div className="flex flex-col">
                          <span className="text-[15px] font-semibold text-ink">{t.grades(s.grades)}</span>
                          <span className="text-[12px] text-ink-3">{t.category(s.category)}</span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                        <FileLink
                          file={s.questions}
                          label={t.q}
                          aria={t.aria(subjectName, s.grades, "q", s.questions.pages)}
                          variant="primary"
                          locale={locale}
                        />
                        <FileLink
                          file={s.solutions}
                          label={t.s}
                          aria={t.aria(subjectName, s.grades, "s", s.solutions.pages)}
                          variant="secondary"
                          locale={locale}
                        />
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </motion.section>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
