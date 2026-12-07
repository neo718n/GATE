// Preparation materials shown on /prepare. Add an entry when a paper or
// problem set is published; set `href` to make it downloadable.

import type { Locale } from "@/lib/i18n/config";
import { PAST_SETS_2026, SAMPLE_SETS_2027, sampleDownloadHref, type SampleSet } from "@/lib/samples-2027";

export const PREP_SUBJECTS = ["Mathematics", "English", "Physics", "Chemistry", "Informatics"] as const;
export type PrepSubject = (typeof PREP_SUBJECTS)[number];

export const PREP_SUBJECT_RU: Record<PrepSubject, string> = {
  Mathematics: "Математика",
  English: "Английский",
  Physics: "Физика",
  Chemistry: "Химия",
  Informatics: "Информатика",
};

// GATE 2027 categories: 1–2, 3–4, 5–6, 7–8, 9–10, 11–12.
export const GRADE_BANDS = ["1–2", "3–4", "5–6", "7–8", "9–10", "11–12"] as const;
export type GradeBand = (typeof GRADE_BANDS)[number];

export type PrepKind = "past-paper" | "sample";

export const PREP_KIND_LABEL: Record<Locale, Record<PrepKind, string>> = {
  en: { "past-paper": "Past papers", sample: "Sample papers" },
  ru: { "past-paper": "Задания прошлых лет", sample: "Примеры заданий" },
};

type Copy = { title: string; note?: string };

export type PrepResource = {
  id: string;
  kind: PrepKind;
  subject: PrepSubject;
  /** Bands the resource is suitable for. */
  bands: GradeBand[];
  copy: Record<Locale, Copy>;
  /** Unset = announced but not yet published. */
  href?: string;
  /** Several downloads on one card (e.g. questions + solutions). Takes precedence over `href`. */
  files?: Array<{ kind: "questions" | "solutions"; href: string }>;
  /** Set for GATE 2027 sample papers (rendered as grouped rows). */
  sample?: SampleSet;
};

export const PREP_FILE_LABEL: Record<Locale, Record<"questions" | "solutions", string>> = {
  en: { questions: "Questions", solutions: "Solutions" },
  ru: { questions: "Задания", solutions: "Решения" },
};

// Summer 2026 had 5 categories: 1 = Grades 1–2 … 5 = Grades 9–11.
const BANDS_2026: Array<{ grades: string; bands: GradeBand[] }> = [
  { grades: "1–2", bands: ["1–2"] },
  { grades: "3–4", bands: ["3–4"] },
  { grades: "5–6", bands: ["5–6"] },
  { grades: "7–8", bands: ["7–8"] },
  { grades: "9–11", bands: ["9–10", "11–12"] },
];
// English Summer 2026 papers: announced, not yet published.
const PAST_PAPERS_2026_SOON: PrepResource[] = (["English"] as const).flatMap((subject) =>
  BANDS_2026.map(({ grades, bands }, i) => {
    return {
      id: `2026-${subject}-${i + 1}`,
      kind: "past-paper" as const,
      subject,
      bands,
      copy: {
        en: { title: `Summer 2026 · ${subject} · Category ${i + 1}`, note: `Grades ${grades} · paper + answer key` },
        ru: {
          title: `Лето 2026 · ${PREP_SUBJECT_RU[subject]} · Категория ${i + 1}`,
          note: `${grades} классы · задания и ответы`,
        },
      },
    };
  }),
);

// GATE 2027 sample papers (English versions), downloaded through /api/samples/<id>.
const SAMPLES_2027: PrepResource[] = SAMPLE_SETS_2027.map((s) => ({
  id: s.id,
  kind: "sample" as const,
  subject: s.subject,
  bands: [s.band],
  copy: {
    en: {
      title: `${s.subject} · Grades ${s.grades}`,
      note: `Category ${s.category}`,
    },
    ru: {
      title: `${PREP_SUBJECT_RU[s.subject]} · ${s.grades} классы`,
      note: `Категория ${s.category}`,
    },
  },
  files: [
    { kind: "questions" as const, href: sampleDownloadHref(s.questions.id) },
    { kind: "solutions" as const, href: sampleDownloadHref(s.solutions.id) },
  ],
  sample: s,
}));

// Summer 2026 past papers (English versions), same download route and row layout.
const PAST_PAPERS_2026: PrepResource[] = PAST_SETS_2026.map((s) => ({
  id: s.id,
  kind: "past-paper" as const,
  subject: s.subject,
  bands: [s.band],
  copy: {
    en: { title: `${s.subject} · Grades ${s.grades}`, note: `Category ${s.category}` },
    ru: { title: `${PREP_SUBJECT_RU[s.subject]} · ${s.grades} классы`, note: `Категория ${s.category}` },
  },
  sample: s,
}));

export const PREP_RESOURCES: PrepResource[] = [...SAMPLES_2027, ...PAST_PAPERS_2026, ...PAST_PAPERS_2026_SOON];
