import type { Award } from "@/lib/db/schema";

// The results file an admin uploads: one row per participant, fixed columns
// first, then one column per topic ("5 of 8"). Plain "5/8" also works, but
// Excel turns it into a date, so the template uses "of".

export const FIXED_COLUMNS = ["reference", "name", "subject", "grade", "score", "max_score", "award", "certificate_code"] as const;
const REQUIRED = ["reference", "score", "max_score"] as const;

const AWARDS: Record<string, Award> = {
  gold: "gold",
  silver: "silver",
  bronze: "bronze",
  "honorable mention": "honorable_mention",
  participation: "participation",
};

export type Topic = { name: string; correct: number; total: number };
export type ResultRow = {
  reference: string;
  score: number;
  maxScore: number;
  award: Award | null;
  certificateCode: string | null;
  topics: Topic[];
};

/** Splits CSV text into cells. Takes commas or semicolons, as Excel saves both. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const first = src.slice(0, src.search(/\r?\n|$/));
  const sep = first.split(";").length > first.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') cell += src[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  rows.push([...row, cell]);
  return rows.map((r) => r.map((v) => v.trim())).filter((r) => r.some(Boolean));
}

/** Reads the file. Rows without a score are skipped: those participants have no result yet. */
export function readResults(text: string): { rows: ResultRow[]; errors: string[] } {
  if (text.includes("\uFFFD")) return { rows: [], errors: ['Some letters are broken. In Excel, save as "CSV UTF-8".'] };
  const [head = [], ...body] = parseCsv(text);
  const errors: string[] = [];
  const columns = head.map((h) => h.toLowerCase().replace(/\s+/g, "_"));
  for (const c of REQUIRED) if (!columns.includes(c)) errors.push(`Column "${c}" is missing.`);
  head.forEach((h, i) => {
    if (h && columns.indexOf(columns[i]) !== i) errors.push(`Column "${h}" appears twice.`);
  });
  if (errors.length) return { rows: [], errors };

  const fixed = new Set<string>(FIXED_COLUMNS);
  const rows: ResultRow[] = [];
  const seen = new Set<string>();
  body.forEach((cells, i) => {
    const get = (c: string) => cells[columns.indexOf(c)] ?? "";
    const reference = get("reference").toUpperCase();
    const where = `Row ${i + 2}${reference ? ` (${reference})` : ""}`;
    if (!get("score")) {
      if (cells.some((v, j) => v && (!fixed.has(columns[j]) || ["award", "certificate_code"].includes(columns[j])))) {
        errors.push(`${where}: the score is empty.`);
      }
      return;
    }
    if (!reference) return void errors.push(`${where}: the application number is empty.`);
    if (seen.has(reference)) return void errors.push(`${where}: this participant appears twice.`);
    seen.add(reference);

    const score = Number(get("score"));
    const maxScore = Number(get("max_score") || NaN);
    if (!Number.isInteger(score) || !Number.isInteger(maxScore) || score < 0 || maxScore < 1 || score > maxScore) {
      errors.push(`${where}: score and max_score must be whole numbers, and the score can't be above the maximum.`);
    }
    const awardText = get("award").toLowerCase().replace(/_/g, " ").replace(/ medal$/, "");
    if (awardText && !AWARDS[awardText]) errors.push(`${where}: unknown award "${get("award")}".`);

    const topics: Topic[] = [];
    cells.forEach((v, j) => {
      if (!v || fixed.has(columns[j])) return;
      if (!head[j]) return void errors.push(`${where}: column ${j + 1} has a value but no heading.`);
      const m = /^(\d+)\s*(?:\/|of)\s*(\d+)$/i.exec(v);
      const [correct, total] = m ? [Number(m[1]), Number(m[2])] : [1, 0];
      if (correct > total || total < 1) return void errors.push(`${where}, ${head[j]}: write "5 of 8", not "${v}".`);
      topics.push({ name: head[j], correct, total });
    });
    rows.push({ reference, score, maxScore, award: AWARDS[awardText] ?? null, certificateCode: get("certificate_code") || null, topics });
  });
  if (!errors.length && !rows.length) errors.push("The file has no scores.");
  return { rows: errors.length ? [] : rows, errors };
}

export const csvCell = (v: unknown) => {
  const s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? "");
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function csvResponse(rows: unknown[][], filename: string): Response {
  // BOM so Excel opens UTF-8 correctly.
  return new Response(`\uFEFF${rows.map((r) => r.map(csvCell).join(",")).join("\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
