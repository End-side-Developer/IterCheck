"use client";

import { useEffect, useRef, useState } from "react";
import type { CheckResult, Claim, ProgressEvent } from "@/lib/types";
import { loadHistory, saveToHistory, deleteFromHistory } from "@/lib/storage";
import { ScoreGauge } from "@/components/ScoreGauge";
import { ClaimCard } from "@/components/ClaimCard";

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
  const [history, setHistory] = useState<CheckResult[]>([]);

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  const abortRef = useRef<AbortController | null>(null);

  async function runCheck() {
    if (articleText.trim().length < 40) {
      setError("Please paste a longer article (at least 40 characters).");
      return;
    }

    setRunning(true);
    setError(null);
    setResult(null);
    setClaims([]);
    setClaimStatus({});
    setCurrentQuery({});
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
        break;
      case "done":
        setResult(event.result);
        saveToHistory(event.result);
        setHistory(loadHistory());
        setStatusMessage("Done.");
        break;
      case "error":
        setError(event.message);
        break;
    }
  }

  function loadFromHistory(item: CheckResult) {
    setResult(item);
    setArticleText(item.articleText);
    setClaims(item.claims.map((c) => c.claim));
    setClaimStatus(Object.fromEntries(item.claims.map((c) => [c.claim.id, "done" as ClaimStatus])));
    setError(null);
  }

  function removeHistoryItem(id: string) {
    setHistory(deleteFromHistory(id));
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">IterCheck</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
          Paste a news article. It gets broken into claims, checked against live web
          evidence, and scored for credibility.
        </p>
      </header>

      <section className="flex flex-col gap-3">
        <textarea
          value={articleText}
          onChange={(e) => setArticleText(e.target.value)}
          placeholder="Paste the news article text here..."
          rows={8}
          disabled={running}
          className="w-full resize-y rounded-lg border p-3 text-sm outline-none focus:ring-2 focus:ring-blue-500"
          style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}
        />
        <div className="flex items-center gap-3">
          <button
            onClick={runCheck}
            disabled={running}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            {running ? "Checking..." : "Check Article"}
          </button>
          {running && (
            <span className="text-sm" style={{ color: "var(--muted)" }}>
              {statusMessage}
            </span>
          )}
        </div>
        {error && (
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        )}
      </section>

      {(running || claims.length > 0) && !result && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
            Progress
          </h2>
          <div className="flex flex-col gap-2">
            {claims.map((claim) => (
              <div
                key={claim.id}
                className="flex items-center gap-3 rounded-lg border p-3 text-sm"
                style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}
              >
                <StatusDot status={claimStatus[claim.id] ?? "pending"} />
                <div className="flex-1">
                  <p>{claim.text}</p>
                  {claimStatus[claim.id] === "searching" && currentQuery[claim.id] && (
                    <p className="mt-0.5 text-xs italic" style={{ color: "var(--muted)" }}>
                      searching: &ldquo;{currentQuery[claim.id]}&rdquo;
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {result && (
        <section className="flex flex-col gap-6">
          <div
            className="flex flex-col items-center gap-4 rounded-xl border p-6 sm:flex-row sm:justify-between"
            style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}
          >
            <div>
              <h2 className="text-lg font-semibold">Overall Credibility</h2>
              <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
                Based on {result.claims.length} claim{result.claims.length !== 1 ? "s" : ""} checked
                against live evidence.
              </p>
            </div>
            <ScoreGauge score={result.overallScore} label={result.overallLabel} />
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
              Claim-by-claim results
            </h2>
            {result.claims.map((c, i) => (
              <ClaimCard key={c.claim.id} index={i + 1} result={c} />
            ))}
          </div>
        </section>
      )}

      {history.length > 0 && (
        <section className="flex flex-col gap-3 border-t pt-6" style={{ borderColor: "var(--card-border)" }}>
          <h2 className="text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
            History
          </h2>
          <div className="flex flex-col gap-2">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}
              >
                <button
                  onClick={() => loadFromHistory(item)}
                  className="flex-1 text-left"
                >
                  <p className="line-clamp-1">{item.articleExcerpt}</p>
                  <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
                    {new Date(item.createdAt).toLocaleString()} &middot; {item.overallScore}% &middot;{" "}
                    {item.overallLabel}
                  </p>
                </button>
                <button
                  onClick={() => removeHistoryItem(item.id)}
                  className="shrink-0 text-xs text-red-600 hover:underline dark:text-red-400"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function StatusDot({ status }: { status: ClaimStatus }) {
  if (status === "done") {
    return <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-green-500" />;
  }
  if (status === "searching") {
    return (
      <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-blue-500" />
    );
  }
  return (
    <span
      className="h-2.5 w-2.5 shrink-0 rounded-full"
      style={{ background: "var(--gauge-track)" }}
    />
  );
}
