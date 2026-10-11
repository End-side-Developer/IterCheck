"use client";

import { useEffect, useRef, useState } from "react";
import type { CheckResult, Claim, ClaimResult, ProgressEvent } from "@/lib/types";
import { loadHistory, saveToHistory, deleteFromHistory } from "@/lib/storage";
import { extractUrlFromInput } from "@/lib/format";
import { HistoryPanel } from "@/components/HistoryPanel";
import { ResultView } from "@/components/ResultView";
import { ThemeToggle } from "@/components/ThemeToggle";
import { VerdictBadge } from "@/components/VerdictBadge";
import { CheckIcon, HistoryIcon, PlusIcon, SpinnerIcon, XIcon } from "@/components/Icons";

type ClaimStatus = "pending" | "searching" | "done";

export default function Home() {
  const [articleText, setArticleText] = useState("");
  const [running, setRunning] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [claims, setClaims] = useState<Claim[]>([]);
  const [claimStatus, setClaimStatus] = useState<Record<string, ClaimStatus>>({});
  const [currentQuery, setCurrentQuery] = useState<Record<string, string>>({});
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [claimResults, setClaimResults] = useState<Record<string, ClaimResult>>({});
  const [history, setHistory] = useState<CheckResult[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    loadHistory().then((h) => {
      setHistory(h);
      setHistoryLoading(false);
    });
  }, []);

  const abortRef = useRef<AbortController | null>(null);

  async function runCheck() {
    const isLink = Boolean(extractUrlFromInput(articleText));
    if (!isLink && articleText.trim().length < 40) {
      setError("Please paste a longer article (at least 40 characters) or enter an article link.");
      return;
    }
    if (isLink && articleText.trim().length < 10) {
      setError("Please enter a valid article link.");
      return;
    }

    setRunning(true);
    setError(null);
    setResult(null);
    setClaims([]);
    setClaimStatus({});
    setCurrentQuery({});
    setClaimResults({});
    setStatusMessage("Starting...");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ articleText }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(body.error ?? "Request failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";

        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) continue;
          const json = line.slice(5).trim();
          if (!json) continue;
          handleEvent(JSON.parse(json) as ProgressEvent);
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name !== "AbortError") {
        setError(err.message);
      }
    } finally {
      setRunning(false);
    }
  }

  function handleEvent(event: ProgressEvent) {
    switch (event.type) {
      case "status":
        setStatusMessage(event.message);
        break;
      case "claims_decomposed":
        setClaims(event.claims);
        setClaimStatus(Object.fromEntries(event.claims.map((c) => [c.id, "pending" as ClaimStatus])));
        setStatusMessage(`Extracted ${event.claims.length} claims. Verifying...`);
        break;
      case "claim_start":
        setClaimStatus((s) => ({ ...s, [event.claimId]: "searching" }));
        break;
      case "claim_query":
        setCurrentQuery((q) => ({ ...q, [event.claimId]: event.query }));
        break;
      case "claim_result":
        setClaimStatus((s) => ({ ...s, [event.result.claim.id]: "done" }));
        setClaimResults((r) => ({ ...r, [event.result.claim.id]: event.result }));
        break;
      case "done":
        setResult(event.result);
        saveToHistory(event.result).then(() => loadHistory()).then(setHistory);
        setStatusMessage("Done.");
        break;
      case "error":
        setError(event.message);
        break;
    }
  }

  function loadFromHistory(item: CheckResult) {
    setResult(item);
    setArticleText(item.articleUrl || item.articleText);
    setClaims(item.claims.map((c) => c.claim));
    setClaimStatus(Object.fromEntries(item.claims.map((c) => [c.claim.id, "done" as ClaimStatus])));
    setError(null);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function removeHistoryItem(id: string) {
    setHistory((h) => h.filter((r) => r.id !== id));
    void deleteFromHistory(id);
  }

  function cancelCheck() {
    abortRef.current?.abort();
  }

  function newCheck() {
    setResult(null);
    setClaims([]);
    setClaimStatus({});
    setClaimResults({});
    setArticleText("");
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const doneCount = claims.filter((c) => claimStatus[c.id] === "done").length;
  const showProgress = (running || claims.length > 0) && !result;
  const showEmpty = !running && !result && claims.length === 0;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-fg">
              <CheckIcon className="h-4 w-4" strokeWidth={3} />
            </span>
            <span className="text-base font-bold tracking-tight">IterCheck</span>
            <span className="hidden text-sm text-subtle sm:inline">Iterative fact-checking</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {(result || claims.length > 0) && !running && (
              <button
                onClick={newCheck}
                className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium hover:border-subtle"
              >
                <PlusIcon /> New check
              </button>
            )}
            <button
              onClick={() => setDrawerOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium hover:border-subtle lg:hidden"
            >
              <HistoryIcon /> History
              {history.length > 0 && <span className="text-subtle tabular-nums">{history.length}</span>}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl flex-1 gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <main className="flex min-w-0 flex-col gap-8">
          {showEmpty && (
            <div className="animate-fade-up">
              <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
                Know what&rsquo;s true before you share it.
              </h1>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-subtle">
                Paste a news article or enter an article link. IterCheck splits it into individual claims, searches the live web for evidence
                &mdash; refining its queries until it finds enough &mdash; and scores each claim.
              </p>
              <ol className="mt-6 grid gap-3 sm:grid-cols-3">
                {[
                  ["Extract", "Breaks the article into checkable claims."],
                  ["Search", "Iteratively queries the web for evidence."],
                  ["Verdict", "Rates each claim and the article overall."],
                ].map(([t, d], i) => (
                  <li key={t} className="rounded-xl border border-line bg-surface p-4">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-accent-soft text-xs font-bold text-accent">
                      {i + 1}
                    </span>
                    <p className="mt-3 text-sm font-semibold">{t}</p>
                    <p className="mt-1 text-sm text-subtle">{d}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {!result && (
            <section className="rounded-2xl border border-line bg-surface p-4 shadow-sm focus-within:border-accent sm:p-5">
              <label htmlFor="article" className="sr-only">
                Article text
              </label>
              <textarea
                id="article"
                value={articleText}
                onChange={(e) => setArticleText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !running) runCheck();
                }}
                placeholder="Paste the news article text or enter an article link here…"
                rows={running ? 4 : 9}
                disabled={running}
                className="w-full resize-y bg-transparent text-sm leading-relaxed outline-none placeholder:text-subtle disabled:opacity-60"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                <span className="text-xs text-subtle tabular-nums">
                  {extractUrlFromInput(articleText) ? (
                    <span className="inline-flex items-center gap-1 font-medium text-accent">
                      🔗 Article link detected
                    </span>
                  ) : (
                    <>
                      {articleText.trim().length.toLocaleString()} characters
                      {articleText.trim().length < 40 && " · minimum 40 (or paste a link)"}
                    </>
                  )}
                </span>
                <div className="flex items-center gap-2">
                  {articleText && !running && (
                    <button onClick={() => setArticleText("")} className="px-3 py-2 text-sm text-subtle hover:text-ink">
                      Clear
                    </button>
                  )}
                  {running ? (
                    <button
                      onClick={cancelCheck}
                      className="rounded-lg border border-line px-4 py-2 text-sm font-semibold hover:border-subtle"
                    >
                      Cancel
                    </button>
                  ) : (
                    <button
                      onClick={runCheck}
                      className="rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-accent-fg transition-opacity hover:opacity-90"
                    >
                      {extractUrlFromInput(articleText) ? "Check link" : "Check article"}
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {error && (
            <div role="alert" className="flex items-start gap-3 rounded-xl border border-ink bg-surface p-4 text-sm">
              <XIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          {showProgress && (
            <section className="animate-fade-up flex flex-col gap-3" aria-live="polite">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  {running && <SpinnerIcon className="text-accent" />}
                  {statusMessage || "Working…"}
                </h2>
                {claims.length > 0 && (
                  <span className="text-xs text-subtle tabular-nums">
                    {doneCount}/{claims.length} verified
                  </span>
                )}
              </div>
              {claims.length > 0 && (
                <div className="h-1.5 overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-500"
                    style={{ width: `${(doneCount / claims.length) * 100}%` }}
                  />
                </div>
              )}
              <ul className="flex flex-col gap-2">
                {claims.map((claim) => {
                  const status = claimStatus[claim.id] ?? "pending";
                  const done = claimResults[claim.id];
                  return (
                    <li key={claim.id} className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-sm">
                      <StatusIcon status={status} />
                      <div className="min-w-0 flex-1">
                        <p className={status === "pending" ? "text-subtle" : "font-medium"}>{claim.text}</p>
                        {status === "searching" && currentQuery[claim.id] && (
                          <p className="mt-1 truncate text-xs text-subtle">Searching: &ldquo;{currentQuery[claim.id]}&rdquo;</p>
                        )}
                      </div>
                      {done && <VerdictBadge verdict={done.verdict} />}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {result && <ResultView result={result} />}
        </main>

        <aside className="hidden lg:block">
          <div className="sticky top-[4.5rem] h-[calc(100vh-5.5rem)]">
            <HistoryPanel
              items={history}
              loading={historyLoading}
              activeId={result?.id}
              onSelect={loadFromHistory}
              onDelete={removeHistoryItem}
            />
          </div>
        </aside>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="History">
          <button
            aria-label="Close history"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-ink/40"
          />
          <div className="animate-fade-up absolute inset-y-0 right-0 w-full max-w-sm p-2">
            <HistoryPanel
              items={history}
              loading={historyLoading}
              activeId={result?.id}
              onSelect={loadFromHistory}
              onDelete={removeHistoryItem}
              onClose={() => setDrawerOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function StatusIcon({ status }: { status: ClaimStatus }) {
  if (status === "done") {
    return (
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg">
        <CheckIcon className="h-3 w-3" strokeWidth={3} />
      </span>
    );
  }
  if (status === "searching") {
    return <SpinnerIcon className="mt-0.5 h-5 w-5 shrink-0 text-accent" />;
  }
  return <span className="mt-0.5 h-5 w-5 shrink-0 rounded-full border-2 border-line" />;
}
