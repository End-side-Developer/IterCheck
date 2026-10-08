import { createGroq } from "@ai-sdk/groq";
import type { Logger } from "../logger";
import { createKeyRotator } from "./key-rotation";
import { withRetry } from "./retry";

const nextGroqKey = createKeyRotator("GROQ_API_KEY");

export function groqClient() {
  return createGroq({ apiKey: nextGroqKey() });
}

// General-purpose model for structured JSON tasks (decompose, query-gen, verify).
export const FAST_MODEL = "openai/gpt-oss-120b";

/** Retries an LLM call with backoff; `fn` should build its client inside so keys rotate. */
export function withLLMRetry<T>(label: string, fn: () => Promise<T>, log?: Logger) {
  return withRetry(fn, { service: "llm", label, log });
}
