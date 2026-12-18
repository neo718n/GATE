"use client";

import { useMemo, useState } from "react";
import { Link, useLocale } from "@/lib/i18n/client";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { ArrowUpRight, Download, FileText, Lock } from "lucide-react";
import {
  GRADE_BANDS,
  PREP_FILE_LABEL,
  PREP_KIND_LABEL,
  PREP_RESOURCES,
  PREP_SUBJECTS,
  PREP_SUBJECT_RU,
  type GradeBand,
  type PrepKind,
  type PrepSubject,
} from "@/lib/prepare";
import { cn } from "@/lib/utils";
import { InformaticsPanel, INFORMATICS_BANDS } from "./informatics-panel";
import { SampleGroups } from "./sample-groups";

const KINDS: PrepKind[] = ["sample", "past-paper"];

function Chip({
  active,
  onClick,
  children,
  group,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  group: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "relative isolate h-10 rounded-full px-4 text-[13px] font-semibold transition-colors",
        active ? "text-ivory" : "text-ink-2 hover:text-ink",
      )}
    >
      {active && (
        <motion.span
          layoutId={`chip-${group}`}
          className="absolute inset-0 -z-10 rounded-full bg-ink"
          transition={{ type: "spring", stiffness: 400, damping: 32 }}
        />
      )}
      {children}
    </button>
  );
}

function sampleEmpty(subject: PrepSubject | null, band: GradeBand | null, ru: boolean): string {
  const early = band === "1–2" || band === "3–4" || band === "5–6";
  if (subject === "Informatics" && early)
    return ru ? "Информатика — с 7 класса." : "Informatics starts in grade 7.";
  if ((subject === "Physics" || subject === "Chemistry") && early)
    return ru ? "Физика и химия — с 7 класса." : "Physics and Chemistry start in grade 7.";
  return ru ? "Для этого выбора примеров пока нет." : "No sample paper for this choice yet.";
}

export function PrepareBrowser({ informaticsOpen }: { informaticsOpen: boolean }) {
  const locale = useLocale();
  const ru = locale === "ru";
  const [subject, setSubject] = useState<PrepSubject | null>(null);
  const [band, setBand] = useState<GradeBand | null>(null);

  const filtered = useMemo(
    () => PREP_RESOURCES.filter((r) => (!subject || r.subject === subject) && (!band || r.bands.includes(band))),
    [subject, band],
  );

  return (
    <div className="flex flex-col gap-14">
      <div className="glass sticky top-24 z-20 flex flex-col gap-3 rounded-[1.75rem] p-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1">
          <span className="px-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-ink-3">{ru ? "Предмет" : "Subject"}</span>
          <Chip group="subject" active={!subject} onClick={() => setSubject(null)}>
            {ru ? "Все" : "All"}
          </Chip>
          {PREP_SUBJECTS.map((s) => (
            <Chip key={s} group="subject" active={subject === s} onClick={() => setSubject(s)}>
              {ru ? PREP_SUBJECT_RU[s] : s}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="px-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-ink-3">{ru ? "Классы" : "Grades"}</span>
          <Chip group="band" active={!band} onClick={() => setBand(null)}>
            {ru ? "Все" : "All"}
          </Chip>
          {GRADE_BANDS.map((b) => (
            <Chip key={b} group="band" active={band === b} onClick={() => setBand(b)}>
              {b}
            </Chip>
          ))}
        </div>
      </div>

      {KINDS.map((kind) => {
        const items = filtered.filter((r) => r.kind === kind);
        // Informatics samples live on the online judge, not in PDFs.
        const judge =
          informaticsOpen &&
          kind === "sample" &&
          (!subject || subject === "Informatics") &&
          (!band || INFORMATICS_BANDS.includes(band));
        const count = items.length + (judge ? (band ? 1 : INFORMATICS_BANDS.length) : 0);
        return (
          <section key={kind} className="flex flex-col gap-6">
            <div className="flex items-baseline gap-4">
              <h2 className="font-serif text-3xl font-medium text-ink md:text-5xl">{PREP_KIND_LABEL[locale][kind]}</h2>
              <div className="h-px flex-1 bg-line" />
              <motion.span
                key={count}
                initial={{ y: -8, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="font-serif text-2xl tabular-nums text-ink-3"
              >
                {count}
              </motion.span>
            </div>

            <p className="-mt-2 text-[15px] text-ink-2">
              {kind === "sample" && subject === "Informatics"
                ? ru
                  ? "12 задач в каждой категории — решаются и проверяются онлайн."
                  : "12 problems per category, solved and checked online."
                : kind === "sample"
                ? ru
                  ? "12 задач в каждом варианте и подробные решения. PDF на английском языке."
                  : "12 problems per paper, with full worked solutions. PDF, in English."
                : ru
                  ? "Задания лета 2026 года с подробными решениями. PDF на английском языке."
                  : "The Summer 2026 papers, with full worked solutions. PDF, in English."}
            </p>

            {items.length === 0 && judge ? (
              <InformaticsPanel band={band} ru={ru} />
            ) : items.length === 0 ? (
              <p className="rounded-[1.5rem] border border-dashed border-ink/15 px-6 py-10 text-center text-[15px] text-ink-3">
                {kind === "sample"
                  ? sampleEmpty(subject, band, ru)
                  : ru
                    ? "Для этого предмета и класса материалов пока нет."
                    : "Nothing here for this subject and grade yet."}
              </p>
            ) : kind === "sample" ? (
              <>
                <SampleGroups items={items} locale={locale} />
                {judge && <InformaticsPanel band={band} ru={ru} />}
              </>
            ) : (
              <>
              {items.some((r) => r.sample) && <SampleGroups items={items.filter((r) => r.sample)} locale={locale} />}
              {items.some((r) => !r.sample) && (
              <LayoutGroup>
                <motion.ul layout className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  <AnimatePresence mode="popLayout">
                    {items.filter((r) => !r.sample).map((r) => {
                      const body = (
                        <>
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-ivory-2 text-gate-gold">
                            <FileText className="h-5 w-5" />
                          </span>
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <span className="text-[15px] font-semibold leading-snug text-ink">{r.copy[locale].title}</span>
                            {r.copy[locale].note && <span className="text-[12px] text-ink-3">{r.copy[locale].note}</span>}
                          </div>
                          {r.files ? null : r.href ? (
                            <ArrowUpRight className="h-5 w-5 shrink-0 text-ink-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-3">
                              <Lock className="h-3 w-3" /> {ru ? "Скоро" : "Soon"}
                            </span>
                          )}
                        </>
                      );
                      const cls =
                        "group flex h-full items-center gap-4 rounded-[1.5rem] border border-line bg-white p-4 pr-5 transition-all duration-300";
                      return (
                        <motion.li
                          key={r.id}
                          layout
                          initial={{ opacity: 0, scale: 0.96 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.96 }}
                          transition={{ type: "spring", stiffness: 300, damping: 30 }}
                        >
                          {r.files ? (
                            <div className={cn(cls, "flex-col items-stretch gap-4 sm:flex-row sm:items-center")}>
                              <div className="flex min-w-0 flex-1 items-center gap-4">{body}</div>
                              <div className="flex shrink-0 gap-2">
                                {r.files.map((f) => (
                                  // Plain <a>: /api routes are never localised, and the route
                                  // logs the download before redirecting to the PDF.
                                  <a
                                    key={f.kind}
                                    href={f.href}
                                    rel="nofollow"
                                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[12px] font-semibold text-ink transition-colors hover:border-gate-gold hover:text-gate-gold"
                                  >
                                    <Download className="h-3.5 w-3.5" aria-hidden />
                                    {PREP_FILE_LABEL[locale][f.kind]}
                                  </a>
                                ))}
                              </div>
                            </div>
                          ) : r.href ? (
                            <Link href={r.href} className={cn(cls, "hover:border-gate-gold hover:shadow-[0_20px_40px_-25px_rgba(11,31,58,0.4)]")}>
                              {body}
                            </Link>
                          ) : (
                            <div className={cls}>{body}</div>
                          )}
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </motion.ul>
              </LayoutGroup>
              )}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
