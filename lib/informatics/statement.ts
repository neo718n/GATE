// Converts a package's statement/en.md into what the site stores:
// - title, examples (structured, for copy buttons);
// - statement HTML without the title, the "Time/Memory limit" lines and the
//   Subtasks/Examples sections (the UI renders those from structured data);
// - math pre-rendered with KaTeX, so the page needs only katex.min.css.
//
// The renderer covers the Markdown subset our statements use: headings,
// paragraphs, "-" lists, pipe tables, fenced code, "---", **bold**, *italic*,
// `code` and $...$ / $$...$$ math. Anything else is escaped, never passed
// through as raw HTML.

import katex from "katex";
import type { ProblemExample } from "../judge/types";

export interface StatementSubtaskRow {
  index: number;
  points: number;
  /** "Additional constraints" cell, rendered (KaTeX applied). */
  constraintsHtml: string;
  /** "Required subtasks" cell as text, e.g. "0, 1" or "–". */
  required: string;
}

export interface ParsedStatement {
  title: string;
  examples: ProblemExample[];
  subtaskRows: StatementSubtaskRow[];
  /** Markdown body that was rendered (for storage / re-rendering). */
  bodyMarkdown: string;
  html: string;
}

const HIDDEN_SECTIONS = new Set(["subtasks", "examples"]);

/** Where the UI inserts the subtask table and the examples (kept verbatim in the HTML). */
export const SECTION_MARKER = "<!-- judge:subtasks-and-examples -->";

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderMath(latex: string, displayMode: boolean): string {
  return katex.renderToString(latex.trim(), { throwOnError: false, displayMode });
}

/** Inline Markdown: math first (protected from emphasis rules), then escaping and emphasis. */
export function renderInline(text: string): string {
  const slots: string[] = [];
  const hold = (html: string) => `\u0000${slots.push(html) - 1}\u0000`;
  let s = text
    .replace(/\$\$([^$]+?)\$\$/g, (_, m: string) => hold(renderMath(m, true)))
    .replace(/\$([^$\n]+?)\$/g, (_, m: string) => hold(renderMath(m, false)))
    .replace(/`([^`\n]+)`/g, (_, m: string) => hold(`<code>${escapeHtml(m)}</code>`));
  s = escapeHtml(s)
    .replace(/\*\*([^*]+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?=[^*\w]|$)/g, "$1<em>$2</em>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => slots[Number(i)]);
}

function splitRow(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

/** Block-level Markdown to HTML. */
export function renderMarkdown(md: string): string {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") {
      i++;
      continue;
    }
    if (line.trim() === SECTION_MARKER) {
      out.push(SECTION_MARKER);
      i++;
      continue;
    }
    const fence = line.match(/^```(\w*)\s*$/);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) body.push(lines[i++]);
      i++; // closing fence
      out.push(`<pre><code>${escapeHtml(body.join("\n"))}</code></pre>`);
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const level = Math.min(heading[1].length + 1, 4); // "#" is the page title; shift down
      out.push(`<h${level}>${renderInline(heading[2].trim())}</h${level}>`);
      i++;
      continue;
    }
    if (/^-{3,}\s*$/.test(line)) {
      out.push("<hr />");
      i++;
      continue;
    }
    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const head = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(splitRow(lines[i++]));
      out.push(
        `<table><thead><tr>${head.map((h) => `<th>${renderInline(h)}</th>`).join("")}</tr></thead><tbody>` +
          rows.map((r) => `<tr>${r.map((c) => `<td>${renderInline(c)}</td>`).join("")}</tr>`).join("") +
          "</tbody></table>",
      );
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        let item = lines[i++].replace(/^\s*[-*]\s+/, "");
        // continuation lines (indented, not a new item)
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*[-*]\s+/.test(lines[i])) item += " " + lines[i++].trim();
        items.push(`<li>${renderInline(item)}</li>`);
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,4}\s|```|-{3,}\s*$|\s*\||\s*[-*]\s+)/.test(lines[i])
    ) {
      para.push(lines[i++].trim());
    }
    out.push(`<p>${renderInline(para.join(" "))}</p>`);
  }
  return out.join("\n");
}

interface Section {
  heading: string | null;
  lines: string[];
}

function splitSections(lines: string[]): Section[] {
  const sections: Section[] = [{ heading: null, lines: [] }];
  let inFence = false;
  for (const line of lines) {
    if (/^```/.test(line)) inFence = !inFence;
    const m = !inFence && line.match(/^##\s+(.*)$/);
    if (m) sections.push({ heading: m[1].trim(), lines: [line] });
    else sections[sections.length - 1].lines.push(line);
  }
  return sections;
}

export function parseExamples(sectionLines: string[]): ProblemExample[] {
  const examples: ProblemExample[] = [];
  let current: string[] | null = null;
  let fence: string[] | null = null;
  const flush = () => {
    if (current && current.length >= 2) examples.push({ input: current[0], output: current[1] });
  };
  for (const line of sectionLines) {
    if (fence) {
      if (/^```\s*$/.test(line)) {
        current?.push(fence.join("\n") + "\n");
        fence = null;
      } else fence.push(line);
      continue;
    }
    if (/^###\s+/.test(line)) {
      flush();
      current = [];
    } else if (/^```/.test(line)) {
      fence = [];
    }
  }
  flush();
  return examples;
}

/** Reads the "| Subtask | Points | Additional constraints | Required subtasks |" table. */
export function parseSubtaskTable(sectionLines: string[]): StatementSubtaskRow[] {
  const rows: StatementSubtaskRow[] = [];
  const tableLines = sectionLines.filter((l) => /^\s*\|/.test(l));
  for (const line of tableLines.slice(2)) {
    const [idx, pts, constraints = "", required = ""] = splitRow(line);
    const index = Number.parseInt(idx, 10);
    const points = Number.parseInt(pts, 10);
    if (!Number.isFinite(index) || !Number.isFinite(points)) continue;
    rows.push({ index, points, constraintsHtml: renderInline(constraints), required: required.trim() });
  }
  return rows;
}

export function parseStatement(md: string): ParsedStatement {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const titleIdx = lines.findIndex((l) => /^#\s+/.test(l));
  if (titleIdx < 0) throw new Error("Statement has no '# Title' line");
  const title = lines[titleIdx].replace(/^#\s+/, "").trim();
  const rest = lines
    .slice(titleIdx + 1)
    .filter((l) => !/^(Time limit|Memory limit):/i.test(l.trim()));

  const sections = splitSections(rest);
  const examplesSection = sections.find((s) => s.heading?.toLowerCase() === "examples");
  const examples = examplesSection ? parseExamples(examplesSection.lines) : [];
  const subtasksSection = sections.find((s) => s.heading?.toLowerCase() === "subtasks");
  const subtaskRows = subtasksSection ? parseSubtaskTable(subtasksSection.lines) : [];
  // Prose under the subtask table (e.g. a definition used in a constraint) stays in the body.
  const subtaskNotes = subtasksSection
    ? subtasksSection.lines.slice(1).filter((l) => !/^\s*\|/.test(l)).join("\n").trim()
    : "";
  // The UI renders the subtask table and the examples where the marker is,
  // so the statement keeps its original order.
  const kept: string[] = [];
  let marked = false;
  for (const s of sections) {
    const hidden = s.heading && HIDDEN_SECTIONS.has(s.heading.toLowerCase());
    if (!hidden) {
      kept.push(s.lines.join("\n"));
    } else if (!marked) {
      if (subtaskNotes) kept.push(subtaskNotes);
      kept.push(SECTION_MARKER);
      marked = true;
    }
  }
  if (!marked) kept.push(SECTION_MARKER);
  const bodyMarkdown = kept.join("\n\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  return { title, examples, subtaskRows, bodyMarkdown, html: renderMarkdown(bodyMarkdown) };
}
