"use client";

// Sends one page-view beacon after the page has mounted (prefetches never run this).

import { useEffect } from "react";

type Kind = "gate_view" | "list_view" | "problem_view" | "profile_view";

export function TrackView({ kind, slug }: { kind: Kind; slug?: string }) {
  useEffect(() => {
    const body = JSON.stringify({ kind, slug, ref: document.referrer || undefined });
    fetch("/api/informatics/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  }, [kind, slug]);
  return null;
}
