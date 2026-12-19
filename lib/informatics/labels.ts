// Display helpers for the Informatics pages.

export const INFORMATICS_CATEGORIES = [4, 5, 6] as const;

export const CATEGORY_GRADES: Record<number, string> = {
  4: "Grades 7–8",
  5: "Grades 9–10",
  6: "Grades 11–12",
};

export function formatSeconds(ms: number): string {
  const s = ms / 1000;
  return `${Number.isInteger(s) ? s : s.toFixed(1)} s`;
}

export function formatMemory(kb: number | null): string {
  if (kb === null) return "—";
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

/**
 * Verdict colours (on-brand, never full red blocks): accepted green, partial
 * gold, wrong answer brick, limits clay, runtime plum, compile error slate.
 */
export const VERDICT_HEX: Record<string, string> = {
  OK: "#1F7A4D",
  PARTIAL: "#A87A1F",
  WA: "#B3362B",
  TLE: "#A8541E",
  MLE: "#A8541E",
  OLE: "#8E3B5F",
  RE: "#8E3B5F",
  CE: "#5A6578",
};

/** Tailwind text colour for a verdict. */
export function verdictTone(verdict: string | null): string {
  switch (verdict) {
    case "OK":
      return "text-[#1F7A4D]";
    case "PARTIAL":
      return "text-[#A87A1F]";
    case "WA":
      return "text-[#B3362B]";
    case "TLE":
    case "MLE":
      return "text-[#A8541E]";
    case "RE":
    case "OLE":
      return "text-[#8E3B5F]";
    case "CE":
      return "text-[#5A6578]";
    default:
      return "text-foreground/40";
  }
}

/** Background colour class for a verdict dot. */
export function verdictDot(verdict: string | null): string {
  switch (verdict) {
    case "OK":
      return "bg-[#1F7A4D]";
    case "PARTIAL":
      return "bg-[#A87A1F]";
    case "WA":
      return "bg-[#B3362B]";
    case "TLE":
    case "MLE":
      return "bg-[#A8541E]";
    case "RE":
    case "OLE":
      return "bg-[#8E3B5F]";
    case "CE":
      return "bg-[#5A6578]";
    default:
      return "bg-foreground/15";
  }
}
