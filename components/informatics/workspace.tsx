"use client";

// The editor side of a problem page: toolbar, CodeMirror editor, status bar
// and a results drawer that fills in live after Submit.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { JetBrains_Mono } from "next/font/google";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, Loader2, Maximize2, Minimize2, Moon, RotateCcw, Sun, X } from "lucide-react";
import type { JudgeProfile } from "@/lib/informatics/owner";
import type { SubmissionView } from "@/lib/informatics/view";
import { LANGUAGES, type Language } from "@/lib/judge/types";
import { cn } from "@/lib/utils";
import type { CursorInfo } from "./editor/code-editor";
import { EDITOR_BG, type EditorTheme } from "./editor/themes";
import { useSubmissionPolling, ResultBody } from "./submission-result";

const codeFont = JetBrains_Mono({ subsets: ["latin", "cyrillic"], variable: "--font-code", display: "swap" });

const CodeEditor = dynamic(() => import("./editor/code-editor"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#FFFDF8]" aria-hidden />,
});

// Templates already read the input, so beginners see how stdin works.
const TEMPLATES: Record<Language, string> = {
  cpp: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    long long n;
    cin >> n;

    // your solution here

    cout << n << "\\n";
    return 0;
}
`,
  python: `import sys


def main():
    data = sys.stdin.buffer.read().split()
    n = int(data[0])

    # your solution here

    print(n)


main()
`,
};

const SHORT_LABEL: Record<Language, string> = { cpp: "C++ 20", python: "Python 3" };
const FILE_NAME: Record<Language, string> = { cpp: "main.cpp", python: "main.py" };

const LANG_KEY = "gate-informatics-language";
const THEME_KEY = "gate-informatics-editor-theme";
const FONT_KEY = "gate-informatics-editor-font";
const draftKey = (problemId: number, lang: Language) => `gate-informatics-draft:${problemId}:${lang}`;

const subscribeNoop = () => () => {};
function useIsMac() {
  return useSyncExternalStore(
    subscribeNoop,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );
}

export function Workspace({
  problemId,
  maxBytes,
  timeLimitMs,
  pythonMultiplier,
  base,
  profile,
}: {
  problemId: number;
  maxBytes: number;
  timeLimitMs: number;
  pythonMultiplier: number;
  base: string;
  profile: JudgeProfile;
}) {
  const router = useRouter();
  const isMac = useIsMac();
  const [language, setLanguage] = useState<Language>("cpp");
  const [code, setCode] = useState(TEMPLATES.cpp);
  const [theme, setTheme] = useState<EditorTheme>("ivory");
  const [fontSize, setFontSize] = useState(14);
  const [fullscreen, setFullscreen] = useState(false);
  const [cursor, setCursor] = useState<CursorInfo>({ line: 1, col: 1 });
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SubmissionView | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const restored = useRef(false);

  // Restore language, theme, font size and this problem's draft (browser only).
  useEffect(() => {
    const lang = (localStorage.getItem(LANG_KEY) as Language | null) ?? "cpp";
    const l = LANGUAGES.includes(lang) ? lang : "cpp";
    /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration from localStorage */
    setLanguage(l);
    setCode(localStorage.getItem(draftKey(problemId, l)) ?? TEMPLATES[l]);
    setTheme(localStorage.getItem(THEME_KEY) === "midnight" ? "midnight" : "ivory");
    const fs = Number(localStorage.getItem(FONT_KEY));
    if (fs >= 12 && fs <= 20) setFontSize(fs);
    /* eslint-enable react-hooks/set-state-in-effect */
    restored.current = true;
  }, [problemId]);

  // Autosave the draft.
  useEffect(() => {
    if (!restored.current) return;
    const t = setTimeout(() => {
      localStorage.setItem(draftKey(problemId, language), code);
      setSavedAt(Date.now());
    }, 500);
    return () => clearTimeout(t);
  }, [code, language, problemId]);

  // Esc leaves fullscreen.
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFullscreen(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [fullscreen]);

  const bytes = new TextEncoder().encode(code).length;
  const tooBig = bytes > maxBytes;
  const effectiveTl = language === "python" ? timeLimitMs * pythonMultiplier : timeLimitMs;

  function switchLanguage(next: Language) {
    if (next === language) return;
    localStorage.setItem(draftKey(problemId, language), code);
    localStorage.setItem(LANG_KEY, next);
    setLanguage(next);
    setCode(localStorage.getItem(draftKey(problemId, next)) ?? TEMPLATES[next]);
  }

  function changeFont(delta: number) {
    setFontSize((s) => {
      const n = Math.min(20, Math.max(12, s + delta));
      localStorage.setItem(FONT_KEY, String(n));
      return n;
    });
  }

  function toggleTheme() {
    setTheme((t) => {
      const n = t === "ivory" ? "midnight" : "ivory";
      localStorage.setItem(THEME_KEY, n);
      return n;
    });
  }

  function reset() {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3000);
      return;
    }
    setConfirmReset(false);
    setCode(TEMPLATES[language]);
  }

  const save = useCallback(() => {
    localStorage.setItem(draftKey(problemId, language), code);
    setSavedAt(Date.now());
  }, [code, language, problemId]);

  const submit = useCallback(async () => {
    if (sending || tooBig || code.trim() === "") return;
    setError("");
    setSending(true);
    try {
      const res = await fetch("/api/informatics/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ problemId, language, code, profile }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: number; error?: string };
      if (!res.ok || !data.id) {
        setError(data.error ?? "Submission failed. Please try again.");
        return;
      }
      const viewRes = await fetch(`/api/informatics/submissions/${data.id}?profile=${profile}`, { cache: "no-store" });
      if (viewRes.ok) {
        setResult((await viewRes.json()) as SubmissionView);
        setDrawerOpen(true);
      } else {
        router.push(`${base}/submissions/${data.id}`);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSending(false);
    }
  }, [sending, tooBig, code, problemId, language, profile, base, router]);

  const dark = theme === "midnight";

  return (
    <section
      aria-label="Code editor"
      className={cn(
        codeFont.variable,
        "flex flex-col overflow-hidden border border-border bg-card",
        fullscreen ? "fixed inset-0 z-50 border-0" : "h-full min-h-[560px]",
      )}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <LanguageSwitch value={language} onChange={switchLanguage} />
          <span className="hidden font-mono text-[11px] text-foreground/40 md:inline" style={{ fontFamily: "var(--font-code)" }}>
            {FILE_NAME[language]}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <ToolButton label="Smaller font" onClick={() => changeFont(-1)}>
            <span className="text-[11px] font-semibold">A−</span>
          </ToolButton>
          <ToolButton label="Larger font" onClick={() => changeFont(1)}>
            <span className="text-[13px] font-semibold">A+</span>
          </ToolButton>
          <ToolButton label={dark ? "Light editor" : "Dark editor"} onClick={toggleTheme}>
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </ToolButton>
          <ToolButton label={confirmReset ? "Click again to reset to the template" : "Reset to template"} onClick={reset} active={confirmReset}>
            <RotateCcw className="h-4 w-4" />
            {confirmReset && <span className="text-[11px] font-semibold">Reset?</span>}
          </ToolButton>
          <ToolButton label={fullscreen ? "Exit full screen (Esc)" : "Full screen"} onClick={() => setFullscreen((f) => !f)}>
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </ToolButton>
          <SubmitButton sending={sending} disabled={tooBig || code.trim() === ""} onClick={submit} isMac={isMac} />
        </div>
      </div>

      {/* Editor */}
      <div className="relative min-h-0 flex-1" style={{ backgroundColor: EDITOR_BG[theme] }}>
        <div className="absolute inset-0">
          <CodeEditor
            value={code}
            onChange={setCode}
            language={language}
            theme={theme}
            fontSize={fontSize}
            onSubmit={submit}
            onSave={save}
            onCursor={setCursor}
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 border-t border-[#B3362B]/25 bg-[#B3362B]/[0.05] px-4 py-2.5" role="alert">
          <p className="text-xs text-[#B3362B]">{error}</p>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss" className="text-[#B3362B]/70 hover:text-[#B3362B]">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Results drawer */}
      <AnimatePresence initial={false}>
        {result && drawerOpen && (
          <motion.div
            key="drawer"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 32 }}
            className="overflow-hidden border-t border-border bg-background/60"
          >
            <ResultDrawer result={result} profile={profile} base={base} onClose={() => setDrawerOpen(false)} onDone={() => router.refresh()} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Status bar */}
      <div className="flex h-7 shrink-0 items-center justify-between gap-3 border-t border-border bg-muted/40 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-foreground/45">
        <span className="flex items-center gap-3">
          <span>{SHORT_LABEL[language]}</span>
          <span className="hidden sm:inline">
            Ln {cursor.line}, Col {cursor.col}
          </span>
          <span className={cn("tabular-nums", tooBig && "text-[#B3362B]")}>
            {(bytes / 1024).toFixed(1)} / {maxBytes / 1024} KB
          </span>
        </span>
        <span className="flex items-center gap-3">
          <span className="hidden md:inline">
            Time limit {effectiveTl / 1000} s{language === "python" && pythonMultiplier !== 1 ? ` (×${pythonMultiplier})` : ""}
          </span>
          {result && !drawerOpen ? (
            <button type="button" onClick={() => setDrawerOpen(true)} className="text-gate-gold hover:underline">
              Last result ▴
            </button>
          ) : (
            savedAt && <span className="normal-case tracking-normal font-light">Draft saved</span>
          )}
        </span>
      </div>
    </section>
  );
}

function ResultDrawer({
  result,
  profile,
  base,
  onClose,
  onDone,
}: {
  result: SubmissionView;
  profile: JudgeProfile;
  base: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const view = useSubmissionPolling(result, profile);
  const pending = view.status === "queued" || view.status === "running";
  const notified = useRef(false);
  useEffect(() => {
    if (!pending && !notified.current) {
      notified.current = true;
      onDone();
    }
  }, [pending, onDone]);

  return (
    <div className="max-h-[55vh] overflow-y-auto px-4 py-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">Result · #{view.id}</p>
        <div className="flex items-center gap-3">
          <Link href={`${base}/submissions/${view.id}`} className="inline-flex items-center gap-1 text-[11px] font-semibold text-foreground/55 hover:text-gate-gold">
            Full details <ArrowUpRight className="h-3 w-3" />
          </Link>
          <button type="button" onClick={onClose} aria-label="Close result" className="rounded p-1 text-foreground/40 hover:bg-muted hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <ResultBody view={view} compact />
    </div>
  );
}

/** Segmented C++ / Python switch with a sliding pill (after Watermelon UI "Continuous Tabs"). */
function LanguageSwitch({ value, onChange }: { value: Language; onChange: (l: Language) => void }) {
  return (
    <div role="radiogroup" aria-label="Language" className="relative flex rounded-full border border-border bg-muted/50 p-0.5">
      {LANGUAGES.map((l) => {
        const active = l === value;
        return (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(l)}
            className={cn("relative isolate h-7 rounded-full px-3 text-[12px] font-semibold transition-colors", active ? "text-white" : "text-foreground/55 hover:text-foreground")}
          >
            {active && (
              <motion.span layoutId="inf-lang-pill" className="absolute inset-0 -z-10 rounded-full bg-[#0B1F3A]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
            )}
            {SHORT_LABEL[l]}
          </button>
        );
      })}
    </div>
  );
}

function ToolButton({
  label,
  onClick,
  active,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        "inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md px-2 text-foreground/55 transition-colors hover:bg-muted hover:text-foreground",
        active && "bg-[#B3362B]/10 text-[#B3362B] hover:bg-[#B3362B]/15 hover:text-[#B3362B]",
      )}
    >
      {children}
    </button>
  );
}

function SubmitButton({ sending, disabled, onClick, isMac }: { sending: boolean; disabled: boolean; onClick: () => void; isMac: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={sending || disabled}
      className="ml-1 inline-flex h-8 items-center gap-2 rounded-md bg-gate-gold pl-3.5 pr-2 text-[12px] font-semibold text-[#0B1F3A] transition-colors hover:bg-gate-gold-2 disabled:opacity-50"
    >
      {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
      {sending ? "Sending" : "Submit"}
      <kbd className="hidden rounded border border-[#0B1F3A]/20 bg-white/40 px-1.5 py-px font-sans text-[10px] font-semibold sm:inline">
        {isMac ? "⌘" : "Ctrl"} ↵
      </kbd>
    </button>
  );
}
