import { generateText, Output } from "ai";
import { z } from "zod";
import { groqClient, FAST_MODEL, withLLMRetry } from "./groq";
import type { Logger } from "../logger";
import type { Claim } from "../types";

const claimsSchema = z.object({
  claims: z
    .array(z.string().min(1))
    .describe(
      "Atomic, independently verifiable factual claims extracted from the article. Exclude opinions, questions, and rhetorical statements.",
    ),
});

export async function decomposeClaims(articleText: string, log?: Logger): Promise<Claim[]> {
  const { output } = await withLLMRetry(
    "Claim decomposition",
    () =>
      generateText({
        maxRetries: 0,
        model: groqClient()(FAST_MODEL),
        output: Output.object({ schema: claimsSchema }),
        prompt: `You are a fact-checking assistant. Break the following news article into a list of atomic, independently verifiable factual claims.

Rules:
- Each claim must be a single, self-contained statement of fact (no compound claims joined by "and").
- Resolve pronouns and vague references using context from the article (e.g. "the policy" -> name the policy).
- Skip opinions, predictions framed as opinion, questions, and pure background/color that isn't checkable.
- Keep claims concise (one sentence each).
- Extract at most 12 claims, prioritizing the most significant / central ones.

Article:
"""
${articleText}
"""`,
      }),
    log,
  );

  return output.claims.map((text, i) => ({ id: `c${i + 1}`, text }));
}
