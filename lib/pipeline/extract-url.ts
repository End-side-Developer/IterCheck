import type { Logger } from "../logger";
import { PipelineError } from "../errors";
import { domainOf } from "../format";
import { createKeyRotator } from "./key-rotation";
import { withRetry } from "./retry";

export interface ExtractedArticle {
  url: string;
  title: string;
  text: string;
  domain: string;
}

interface TavilyExtractResult {
  url: string;
  title?: string;
  raw_content?: string;
}

interface TavilyExtractResponse {
  results?: TavilyExtractResult[];
  failed_results?: Array<{
    url: string;
    error: string;
  }>;
}

const nextTavilyKey = createKeyRotator("TAVILY_API_KEY");

export { extractUrlFromInput, isUrl } from "../format";

function isDisallowedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower === "127.0.0.1" ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower.startsWith("10.") ||
    lower.startsWith("192.168.") ||
    lower.startsWith("169.254.")
  ) {
    return true;
  }
  if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(lower)) {
    return true;
  }
  return false;
}

function decodeEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([a-f0-9]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

function parseHtmlToText(html: string): { title: string; text: string } {
  const titleMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const title = titleMatch ? decodeEntities(titleMatch[1].trim()) : "";

  // Strip scripts, styles, navigation, headers, footers
  const clean = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, " ")
    .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, " ")
    .replace(/<header\b[^<]*(?:(?!<\/header>)<[^<]*)*<\/header>/gi, " ")
    .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, " ")
    .replace(/<aside\b[^<]*(?:(?!<\/aside>)<[^<]*)*<\/aside>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  // Prefer <article> tag content if available
  const articleMatch = clean.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const targetHtml = articleMatch ? articleMatch[1] : clean;

  let text = targetHtml
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/h[1-6]>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();

  text = decodeEntities(text);
  return { title, text };
}

/**
 * Direct HTTP fetch fallback to inspect the URL and extract article content.
 */
async function fetchDirectArticle(url: string, log?: Logger): Promise<ExtractedArticle> {
  log?.info(`Attempting direct fetch for: ${url}`);
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(12_000),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("timeout") || (err as { name?: string }).name === "TimeoutError") {
      throw new PipelineError(
        "Link timeout",
        "The website took too long to respond. Please check the link or paste the article text directly.",
        { retryable: false, fatal: true },
      );
    }
    throw new PipelineError(
      "Link unreachable",
      "Could not reach this website (domain could not be resolved or server unreachable). Please check if the link is real and public, or paste the article text directly.",
      { retryable: false, fatal: true },
    );
  }

  if (res.status === 404) {
    throw new PipelineError(
      "Link 404",
      "The link returned 404 Not Found. This article page does not exist or may have been deleted.",
      { retryable: false, fatal: true },
    );
  }

  if (res.status === 401 || res.status === 403) {
    throw new PipelineError(
      "Link paywalled",
      "The website blocked automated access (HTTP 403 / paywall). Please copy and paste the article text directly into IterCheck.",
      { retryable: false, fatal: true },
    );
  }

  if (res.status >= 500) {
    throw new PipelineError(
      "Website server error",
      `The website is temporarily returning server errors (HTTP ${res.status}). Please try again later or paste the article text directly.`,
      { retryable: false, fatal: true },
    );
  }

  if (!res.ok) {
    throw new PipelineError(
      `Link HTTP error ${res.status}`,
      `Could not load the page from this link (HTTP ${res.status}). Please paste the article text directly.`,
      { retryable: false, fatal: true },
    );
  }

  const html = await res.text();
  const { title, text } = parseHtmlToText(html);

  if (text.trim().length < 50) {
    throw new PipelineError(
      "Insufficient article content",
      "We reached the page, but could not extract enough readable article text. The page may require JavaScript or login. Please copy and paste the article text directly.",
      { retryable: false, fatal: true },
    );
  }

  return {
    url,
    title,
    text: text.slice(0, 15_000),
    domain: domainOf(url),
  };
}

/**
 * Checks if a link is real, reachable, and extracts the full article content.
 * Uses Tavily Extract with key rotation, falling back to direct fetch.
 */
export async function extractArticleFromUrl(
  url: string,
  log?: Logger,
): Promise<ExtractedArticle> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new PipelineError(
      "Invalid URL",
      "The provided link is not a valid web URL. Please enter a valid link (e.g. https://example.com/article) or paste the text.",
      { retryable: false, fatal: true },
    );
  }

  if (isDisallowedHost(parsed.hostname)) {
    throw new PipelineError(
      "Disallowed URL",
      "Localhost or private network links cannot be checked. Please provide a public web link.",
      { retryable: false, fatal: true },
    );
  }

  // Attempt extraction via Tavily Extract API
  try {
    const extracted = await withRetry(
      async () => {
        let apiKey: string;
        try {
          apiKey = nextTavilyKey();
        } catch {
          // If Tavily key is not available, fallback to direct fetch
          return null;
        }

        const res = await fetch("https://api.tavily.com/extract", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            urls: [url],
            extract_depth: "basic",
          }),
          signal: AbortSignal.timeout(18_000),
        });

        if (!res.ok) {
          const body = await res.text().catch(() => "");
          throw Object.assign(new Error(`Tavily extract failed (${res.status}): ${body}`), {
            statusCode: res.status,
            responseHeaders: Object.fromEntries(res.headers.entries()),
          });
        }

        const data = (await res.json()) as TavilyExtractResponse;

        // Check if Tavily reported explicit extraction failures
        if (data.failed_results && data.failed_results.length > 0) {
          const err = data.failed_results[0].error || "";
          log?.warn(`Tavily extract failed for ${url}: ${err}`);
          if (err.includes("404") || err.toLowerCase().includes("not found")) {
            throw new PipelineError(
              "URL 404 Not Found",
              "The link returned 404 Not Found. This article page does not exist or may have been deleted. Please check the URL or paste the article text directly.",
              { retryable: false, fatal: true },
            );
          }
          // For other errors (fetch failure, etc.), try direct fetch fallback
          return null;
        }

        const result = data.results?.[0];
        if (!result || !result.raw_content || result.raw_content.trim().length < 50) {
          log?.info("Tavily returned empty or minimal content, trying direct fetch fallback");
          return null;
        }

        const title = (result.title || "").trim();
        const text = result.raw_content.trim().slice(0, 15_000);

        return {
          url,
          title,
          text,
          domain: domainOf(url),
        };
      },
      { service: "search", label: "Tavily extract", log },
    );

    if (extracted) {
      log?.ok(`Extracted ${extracted.text.length} chars from ${extracted.domain} via Tavily Extract`);
      return extracted;
    }
  } catch (err) {
    if (err instanceof PipelineError) throw err;
    log?.warn(`Tavily extract encountered an error, falling back to direct fetch: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Fallback to direct fetch
  return fetchDirectArticle(url, log);
}
