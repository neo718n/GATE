"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { JudgeProfile } from "@/lib/informatics/owner";
import { LANGUAGE_LABELS, LANGUAGES, type Language } from "@/lib/judge/types";
import { cn } from "@/lib/utils";

const TEMPLATES: Record<Language, string> = {
  cpp: "#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    return 0;\n}\n",
  python: "import sys\ninput = sys.stdin.readline\n\n\ndef main():\n    pass\n\n\nmain()\n",
};

const LANG_KEY = "gate-informatics-language";
const draftKey = (problemId: number, lang: Language) => `gate-informatics-draft:${problemId}:${lang}`;

export function SubmitPanel({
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
  /** Base path of the area's pages, e.g. "/informatics". */
  base: string;
  profile: JudgeProfile;
}) {
  const router = useRouter();
  const [language, setLanguage] = useState<Language>("cpp");
  const [code, setCode] = useState(TEMPLATES.cpp);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const restored = useRef(false);

  // Restore the last language and this problem's draft (browser only).
  useEffect(() => {
    const lang = (localStorage.getItem(LANG_KEY) as Language | null) ?? "cpp";
    const l = LANGUAGES.includes(lang) ? lang : "cpp";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    setLanguage(l);
    setCode(localStorage.getItem(draftKey(problemId, l)) ?? TEMPLATES[l]);
    restored.current = true;
  }, [problemId]);

  useEffect(() => {
    if (!restored.current) return;
    const t = setTimeout(() => localStorage.setItem(draftKey(problemId, language), code), 400);
    return () => clearTimeout(t);
  }, [code, language, problemId]);

  const bytes = new TextEncoder().encode(code).length;
  const tooBig = bytes > maxBytes;

  function switchLanguage(next: Language) {
    localStorage.setItem(draftKey(problemId, language), code);
    localStorage.setItem(LANG_KEY, next);
    setLanguage(next);
    setCode(localStorage.getItem(draftKey(problemId, next)) ?? TEMPLATES[next]);
  }

  // Tab inserts four spaces instead of leaving the editor; Esc then Tab still moves focus.
  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Tab" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const el = e.currentTarget;
    const { selectionStart: s, selectionEnd: end } = el;
    const next = code.slice(0, s) + "    " + code.slice(end);
    setCode(next);
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = s + 4;
    });
  }

  async function submit() {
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
        setSending(false);
        return;
      }
      router.push(`${base}/submissions/${data.id}`);
    } catch {
      setError("Network error. Please try again.");
      setSending(false);
    }
  }

  const effectiveTl = language === "python" ? timeLimitMs * pythonMultiplier : timeLimitMs;

  return (
    <section className="flex flex-col gap-3 border border-border bg-card p-5" aria-label="Submit a solution">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-foreground/50">Your solution</p>
        <span className="text-[11px] font-light text-foreground/45">
          Time limit for {language === "python" ? "Python" : "C++"}: {effectiveTl / 1000} s
        </span>
      </div>

      <label className="sr-only" htmlFor="inf-language">
        Language
      </label>
      <Select
        id="inf-language"
        value={language}
        onChange={(e) => switchLanguage(e.target.value as Language)}
        className="h-10 rounded-none text-xs"
      >
        {LANGUAGES.map((l) => (
          <option key={l} value={l}>
            {LANGUAGE_LABELS[l]}
          </option>
        ))}
      </Select>

      <label className="sr-only" htmlFor="inf-code">
        Source code
      </label>
      <textarea
        id="inf-code"
        ref={textarea}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={onKeyDown}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        wrap="off"
        className="min-h-[340px] w-full resize-y border border-border bg-background px-4 py-3 font-mono text-[13px] leading-[1.55] text-foreground focus-visible:outline-none focus-visible:border-gate-gold [tab-size:4]"
      />

      <div className="flex items-center justify-between text-[11px] font-light">
        <span className={cn("tabular-nums", tooBig ? "text-destructive" : "text-foreground/40")}>
          {(bytes / 1024).toFixed(1)} / {maxBytes / 1024} KB
        </span>
        <span className="text-foreground/40">Read from standard input, write to standard output.</span>
      </div>

      {error && (
        <div className="border border-destructive/30 bg-destructive/5 px-4 py-3" role="alert">
          <p className="text-xs font-light text-destructive">{error}</p>
        </div>
      )}

      <Button variant="gold" size="md" onClick={submit} disabled={sending || tooBig || code.trim() === ""}>
        {sending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Sending…
          </>
        ) : (
          "Submit"
        )}
      </Button>
    </section>
  );
}
