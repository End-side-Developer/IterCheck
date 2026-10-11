import type { CheckResult } from "@/lib/types";
import { domainOf, verdictCounts } from "@/lib/format";
import { ClaimCard } from "./ClaimCard";
import { ScoreGauge } from "./ScoreGauge";
import { ExternalIcon } from "./Icons";

const SEGMENTS = [
  { key: "Supported", label: "Supported", bar: "bg-accent", dot: "bg-accent" },
  { key: "Refuted", label: "Refuted", bar: "bg-ink", dot: "bg-ink" },
  { key: "Need More Info", label: "Unclear", bar: "bg-line", dot: "border border-subtle bg-line" },
] as const;

export function ResultView({ result }: { result: CheckResult }) {
  const counts = verdictCounts(result.claims);
  const total = result.claims.length || 1;

  return (
    <section className="animate-fade-up flex flex-col gap-6" aria-label="Fact-check result">
      <div className="grid gap-6 rounded-2xl border border-line bg-surface p-6 sm:grid-cols-[1fr_auto] sm:items-center">
        <div>
          <p className="text-xs font-semibold tracking-wide text-subtle uppercase">Overall credibility</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight">{result.overallLabel}</h2>
          {result.articleTitle && (
            <p className="mt-2 text-base font-semibold leading-snug text-ink line-clamp-2">
              {result.articleTitle}
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-sm text-subtle">
            <span>
              {result.claims.length} claim{result.claims.length !== 1 ? "s" : ""} checked against live web evidence
            </span>
            <span>·</span>
            <span>{new Date(result.createdAt).toLocaleString()}</span>
            {result.articleUrl && (
              <>
                <span>·</span>
                <a
                  href={result.articleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                >
                  <ExternalIcon className="h-3 w-3" />
                  {domainOf(result.articleUrl)}
                </a>
              </>
            )}
          </div>

          <div className="mt-5 flex h-2 overflow-hidden rounded-full bg-line" role="img" aria-label="Verdict breakdown">
            {SEGMENTS.map((s) => (
              <span key={s.key} className={s.bar} style={{ width: `${(counts[s.key] / total) * 100}%` }} />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {SEGMENTS.map((s) => (
              <li key={s.key} className="flex items-center gap-2 text-subtle">
                <span className={`h-2.5 w-2.5 rounded-full ${s.dot}`} />
                <span className="font-semibold text-ink tabular-nums">{counts[s.key]}</span> {s.label}
              </li>
            ))}
          </ul>
        </div>
        <ScoreGauge score={result.overallScore} label={result.overallLabel} />
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold">Claim-by-claim results</h3>
        {result.claims.map((c, i) => (
          <ClaimCard key={c.claim.id} index={i + 1} result={c} />
        ))}
      </div>
    </section>
  );
}
