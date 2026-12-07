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

export const SAMPLE_FILES_2027: SampleFile[] = SAMPLE_SETS_2027.flatMap((s) => [s.questions, s.solutions]);

const BY_ID = new Map(SAMPLE_FILES_2027.map((f) => [f.id, f]));

export function findSampleFile(id: string): SampleFile | undefined {
  return BY_ID.get(id);
}

export function sampleDownloadHref(id: string): string {
  return `/api/samples/${id}`;
}
