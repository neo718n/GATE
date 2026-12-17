"use client";

import { useRef, useState, useTransition } from "react";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { adminImportResults, adminSetResultsPublished } from "@/lib/actions/program-results";

const MAX_BYTES = 900_000;
const outline =
  "inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl border border-border px-5 text-sm font-semibold text-foreground hover:bg-muted/40 disabled:opacity-60";

export function ResultsToolbar({
  slug,
  name,
  published,
  entered,
  total,
}: {
  slug: string;
  name: string;
  published: boolean;
  entered: number;
  total: number;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, start] = useTransition();

  const upload = (f: File) => {
    if (f.size > MAX_BYTES) return setErrors(["This file is too large. Save the sheet as CSV and try again."]);
    start(async () => {
      const res = await adminImportResults(slug, await f.text());
      setErrors(res.ok ? [] : res.errors);
      if (res.ok) toast.success(`${res.saved} result${res.saved === 1 ? "" : "s"} saved`);
    });
  };

  const publish = () => {
    const question = published
      ? `Hide the results of ${name} from all representatives?`
      : `Publish the results of ${name}? ${entered} of ${total} participants have one. Every representative will see their own students at once.`;
    if (!window.confirm(question)) return;
    start(async () => {
      const res = await adminSetResultsPublished(slug, !published);
      if (res.ok) toast.success(published ? "Results are hidden" : "Results are published");
      else toast.error("Couldn't save. Please try again.");
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        <a href={`/admin/program-results/template?program=${slug}`} className={outline}>
          <Download className="h-4 w-4" /> Download sheet
        </a>
        <button type="button" disabled={pending} onClick={() => file.current?.click()} className={outline}>
          <Upload className="h-4 w-4" /> Upload results
        </button>
        <input
          ref={file}
          type="file"
          accept=".csv,text/csv"
          aria-label="Results file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) upload(f);
          }}
        />
        <button
          type="button"
          disabled={pending || (!published && entered === 0)}
          onClick={publish}
          className={published ? outline : "h-11 whitespace-nowrap rounded-xl bg-gate-gold px-5 text-sm font-semibold text-gate-800 hover:opacity-90 disabled:opacity-60"}
        >
          {published ? "Hide results" : "Publish results"}
        </button>
      </div>
      {errors.length > 0 && (
        <div role="alert" className="rounded-2xl border border-destructive/40 px-5 py-4 text-sm text-foreground">
          <p className="font-semibold">Nothing was saved. Fix these and upload again:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {errors.slice(0, 12).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
          {errors.length > 12 && <p className="mt-2 text-foreground/60">And {errors.length - 12} more.</p>}
        </div>
      )}
    </div>
  );
}
