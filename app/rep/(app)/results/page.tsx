import { Download } from "lucide-react";
import { PageTitle } from "@/components/rep/rep-shell";
import { GroupTopics, ResultsList } from "@/components/rep/results";
import { getEdition } from "@/lib/editions";
import { localizeEdition } from "@/lib/editions-ru";
import { getLocale } from "@/lib/i18n/server";
import { requireRep } from "@/lib/reps/auth";
import { publishedResults } from "@/lib/results/queries";

const T = {
  en: {
    eyebrow: "Your students",
    title: "Results",
    export: "Export CSV",
    summary: (n: number, all: number, medals: number) => `${n} of ${all} students have a result. Medals: ${medals}.`,
    none: "No results yet",
    noneLead: "Scores, medals and topics appear here as soon as G.A.T.E. publishes them.",
  },
  ru: {
    eyebrow: "Ваши ученики",
    title: "Результаты",
    export: "Скачать CSV",
    summary: (n: number, all: number, medals: number) => `Результаты есть у ${n} из ${all}. Медалей: ${medals}.`,
    none: "Результатов пока нет",
    noneLead: "Баллы, медали и разбор по темам появятся здесь, как только G.A.T.E. их опубликует.",
  },
};

export default async function RepResultsPage() {
  const rep = await requireRep();
  const locale = await getLocale();
  const t = T[locale];
  const programs = await publishedResults(rep.id);

  return (
    <>
      <PageTitle
        eyebrow={t.eyebrow}
        title={t.title}
        action={
          programs.length > 0 && (
            <a href="/results/export" download className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-white px-5 text-[13px] font-semibold text-ink hover:bg-ivory-2">
              <Download className="h-4 w-4" /> {t.export}
            </a>
          )
        }
      />
      {programs.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-[1.5rem] border border-line bg-white px-5 py-14 text-center">
          <p className="font-serif text-2xl text-ink">{t.none}</p>
          <p className="max-w-md text-[13px] text-ink-3">{t.noneLead}</p>
        </div>
      )}
      <div className="flex flex-col gap-10">
        {programs.map(({ slug, students }) => {
          const edition = getEdition(slug);
          const results = students.flatMap((s) => (s.result ? [s.result] : []));
          const medals = results.filter((r) => r.award === "gold" || r.award === "silver" || r.award === "bronze").length;
          return (
            <section key={slug}>
              <h2 className="font-serif text-2xl font-medium text-ink">{edition ? localizeEdition(edition, locale).name : slug}</h2>
              <p className="mb-4 mt-1 text-[14px] text-ink-2">{t.summary(results.length, students.length, medals)}</p>
              <ResultsList students={students} locale={locale} />
              <GroupTopics students={students} locale={locale} />
            </section>
          );
        })}
      </div>
    </>
  );
}
