"use client";

import { useMemo, useState } from "react";
import type { CheckResult } from "@/lib/types";
import { dateGroup, domainOf, relativeTime, scoreBand, titleOf, verdictCounts, type ScoreBand } from "@/lib/format";
import { HistoryIcon, SearchIcon, TrashIcon, XIcon } from "./Icons";

const FILTERS: { key: "all" | ScoreBand; label: string }[] = [
  { key: "all", label: "All" },
  { key: "credible", label: "Credible" },
  { key: "mixed", label: "Mixed" },
  { key: "doubtful", label: "Doubtful" },
];

const GROUP_ORDER = ["Today", "Yesterday", "Previous 7 days", "Older"];

interface Props {
  items: CheckResult[];
  loading: boolean;
  activeId?: string;
  onSelect: (item: CheckResult) => void;
  onDelete: (id: string) => void;
  onClose?: () => void;
}

export function HistoryPanel({ items, loading, activeId, onSelect, onDelete, onClose }: Props) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | ScoreBand>("all");
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const visible = items.filter(
      (i) =>
        (filter === "all" || scoreBand(i.overallScore) === filter) &&
        (!needle || i.articleText.toLowerCase().includes(needle) || i.overallLabel.toLowerCase().includes(needle)),
    );
    const map = new Map<string, CheckResult[]>();
    for (const item of visible) {
      const g = dateGroup(item.createdAt);
      map.set(g, [...(map.get(g) ?? []), item]);
    }
    return GROUP_ORDER.filter((g) => map.has(g)).map((g) => ({ name: g, items: map.get(g)! }));
  }, [items, q, filter]);

  const shown = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="flex h-full flex-col rounded-2xl border border-line bg-surface">
      <div className="flex items-center justify-between gap-2 px-4 pt-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <HistoryIcon className="h-4 w-4 text-accent" />
          History
          {items.length > 0 && (
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent tabular-nums">
              {items.length}
            </span>
          )}
        </h2>
        {onClose && (
          <button onClick={onClose} aria-label="Close history" className="rounded-md p-1 text-subtle hover:text-ink">
            <XIcon />
          </button>
        )}
      </div>

      <div className="space-y-3 px-4 pt-3 pb-3">
        <label className="relative block">
          <span className="sr-only">Search history</span>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-subtle" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search past checks"
            className="w-full rounded-lg border border-line bg-canvas py-2 pr-3 pl-9 text-sm outline-none placeholder:text-subtle focus:border-accent"
          />
        </label>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by credibility">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              aria-pressed={filter === f.key}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                filter === f.key
                  ? "border-accent bg-accent text-accent-fg"
                  : "border-line text-subtle hover:border-subtle hover:text-ink"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto border-t border-line px-2 py-2">
        {loading ? (
          <ul className="space-y-2 p-2" aria-label="Loading history">
            {[0, 1, 2].map((i) => (
              <li key={i} className="h-[76px] animate-pulse rounded-lg bg-canvas" />
            ))}
          </ul>
        ) : items.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-subtle">
            No checks yet. Results you run appear here so you can revisit them.
          </p>
        ) : shown === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-subtle">No checks match your search.</p>
        ) : (
          groups.map((g) => (
            <div key={g.name} className="mb-2">
              <h3 className="px-2 pt-2 pb-1 text-xs font-semibold tracking-wide text-subtle uppercase">{g.name}</h3>
              <ul className="space-y-1">
                {g.items.map((item) => {
                  const counts = verdictCounts(item.claims);
                  const active = item.id === activeId;
                  return (
                    <li key={item.id} className="group relative">
                      <button
                        onClick={() => onSelect(item)}
                        aria-current={active ? "true" : undefined}
                        className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                          active ? "border-accent bg-accent-soft" : "border-transparent hover:bg-canvas"
                        }`}
                      >
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums"
                          style={{
                            background: `conic-gradient(var(--accent) ${item.overallScore * 3.6}deg, var(--line) 0)`,
                          }}
                        >
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface">
                            {item.overallScore}
                          </span>
                        </span>
                        <span className="min-w-0 flex-1 pr-6">
                          <span className="line-clamp-2 text-sm leading-snug font-medium">{titleOf(item)}</span>
                          <span className="mt-1 block text-xs text-subtle">
                            {item.overallLabel} · {relativeTime(item.createdAt)}
                            {item.articleUrl && ` · ${domainOf(item.articleUrl)}`}
                          </span>
                          <span className="mt-0.5 block text-xs text-subtle tabular-nums">
                            {item.claims.length} claims · {counts.Supported} supported · {counts.Refuted} refuted
                          </span>
                        </span>
                      </button>

                      {confirmId === item.id ? (
                        <div className="absolute top-2 right-2 flex items-center gap-1 rounded-md border border-line bg-surface p-0.5 text-xs shadow-sm">
                          <button
                            onClick={() => {
                              onDelete(item.id);
                              setConfirmId(null);
                            }}
                            className="rounded px-2 py-1 font-semibold text-ink hover:bg-canvas"
                          >
                            Delete
                          </button>
                          <button onClick={() => setConfirmId(null)} className="rounded px-2 py-1 text-subtle hover:bg-canvas">
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmId(item.id)}
                          aria-label="Delete this check"
                          className="absolute top-2 right-2 rounded-md p-1.5 text-subtle opacity-100 transition-opacity hover:bg-canvas hover:text-ink lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
