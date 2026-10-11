import type { CheckResult, Verdict } from "./types";

export function verdictCounts(claims: CheckResult["claims"]): Record<Verdict, number> {
  const counts: Record<Verdict, number> = { Supported: 0, Refuted: 0, "Need More Info": 0 };
  for (const c of claims) counts[c.verdict]++;
  return counts;
}

export type ScoreBand = "credible" | "mixed" | "doubtful";

export function scoreBand(score: number): ScoreBand {
  if (score >= 60) return "credible";
  if (score >= 35) return "mixed";
  return "doubtful";
}

export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  if (day < 7) return `${day}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function dateGroup(iso: string): string {
  const d = new Date(iso);
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "Previous 7 days";
  return "Older";
}

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function titleOf(item: CheckResult): string {
  const text = (item.articleTitle || item.articleExcerpt || item.articleText).replace(/\s+/g, " ").trim();
  return text.length > 110 ? `${text.slice(0, 110)}…` : text;
}

/**
 * Detects whether the input string is or contains a web URL.
 * Returns the normalized URL if found, or null otherwise.
 */
export function extractUrlFromInput(input: string): string | null {
  if (!input) return null;
  const trimmed = input.trim();

  // If input starts with http://, https://, or www.
  if (/^(https?:\/\/|www\.)/i.test(trimmed)) {
    const candidate = trimmed.startsWith("www.") ? `https://${trimmed}` : trimmed;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        if (parsed.hostname.includes(".")) return parsed.href;
      }
    } catch {
      // Fall through to regex
    }
  }

  // If the input is a single token that looks like a domain / path (e.g. bbc.com/news/123)
  if (!/\s/.test(trimmed) && /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(\/.*)?$/.test(trimmed)) {
    try {
      const parsed = new URL(`https://${trimmed}`);
      if (parsed.hostname.includes(".")) return parsed.href;
    } catch {
      // Fall through
    }
  }

  // If input is short (< 500 chars) and contains a URL anywhere in the text
  if (trimmed.length < 500) {
    const match = trimmed.match(/https?:\/\/[^\s<>"'`]+/i);
    if (match) {
      try {
        const parsed = new URL(match[0]);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
          if (parsed.hostname.includes(".")) return parsed.href;
        }
      } catch {
        // Fall through
      }
    }
  }

  return null;
}

export function isUrl(input: string): boolean {
  return extractUrlFromInput(input) !== null;
}

