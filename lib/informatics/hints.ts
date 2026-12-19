// Plain-language advice per verdict, shown above the raw results. Short,
// hand-written tips help beginners more than raw logs (Becker et al. 2016).

import type { Language } from "@/lib/judge/types";

export interface VerdictHint {
  title: string;
  tips: string[];
}

export function verdictHint(verdict: string | null, language: Language): VerdictHint | null {
  const py = language === "python";
  switch (verdict) {
    case "CE":
      return {
        title: "Your code did not compile",
        tips: [
          "Read the first error in the compiler output below: later errors are often caused by the first one.",
          py
            ? "Check indentation and missing colons after if / for / def."
            : "Check for a missing semicolon, bracket or #include, and that variable names are spelled the same everywhere.",
        ],
      };
    case "WA":
      return {
        title: "Wrong answer on some tests",
        tips: [
          "Try the smallest cases by hand: n = 1, equal values, the minimum and maximum limits.",
          py ? "Use // for integer division, and make sure you read every input value." : "Large sums can overflow int: use long long.",
          "Print exactly the required format; extra text such as “Enter n:” makes the answer wrong.",
        ],
      };
    case "TLE":
      return {
        title: "Too slow on the larger tests",
        tips: [
          "Compare your algorithm with the limits: for n up to 2·10⁵ you need about O(n log n), not O(n²).",
          py
            ? "Read input fast: data = sys.stdin.buffer.read().split(). Python already gets three times the time limit."
            : "Speed up input: ios::sync_with_stdio(false); cin.tie(nullptr);",
        ],
      };
    case "MLE":
      return {
        title: "Too much memory",
        tips: ["Avoid storing every intermediate value; large 2D arrays are the usual cause.", "Check the memory limit above the statement."],
      };
    case "RE":
      return {
        title: "Your program crashed",
        tips: [
          py
            ? "Common causes: an index out of range, dividing by zero, or recursion that is too deep (use a loop)."
            : "Common causes: an array index out of range, dividing by zero, or very deep recursion.",
          "Make sure main returns 0 and you read exactly the input that is given.",
        ],
      };
    case "OLE":
      return { title: "Too much output", tips: ["Remove debug prints and print only the answer."] };
    case "PARTIAL":
      return {
        title: "Good progress: some subtasks pass",
        tips: ["Look at the first subtask that failed below: its limits show what your solution must handle next."],
      };
    default:
      return null;
  }
}
