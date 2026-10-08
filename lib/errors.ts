export type Service = "search" | "llm";

/**
 * An error carrying a message safe to show end users, plus hints for the
 * retry/recovery logic. `fatal` errors (bad config, bad credentials) abort the
 * whole run; non-fatal ones only fail the current claim.
 */
export class PipelineError extends Error {
  constructor(
    message: string,
    readonly userMessage: string,
    readonly opts: { retryable: boolean; fatal: boolean; retryAfterMs?: number },
  ) {
    super(message);
    this.name = "PipelineError";
  }

  get retryable() {
    return this.opts.retryable;
  }
  get fatal() {
    return this.opts.fatal;
  }
}

const SERVICE_LABEL: Record<Service, string> = {
  search: "the web search service (Tavily)",
  llm: "the AI model service (Groq)",
};

const NETWORK_CODES = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
]);

interface ErrorLike {
  name?: string;
  message?: string;
  code?: string;
  status?: number;
  statusCode?: number;
  cause?: ErrorLike;
  responseHeaders?: Record<string, string>;
}

function parseRetryAfter(headers?: Record<string, string>): number | undefined {
  const raw = headers?.["retry-after"];
  if (!raw) return undefined;
  const seconds = Number(raw);
  return Number.isFinite(seconds) ? Math.min(seconds * 1000, 30_000) : undefined;
}

/** Turns anything thrown by fetch / the AI SDK into a PipelineError. */
export function classifyError(err: unknown, service: Service): PipelineError {
  if (err instanceof PipelineError) return err;

  const e = (err ?? {}) as ErrorLike;
  const label = SERVICE_LABEL[service];
  const raw = e.message ?? String(err);
  const status = e.statusCode ?? e.status;
  const code = e.code ?? e.cause?.code;

  if (e.name === "SearchNotConfiguredError") {
    return new PipelineError(raw, raw, { retryable: false, fatal: true });
  }

  if (status !== undefined) {
    if (status === 401 || status === 403) {
      return new PipelineError(raw, `The API key for ${label} was rejected. Please check it in .env.local.`, {
        retryable: false,
        fatal: true,
      });
    }
    if (status === 429) {
      return new PipelineError(raw, `${capitalize(label)} is rate-limiting requests. Please wait a moment and try again.`, {
        retryable: true,
        fatal: false,
        retryAfterMs: parseRetryAfter(e.responseHeaders),
      });
    }
    if (status >= 500) {
      return new PipelineError(raw, `${capitalize(label)} is temporarily unavailable. Please try again shortly.`, {
        retryable: true,
        fatal: false,
      });
    }
    return new PipelineError(raw, `${capitalize(label)} rejected the request (HTTP ${status}).`, {
      retryable: false,
      fatal: false,
    });
  }

  if (e.name === "TimeoutError" || e.name === "AbortError") {
    return new PipelineError(raw, `${capitalize(label)} took too long to respond.`, {
      retryable: true,
      fatal: false,
    });
  }

  if ((code && NETWORK_CODES.has(code)) || raw === "fetch failed") {
    return new PipelineError(
      `${raw}${code ? ` (${code})` : ""}`,
      `Couldn't reach ${label}. Check your internet connection and try again.`,
      { retryable: true, fatal: false },
    );
  }

  if (e.name?.includes("NoObjectGenerated") || e.name?.includes("JSONParse") || e.name?.includes("TypeValidation")) {
    return new PipelineError(raw, "The AI model returned an unreadable response.", {
      retryable: true,
      fatal: false,
    });
  }

  return new PipelineError(raw, "Something went wrong while processing your request.", {
    retryable: false,
    fatal: false,
  });
}

export function toUserMessage(err: unknown, service: Service = "llm"): string {
  return classifyError(err, service).userMessage;
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
