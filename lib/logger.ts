/**
 * Minimal terminal logger for the fact-checking pipeline.
 * Output looks like:
 *   12:01:05.123 [a1b2c3] [route]    ▶ Request received (1423 chars)
 */

const COLORS: Record<string, string> = {
  info: "\x1b[36m",
  step: "\x1b[35m",
  ok: "\x1b[32m",
  warn: "\x1b[33m",
  error: "\x1b[31m",
  dim: "\x1b[90m",
};
const RESET = "\x1b[0m";

type Level = "info" | "step" | "ok" | "warn" | "error";

const ICONS: Record<Level, string> = {
  info: "•",
  step: "▶",
  ok: "✔",
  warn: "!",
  error: "✖",
};

function timestamp() {
  return new Date().toISOString().slice(11, 23);
}

export interface Logger {
  info(msg: string, extra?: unknown): void;
  step(msg: string, extra?: unknown): void;
  ok(msg: string, extra?: unknown): void;
  warn(msg: string, extra?: unknown): void;
  error(msg: string, extra?: unknown): void;
  /** Child logger sharing the request id but with a different scope label. */
  scope(scope: string): Logger;
}

export function createLogger(requestId: string, scope = "app"): Logger {
  const emit = (level: Level, msg: string, extra?: unknown) => {
    const color = COLORS[level];
    const line =
      `${COLORS.dim}${timestamp()} [${requestId}] [${scope.padEnd(9)}]${RESET} ` +
      `${color}${ICONS[level]} ${msg}${RESET}`;
    const out = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
    if (extra === undefined) out(line);
    else out(line, extra);
  };

  return {
    info: (m, e) => emit("info", m, e),
    step: (m, e) => emit("step", m, e),
    ok: (m, e) => emit("ok", m, e),
    warn: (m, e) => emit("warn", m, e),
    error: (m, e) => emit("error", m, e),
    scope: (s) => createLogger(requestId, s),
  };
}

export function truncate(text: string, max = 80): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

export function ms(start: number): string {
  return `${Date.now() - start}ms`;
}
