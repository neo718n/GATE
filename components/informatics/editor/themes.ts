// Editor themes for the Informatics judge: "Ivory Ink" (default, light) and
// "Midnight Navy" (dark). Colours from the GATE navy + gold palette; every
// token colour keeps at least 4.5:1 contrast on its background.

import { EditorView } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import type { Extension } from "@codemirror/state";

export type EditorTheme = "ivory" | "midnight";

interface Palette {
  bg: string;
  gutter: string;
  lineNo: string;
  activeLine: string;
  activeLineNo: string;
  selection: string;
  cursor: string;
  text: string;
  keyword: string;
  type: string;
  fn: string;
  string: string;
  number: string;
  comment: string;
  meta: string;
  bracket: string;
}

const PALETTES: Record<EditorTheme, Palette> = {
  ivory: {
    bg: "#FFFDF8",
    gutter: "#F5F0E4",
    lineNo: "#A39A88",
    activeLine: "#F7F1E3",
    activeLineNo: "#B07F22",
    selection: "#EADFC2",
    cursor: "#0B1F3A",
    text: "#1B2433",
    keyword: "#1D3F8F",
    type: "#0E6B74",
    fn: "#0B1F3A",
    string: "#8C5A0C",
    number: "#A23B2A",
    comment: "#7A7466",
    meta: "#9C6B1E",
    bracket: "#C9993A",
  },
  midnight: {
    bg: "#0D1B2E",
    gutter: "#0A1626",
    lineNo: "#4A5B75",
    activeLine: "#12243D",
    activeLineNo: "#E2B862",
    selection: "#2A3B5A",
    cursor: "#C9993A",
    text: "#E6E1D3",
    keyword: "#E2B862",
    type: "#7FD1C7",
    fn: "#8FB8E8",
    string: "#A8C98A",
    number: "#E39A7B",
    comment: "#6E7F99",
    meta: "#D9A55B",
    bracket: "#C9993A",
  },
};

export const EDITOR_BG: Record<EditorTheme, string> = { ivory: PALETTES.ivory.bg, midnight: PALETTES.midnight.bg };

export function editorTheme(name: EditorTheme): Extension {
  const p = PALETTES[name];
  const dark = name === "midnight";
  return [
    EditorView.theme(
      {
        "&": { backgroundColor: p.bg, color: p.text, height: "100%" },
        ".cm-scroller": { fontFamily: "var(--font-code), ui-monospace, SFMono-Regular, Menlo, monospace", lineHeight: "1.6" },
        ".cm-content": { caretColor: p.cursor, padding: "12px 0" },
        ".cm-cursor, .cm-dropCursor": { borderLeftColor: p.cursor, borderLeftWidth: "2px" },
        ".cm-gutters": { backgroundColor: p.gutter, color: p.lineNo, border: "none", borderRight: `1px solid ${dark ? "#16263D" : "#E9E0CC"}` },
        ".cm-lineNumbers .cm-gutterElement": { padding: "0 12px 0 16px", minWidth: "44px" },
        ".cm-activeLine": { backgroundColor: p.activeLine },
        ".cm-activeLineGutter": { backgroundColor: p.activeLine, color: p.activeLineNo, fontWeight: "600" },
        "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": { backgroundColor: p.selection },
        ".cm-matchingBracket": { outline: `1px solid ${p.bracket}`, backgroundColor: "transparent", borderRadius: "2px" },
        ".cm-nonmatchingBracket": { outline: "1px solid #B3362B" },
        "&.cm-focused": { outline: "none" },
        ".cm-panels": { backgroundColor: p.gutter, color: p.text },
        ".cm-searchMatch": { backgroundColor: dark ? "#3A4A2A" : "#F3E3B5" },
        ".cm-searchMatch.cm-searchMatch-selected": { backgroundColor: dark ? "#5A4A1F" : "#E8CB7E" },
        ".cm-tooltip": { backgroundColor: p.bg, border: `1px solid ${dark ? "#24364F" : "#E9E0CC"}` },
        ".cm-errorLine": { backgroundColor: dark ? "rgba(179,54,43,0.22)" : "rgba(179,54,43,0.10)" },
      },
      { dark },
    ),
    syntaxHighlighting(
      HighlightStyle.define([
        { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.modifier, t.definitionKeyword], color: p.keyword, fontWeight: "500" },
        { tag: [t.typeName, t.className, t.namespace, t.standard(t.typeName)], color: p.type },
        { tag: [t.function(t.variableName), t.function(t.propertyName), t.macroName], color: p.fn, fontWeight: "600" },
        { tag: [t.string, t.special(t.string), t.character], color: p.string },
        { tag: [t.number, t.bool, t.null, t.atom], color: p.number },
        { tag: [t.comment, t.lineComment, t.blockComment], color: p.comment, fontStyle: "italic" },
        { tag: [t.processingInstruction, t.meta, t.annotation], color: p.meta },
        { tag: [t.self, t.special(t.variableName)], color: p.keyword },
      ]),
    ),
  ];
}
