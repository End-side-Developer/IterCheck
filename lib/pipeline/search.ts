import type { EvidenceSource } from "../types";
import type { Logger } from "../logger";
import { createKeyRotator } from "./key-rotation";
import { withRetry } from "./retry";

interface TavilyResult {
  title: string;
  url: string;
  content: string;
  published_date?: string;
}

export class SearchNotConfiguredError extends Error {
  constructor() {
    super(
      "Live web search is not configured. Set TAVILY_API_KEY in .env.local to enable evidence retrieval.",
    );
    this.name = "SearchNotConfiguredError";
  }
}

const nextTavilyKey = createKeyRotator("TAVILY_API_KEY");

export async function searchWeb(
  query: string,
  numResults = 5,
  log?: Logger,
): Promise<EvidenceSource[]> {
  return withRetry(
    async () => {
      let apiKey: string;
      try {
        // Fresh key per attempt so retries rotate away from a rate-limited key.
        apiKey = nextTavilyKey();
      } catch {
        throw new SearchNotConfiguredError();
      }

      const res = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          query,
          max_results: numResults,
          search_depth: "basic",
        }),
        signal: AbortSignal.timeout(20_000),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw Object.assign(new Error(`Tavily search failed (${res.status}): ${body}`), {
          statusCode: res.status,
          responseHeaders: Object.fromEntries(res.headers.entries()),
        });
      }

      const data = (await res.json()) as { results?: TavilyResult[] };

      return (data.results ?? []).map((r) => ({
        title: r.title || r.url,
        url: r.url,
        snippet: (r.content ?? "").slice(0, 500),
        publishedDate: r.published_date,
      }));
    },
    { service: "search", label: "Tavily search", log },
  );
}
