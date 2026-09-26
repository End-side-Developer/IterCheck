import { createGroq } from "@ai-sdk/groq";

// Round-robins across multiple Groq API keys (GROQ_API_KEY, GROQ_API_KEY_2, GROQ_API_KEY_3, ...)
// so a demo can spread requests across several free-tier keys instead of hitting one key's rate limit.
function loadKeys(): string[] {
  const keys: string[] = [];
  if (process.env.GROQ_API_KEY) keys.push(process.env.GROQ_API_KEY);
  for (let i = 2; i <= 10; i++) {
    const key = process.env[`GROQ_API_KEY_${i}`];
    if (key) keys.push(key);
  }
  return keys;
}

const keys = loadKeys();
let cursor = 0;

export function nextGroqKey(): string {
  if (keys.length === 0) {
    throw new Error(
      "No Groq API key configured. Set GROQ_API_KEY (and optionally GROQ_API_KEY_2, GROQ_API_KEY_3, ...) in .env.local.",
    );
  }
  const key = keys[cursor % keys.length];
  cursor++;
  return key;
}

export function groqClient() {
  return createGroq({ apiKey: nextGroqKey() });
}

// Fast general-purpose model for structured JSON tasks (decompose, query-gen, verify).
export const FAST_MODEL = "llama-3.3-70b-versatile";

// Model with Groq's built-in Exa-powered browser search tool, used for live evidence retrieval.
export const SEARCH_MODEL = "openai/gpt-oss-120b";
