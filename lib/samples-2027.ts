// GATE 2027 sample papers (English versions) published on /prepare.
// Files live in R2 under SAMPLE_R2_PREFIX and are served only through
// /api/samples/<fileId>, which logs the download and redirects to a short-lived
// presigned URL. Upload with: npx tsx scripts/upload-sample-papers.ts <folder>

import type { GradeBand, PrepSubject } from "@/lib/prepare";

export const SAMPLE_R2_PREFIX = "samples/2027";

type SampleSubject = Extract<PrepSubject, "Mathematics" | "English" | "Physics" | "Chemistry">;

/** Subject word used in the PDF file names ("Math", not "Mathematics"). */
const FILE_SUBJECT: Record<SampleSubject, string> = {
  Mathematics: "Math",
  English: "English",
  Physics: "Physics",
  Chemistry: "Chemistry",
};

const SLUG: Record<SampleSubject, string> = {
  Mathematics: "math",
  English: "english",
  Physics: "physics",
  Chemistry: "chemistry",
};

/** GATE 2027 categories → grades. */
const CATEGORY_GRADES: Record<number, string> = {
  1: "1-2",
  2: "3-4",
  3: "5-6",
  4: "7-8",
  5: "9-10",
  6: "11-12",
};

const CATEGORY_BAND: Record<number, GradeBand> = {
  1: "1–2",
  2: "3–4",
  3: "5–6",
  4: "7–8",
  5: "9–10",
  6: "11–12",
};

export type SampleFileKind = "questions" | "solutions";

export type SampleFile = {
  /** Stable id used in /api/samples/<id> and in the download log. */
  id: string;
  subject: SampleSubject;
  category: number;
  kind: SampleFileKind;
  /** R2 object key. */
  key: string;
  /** File name offered to the browser. */
  filename: string;
  /** Page count of the PDF (shown on the button). */
  pages: number;
};

// Page counts of the delivered EN PDFs (INDEX.md of the 2026-12-07 delivery).
const PAGES: Record<SampleSubject, Record<number, [number, number]>> = {
  Mathematics: { 1: [5, 12], 2: [5, 10], 3: [4, 10], 4: [3, 7], 5: [3, 8], 6: [3, 7] },
  English: { 1: [3, 6], 2: [3, 6], 3: [3, 6], 4: [3, 6], 5: [3, 6], 6: [3, 6] },
  Physics: { 4: [6, 10], 5: [6, 10], 6: [6, 11] },
  Chemistry: { 4: [5, 10], 5: [5, 11], 6: [5, 11] },
};

export type SampleSet = {
  id: string;
  subject: SampleSubject;
  category: number;
  grades: string; // "1–2"
  band: GradeBand;
  questions: SampleFile;
  solutions: SampleFile;
};

const SUBJECT_CATEGORIES: Array<[SampleSubject, number[]]> = [
  ["Mathematics", [1, 2, 3, 4, 5, 6]],
  ["English", [1, 2, 3, 4, 5, 6]],
  ["Physics", [4, 5, 6]],
  ["Chemistry", [4, 5, 6]],
];

function file(subject: SampleSubject, category: number, kind: SampleFileKind): SampleFile {
  const grades = CATEGORY_GRADES[category];
  const base = `GATE2027_Sample_${FILE_SUBJECT[subject]}_Cat${category}_Grades_${grades}`;
  const filename = kind === "questions" ? `${base}_EN.pdf` : `${base}_Solutions_EN.pdf`;
  return {
    id: `s27-${SLUG[subject]}-c${category}-${kind === "questions" ? "q" : "s"}`,
    subject,
    category,
    kind,
    key: `${SAMPLE_R2_PREFIX}/${SLUG[subject]}/${filename}`,
    filename,
    pages: PAGES[subject][category][kind === "questions" ? 0 : 1],
  };
}

export const SAMPLE_SETS_2027: SampleSet[] = SUBJECT_CATEGORIES.flatMap(([subject, cats]) =>
  cats.map((category) => ({
    id: `s27-${SLUG[subject]}-c${category}`,
    subject,
    category,
    grades: CATEGORY_GRADES[category].replace("-", "–"),
    band: CATEGORY_BAND[category],
    questions: file(subject, category, "questions"),
    solutions: file(subject, category, "solutions"),
  })),
);

// Summer 2026 past papers (English versions). The 2026 Category 5 paper
// (grades 9–12) is published as Category 5 (9–10) and Category 6 (11–12) with
// identical content, to match the 2027 categories.
export const PAST_R2_PREFIX = "past/2026-summer";

function pastFile(subject: SampleSubject, category: number, kind: SampleFileKind): SampleFile {
  const grades = CATEGORY_GRADES[category];
  const base = `GATE2026_Summer_${FILE_SUBJECT[subject]}_Cat${category}_Grades_${grades}`;
  const filename = kind === "questions" ? `${base}_EN.pdf` : `${base}_Solutions_EN.pdf`;
  return {
    id: `p26-${SLUG[subject]}-c${category}-${kind === "questions" ? "q" : "s"}`,
    subject,
    category,
    kind,
    key: `${PAST_R2_PREFIX}/${SLUG[subject]}/${filename}`,
    filename,
    pages: 0,
  };
}

const PAST_SUBJECT_CATEGORIES_2026: Array<[SampleSubject, number[]]> = [
  ["Mathematics", [1, 2, 3, 4, 5, 6]],
  ["English", [1, 2, 3, 4, 5, 6]],
];

export const PAST_SETS_2026: SampleSet[] = PAST_SUBJECT_CATEGORIES_2026.flatMap(([subject, cats]) =>
  cats.map((category) => ({
    id: `p26-${SLUG[subject]}-c${category}`,
    subject,
    category,
    grades: CATEGORY_GRADES[category].replace("-", "–"),
    band: CATEGORY_BAND[category],
    questions: pastFile(subject, category, "questions"),
    solutions: pastFile(subject, category, "solutions"),
  })),
);

export const SAMPLE_FILES_2027: SampleFile[] = SAMPLE_SETS_2027.flatMap((s) => [s.questions, s.solutions]);
export const PAST_FILES_2026: SampleFile[] = PAST_SETS_2026.flatMap((s) => [s.questions, s.solutions]);

const BY_ID = new Map([...SAMPLE_FILES_2027, ...PAST_FILES_2026].map((f) => [f.id, f]));

/** Any downloadable file served by /api/samples/<id> (2027 samples and 2026 past papers). */
export function findSampleFile(id: string): SampleFile | undefined {
  return BY_ID.get(id);
}

export function sampleDownloadHref(id: string): string {
  return `/api/samples/${id}`;
}
