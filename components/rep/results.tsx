import { ChevronRight, ExternalLink } from "lucide-react";
import type { ApplicationResult, Award } from "@/lib/db/schema";
import { subjectLabel } from "@/lib/editions-ru";
import { Link } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/config";
import { SITE_URL } from "@/lib/site";
import type { Topic } from "@/lib/results/csv";
import type { ResultStudent } from "@/lib/results/queries";
import { cn } from "@/lib/utils";

const T = {
  en: {
    awards: { gold: "Gold medal", silver: "Silver medal", bronze: "Bronze medal", honorable_mention: "Honorable mention", participation: "Participation" },
    none: "No result",
    result: "Result",
    topics: "By topic",
    topicsLead: "Correct answers in each topic, strongest first.",
    certificate: "Open certificate",
    grade: (g: number) => `Grade ${g}`,
    groupTopics: (subject: string, n: number) => `${subject}: your ${n} students together`,
  },
  ru: {
    awards: { gold: "Золотая медаль", silver: "Серебряная медаль", bronze: "Бронзовая медаль", honorable_mention: "Похвальная грамота", participation: "Участие" },
    none: "Результата нет",
    result: "Результат",
    topics: "По темам",
    topicsLead: "Верные ответы по каждой теме, начиная с самой сильной.",
    certificate: "Открыть сертификат",
    grade: (g: number) => `${g} класс`,
    groupTopics: (subject: string, n: number) => `${subject}: ваша группа, учеников: ${n}`,
  },
};

export const awardLabel = (award: Award, locale: Locale) => T[locale].awards[award];
const share = (t: Topic) => t.correct / t.total;

function AwardPill({ award, locale }: { award: Award; locale: Locale }) {
  const medal = award === "gold" || award === "silver" || award === "bronze";
  return (
    <span className={cn("w-fit shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold", medal ? "bg-gate-gold/15 text-[#8a6420]" : "bg-ivory-2 text-ink-2")}>
      {awardLabel(award, locale)}
    </span>
  );
}

function TopicBars({ topics }: { topics: Topic[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {[...topics].sort((a, b) => share(b) - share(a)).map((t) => (
        <li key={t.name} className="flex flex-col gap-1.5">
          <span className="flex justify-between gap-4 text-[13px] text-ink">
            <span className="min-w-0 break-words">{t.name}</span>
            <span className="shrink-0 tabular-nums text-ink-2">
              {t.correct} / {t.total}
            </span>
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-ivory-2" aria-hidden>
            <span className="block h-full rounded-full bg-gate-gold" style={{ width: `${share(t) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A student's published result, on their own page. */
export function ResultCard({ result, locale }: { result: ApplicationResult; locale: Locale }) {
  const t = T[locale];
  return (
    <section className="mb-4 rounded-[1.75rem] border border-line bg-white p-6 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-medium text-ink">{t.result}</h2>
          <p className="mt-1 text-[13px] text-ink-2">{subjectLabel(result.subject, locale)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {result.award && <AwardPill award={result.award} locale={locale} />}
          <p className="text-3xl font-semibold tabular-nums text-ink">
            {result.score} <span className="text-lg font-medium text-ink-3">/ {result.maxScore}</span>
          </p>
        </div>
      </div>
      {result.topics.length > 0 && (
        <div className="mt-6 border-t border-line pt-6">
          <h3 className="text-[14px] font-semibold text-ink">{t.topics}</h3>
          <p className="mb-4 text-[13px] text-ink-3">{t.topicsLead}</p>
          <TopicBars topics={result.topics} />
        </div>
      )}
      {result.certificateCode && (
        <a
          href={`${SITE_URL}/verify/${encodeURIComponent(result.certificateCode)}`}
          target="_blank"
          rel="noreferrer"
          className="mt-6 inline-flex h-11 items-center gap-2 rounded-full border border-line px-5 text-[13px] font-semibold text-ink hover:bg-ivory"
        >
          {t.certificate} <ExternalLink className="h-4 w-4" />
        </a>
      )}
    </section>
  );
}

export function ResultsList({ students, locale }: { students: ResultStudent[]; locale: Locale }) {
  const t = T[locale];
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-white">
      {students.map((s) => (
        <li key={s.id}>
          <Link href={`/students/${s.id}`} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4 hover:bg-ivory/60">
            <span className="flex min-w-0 basis-full flex-col sm:flex-1 sm:basis-0">
              <span className="text-[14px] font-semibold text-ink">
                {s.firstName} {s.lastName}
              </span>
              <span className="text-[12px] text-ink-3">
                {subjectLabel(s.result?.subject ?? s.subject, locale)} · {t.grade(s.grade)}
              </span>
            </span>
            {s.result ? (
              <>
                {s.result.award && <AwardPill award={s.result.award} locale={locale} />}
                <span className="ml-auto text-[15px] font-semibold tabular-nums text-ink sm:ml-0">
                  {s.result.score} / {s.result.maxScore}
                </span>
              </>
            ) : (
              <span className="mr-auto text-[13px] text-ink-3 sm:mr-0">{t.none}</span>
            )}
            <ChevronRight className="h-4 w-4 text-ink-3" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Topic totals of the whole group, one block per subject with two or more results. */
export function GroupTopics({ students, locale }: { students: ResultStudent[]; locale: Locale }) {
  const results = students.flatMap((s) => (s.result ? [s.result] : []));
  const blocks = [...new Set(results.map((r) => r.subject))].flatMap((subject) => {
    const own = results.filter((r) => r.subject === subject && r.topics.length);
    if (own.length < 2) return [];
    const sum = new Map<string, Topic>();
    for (const t of own.flatMap((r) => r.topics)) {
      const at = sum.get(t.name) ?? { name: t.name, correct: 0, total: 0 };
      sum.set(t.name, { name: t.name, correct: at.correct + t.correct, total: at.total + t.total });
    }
    return [{ subject, n: own.length, topics: [...sum.values()] }];
  });
  if (!blocks.length) return null;
  return (
    <div className="mt-4 grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
      {blocks.map((b) => (
        <section key={b.subject} className="rounded-[1.5rem] border border-line bg-white p-6">
          <h3 className="mb-4 text-[14px] font-semibold text-ink">{T[locale].groupTopics(subjectLabel(b.subject, locale), b.n)}</h3>
          <TopicBars topics={b.topics} />
        </section>
      ))}
    </div>
  );
}
