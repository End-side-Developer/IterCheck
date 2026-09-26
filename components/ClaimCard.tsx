"use client";

import { useState } from "react";
import type { ClaimResult } from "@/lib/types";
import { VerdictBadge } from "./VerdictBadge";

export function ClaimCard({ index, result }: { index: number; result: ClaimResult }) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="rounded-lg border p-4"
      style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}
    >
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-start justify-between gap-4 text-left"
      >
        <div className="flex-1">
          <p className="text-sm font-medium">
            {index}. {result.claim.text}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <VerdictBadge verdict={result.verdict} />
          <span className="text-sm tabular-nums" style={{ color: "var(--muted)" }}>
            {result.confidence}%
          </span>
          <svg
            className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
            style={{ color: "var(--muted)" }}
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.06 1.06l-4.24 4.25a.75.75 0 01-1.06 0L5.21 8.29a.75.75 0 01.02-1.08z"
              clipRule="evenodd"
            />
          </svg>
        </div>
      </button>

      {open && (
        <div className="mt-3 space-y-3 border-t pt-3" style={{ borderColor: "var(--card-border)" }}>
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            {result.reasoning}
          </p>

          {result.sources.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                Sources
              </p>
              <ul className="space-y-1.5">
                {result.sources.map((s) => (
                  <li key={s.url} className="text-sm">
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {s.title}
                    </a>
                    {s.publishedDate && (
                      <span className="ml-2 text-xs" style={{ color: "var(--muted)" }}>
                        {s.publishedDate}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.searchQueries.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                Search queries tried ({result.searchQueries.length})
              </p>
              <ul className="space-y-1 text-xs" style={{ color: "var(--muted)" }}>
                {result.searchQueries.map((q, i) => (
                  <li key={i}>&ldquo;{q}&rdquo;</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
