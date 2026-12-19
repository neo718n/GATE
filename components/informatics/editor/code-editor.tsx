"use client";

// CodeMirror 6 editor for the judge. Loaded with next/dynamic (ssr: false) by
// the workspace; the parent keeps the code and language state.

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { EditorView, keymap } from "@codemirror/view";
import { Prec } from "@codemirror/state";
import { indentUnit } from "@codemirror/language";
import { cpp } from "@codemirror/lang-cpp";
import { python } from "@codemirror/lang-python";
import type { Language } from "@/lib/judge/types";
import { editorTheme, type EditorTheme } from "./themes";

export interface CursorInfo {
  line: number;
  col: number;
}

export function CodeEditor({
  value,
  onChange,
  language,
  theme,
  fontSize,
  onSubmit,
  onSave,
  onCursor,
}: {
  value: string;
  onChange: (v: string) => void;
  language: Language;
  theme: EditorTheme;
  fontSize: number;
  onSubmit: () => void;
  onSave: () => void;
  onCursor: (c: CursorInfo) => void;
}) {
  // Latest callbacks, read only from CodeMirror events (never during render),
  // so the extensions below are built once and not on every keystroke.
  const handlers = useRef({ onSubmit, onSave, onCursor });
  useLayoutEffect(() => {
    handlers.current = { onSubmit, onSave, onCursor };
  });

  // Built once: the listener and keymap reach the callbacks through the ref.
  // eslint-disable-next-line react-hooks/refs -- the ref is read only inside CodeMirror event callbacks, never during render
  const [events] = useState(() => [
    EditorView.updateListener.of((u) => {
      if (!u.selectionSet && !u.docChanged) return;
      const pos = u.state.selection.main.head;
      const line = u.state.doc.lineAt(pos);
      handlers.current.onCursor({ line: line.number, col: pos - line.from + 1 });
    }),
    // Highest precedence: the default keymap binds Mod-Enter to "insert blank line".
    Prec.highest(
      keymap.of([
        { key: "Mod-Enter", run: () => (handlers.current.onSubmit(), true) },
        { key: "Mod-s", run: () => (handlers.current.onSave(), true), preventDefault: true },
      ]),
    ),
  ]);

  const extensions = useMemo(
    () => [
      language === "cpp" ? cpp() : python(),
      indentUnit.of("    "),
      editorTheme(theme),
      EditorView.theme({ "&": { fontSize: `${fontSize}px` } }),
      EditorView.contentAttributes.of({ "aria-label": "Source code", spellcheck: "false", autocapitalize: "off" }),
      ...events,
    ],
    [language, theme, fontSize, events],
  );

  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      extensions={extensions}
      theme="none"
      height="100%"
      className="h-full"
      basicSetup={{
        lineNumbers: true,
        highlightActiveLine: true,
        highlightActiveLineGutter: true,
        bracketMatching: true,
        closeBrackets: true,
        indentOnInput: true,
        foldGutter: false,
        autocompletion: false,
        searchKeymap: true,
        history: true,
        tabSize: 4,
      }}
      indentWithTab
    />
  );
}

export default CodeEditor;
