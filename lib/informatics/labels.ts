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

/** Tailwind text colour for a verdict (site palette: gold accent, green success, destructive). */
export function verdictTone(verdict: string | null): string {
  switch (verdict) {
    case "OK":
      return "text-green-600";
    case "PARTIAL":
      return "text-gate-gold";
    case "SKIPPED":
    case null:
      return "text-foreground/40";
    default:
      return "text-destructive";
  }
}
