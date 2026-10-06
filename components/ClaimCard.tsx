"use client";

import { useState } from "react";
import type { ClaimResult } from "@/lib/types";
import { domainOf } from "@/lib/format";
import { ChevronIcon, ExternalIcon } from "./Icons";
import { VerdictBadge } from "./VerdictBadge";

export function ClaimCard({ index, result }: { index: number; result: ClaimResult }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-xl border border-line bg-surface transition-colors hover:border-subtle/50">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-start gap-3 p-4 text-left"
      >
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-accent-soft text-xs font-semibold text-accent">
          {index}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-relaxed font-medium">{result.claim.text}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <VerdictBadge verdict={result.verdict} />
            <span className="flex items-center gap-2 text-xs text-subtle">
              <span className="h-1.5 w-16 overflow-hidden rounded-full bg-line" aria-hidden="true">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${result.confidence}%` }} />
              </span>
              {result.confidence}% confidence
            </span>
            <span className="text-xs text-subtle">
              {result.sources.length} source{result.sources.length !== 1 ? "s" : ""}
            </span>
          </div>
        </div>
        <ChevronIcon className={`mt-1 h-4 w-4 shrink-0 text-subtle transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="animate-fade-up space-y-4 border-t border-line px-4 py-4 pl-[3.25rem]">
          <div>
            <h4 className="mb-1 text-xs font-semibold tracking-wide text-subtle uppercase">Reasoning</h4>
            <p className="text-sm leading-relaxed">{result.reasoning}</p>
          </div>

          {result.sources.length > 0 && (
            <div>
              <h4 className="mb-1.5 text-xs font-semibold tracking-wide text-subtle uppercase">Sources</h4>
              <ul className="space-y-2">
                {result.sources.map((s) => (
                  <li key={s.url}>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start gap-2 text-sm"
                    >
                      <ExternalIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>
                        <span className="font-medium group-hover:text-accent group-hover:underline">{s.title}</span>
                        <span className="block text-xs text-subtle">
                          {domainOf(s.url)}
                          {s.publishedDate && ` · ${s.publishedDate}`}
                        </span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.searchQueries.length > 0 && (
            <div>
              <h4 className="mb-1.5 text-xs font-semibold tracking-wide text-subtle uppercase">
                Searches tried ({result.searchQueries.length})
              </h4>
              <ol className="flex flex-wrap gap-1.5">
                {result.searchQueries.map((q, i) => (
                  <li key={i} className="rounded-md border border-line bg-canvas px-2 py-1 text-xs text-subtle">
                    {q}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
