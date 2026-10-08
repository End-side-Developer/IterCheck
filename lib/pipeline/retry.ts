import { classifyError, type Service } from "../errors";
import type { Logger } from "../logger";

interface RetryOptions {
  service: Service;
  label: string;
  attempts?: number;
  baseDelayMs?: number;
  log?: Logger;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Runs `fn`, retrying retryable failures with exponential backoff + jitter.
 * `fn` receives the attempt number (1-based) so callers can rotate API keys.
 * Always throws a PipelineError with a user-readable message.
 */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  { service, label, attempts = 3, baseDelayMs = 800, log }: RetryOptions,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      const classified = classifyError(err, service);
      if (!classified.retryable || attempt >= attempts) {
        log?.error(`${label} failed (attempt ${attempt}/${attempts}): ${classified.message}`);
        throw classified;
      }
      const backoff = baseDelayMs * 2 ** (attempt - 1) * (0.75 + Math.random() * 0.5);
      const delay = Math.max(backoff, classified.opts.retryAfterMs ?? 0);
      log?.warn(
        `${label} failed (attempt ${attempt}/${attempts}): ${classified.message} — retrying in ${Math.round(delay)}ms`,
      );
      await sleep(delay);
    }
  }
}
