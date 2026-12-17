import { describe, expect, it } from "vitest";
import { parseCsv, readResults } from "@/lib/results/csv";

const head = "reference,name,subject,grade,score,max_score,award,certificate_code,Algebra,Geometry";
const read = (...rows: string[]) => readResults([head, ...rows].join("\n"));

describe("results file", () => {
  it("reads scores, awards and topics, and skips people without a score", () => {
    const { rows, errors } = read("gate-1,Emma,Mathematics,7,72,100,Gold Medal,,5 of 8,3/4", "GATE-2,Jonas,Mathematics,7,,,,,,");
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { reference: "GATE-1", score: 72, maxScore: 100, award: "gold", certificateCode: null, topics: [{ name: "Algebra", correct: 5, total: 8 }, { name: "Geometry", correct: 3, total: 4 }] },
    ]);
  });

  it("accepts the semicolons, BOM, quotes and line endings Excel writes", () => {
    expect(parseCsv('\uFEFFa;b\r\n"x;1";"say ""hi"""\r\n;\r\n')).toEqual([["a", "b"], ["x;1", 'say "hi"']]);
  });

  it("saves nothing when any row is wrong", () => {
    const { rows, errors } = read("GATE-1,,,,50,100,,,,", "GATE-2,,,,120,100,,,,", "GATE-1,,,,60,100,,,,", "GATE-3,,,,60,100,platinum,,08-May,");
    expect(rows).toEqual([]);
    expect(errors).toHaveLength(4);
  });

  it("doesn't silently drop a row with topics but no score", () => {
    expect(read("GATE-1,,,,,100,,,5 of 8,").errors).toEqual(["Row 2 (GATE-1): the score is empty."]);
  });

  it("reports missing columns, broken letters and empty files", () => {
    expect(readResults("reference,score\nGATE-1,5").errors).toEqual(['Column "max_score" is missing.']);
    expect(readResults(`${head},\uFFFD\uFFFD\nGATE-1`).errors[0]).toContain("UTF-8");
    expect(read().errors).toEqual(["The file has no scores."]);
  });
});
