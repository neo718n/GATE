import { describe, expect, it } from "vitest";
import { SAMPLE_FILES_2027, SAMPLE_SETS_2027, findSampleFile, sampleDownloadHref } from "@/lib/samples-2027";
import { PREP_RESOURCES } from "@/lib/prepare";

describe("GATE 2027 sample papers catalog", () => {
  it("has 18 sets and 36 files (Math/English Cat 1–6, Physics/Chemistry Cat 4–6)", () => {
    expect(SAMPLE_SETS_2027).toHaveLength(18);
    expect(SAMPLE_FILES_2027).toHaveLength(36);
  });

  it("uses unique ids and keys", () => {
    expect(new Set(SAMPLE_FILES_2027.map((f) => f.id)).size).toBe(36);
    expect(new Set(SAMPLE_FILES_2027.map((f) => f.key)).size).toBe(36);
  });

  it("maps file names to the delivered PDFs", () => {
    const q = findSampleFile("s27-math-c1-q");
    const s = findSampleFile("s27-chemistry-c6-s");
    expect(q?.filename).toBe("GATE2027_Sample_Math_Cat1_Grades_1-2_EN.pdf");
    expect(s?.filename).toBe("GATE2027_Sample_Chemistry_Cat6_Grades_11-12_Solutions_EN.pdf");
    expect(s?.key).toBe("samples/2027/chemistry/GATE2027_Sample_Chemistry_Cat6_Grades_11-12_Solutions_EN.pdf");
    expect(findSampleFile("nope")).toBeUndefined();
  });

  it("lists every set on /prepare with questions + solutions links", () => {
    const samples = PREP_RESOURCES.filter((r) => r.kind === "sample");
    expect(samples).toHaveLength(18);
    for (const r of samples) {
      expect(r.files?.map((f) => f.kind)).toEqual(["questions", "solutions"]);
      for (const f of r.files ?? []) expect(f.href.startsWith("/api/samples/s27-")).toBe(true);
    }
    expect(sampleDownloadHref("x")).toBe("/api/samples/x");
  });
});

describe("grade bands", () => {
  it("keeps 9–10 and 11–12 as separate bands", async () => {
    const { GRADE_BANDS } = await import("@/lib/prepare");
    expect(GRADE_BANDS).toEqual(["1–2", "3–4", "5–6", "7–8", "9–10", "11–12"]);
    expect(findSampleFile("s27-math-c5-q") && SAMPLE_SETS_2027.find((s) => s.id === "s27-math-c5")?.band).toBe("9–10");
    expect(SAMPLE_SETS_2027.find((s) => s.id === "s27-math-c6")?.band).toBe("11–12");
  });
});

describe("Summer 2026 past papers", () => {
  it("publishes Math Cat 1–6 (old 9–12 split into 9–10 and 11–12)", async () => {
    const { PAST_SETS_2026, PAST_FILES_2026 } = await import("@/lib/samples-2027");
    expect(PAST_SETS_2026.filter((s) => s.subject === "Mathematics").map((s) => `${s.category}:${s.band}`)).toEqual([
      "1:1–2", "2:3–4", "3:5–6", "4:7–8", "5:9–10", "6:11–12",
    ]);
    expect(PAST_FILES_2026).toHaveLength(24);
    expect(findSampleFile("p26-math-c6-s")?.filename).toBe("GATE2026_Summer_Math_Cat6_Grades_11-12_Solutions_EN.pdf");
    const past = PREP_RESOURCES.filter((r) => r.kind === "past-paper");
    expect(past).toHaveLength(12);
  });
});
