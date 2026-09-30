import { createGroq } from "@ai-sdk/groq";
import { createKeyRotator } from "./key-rotation";

const nextGroqKey = createKeyRotator("GROQ_API_KEY");

export function groqClient() {
  return createGroq({ apiKey: nextGroqKey() });
}

// General-purpose model for structured JSON tasks (decompose, query-gen, verify).
export const FAST_MODEL = "openai/gpt-oss-120b";
