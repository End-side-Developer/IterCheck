import { generateText, Output } from "ai";
import { z } from "zod";
import { groqClient, FAST_MODEL, withLLMRetry } from "./groq";
import type { Logger } from "../logger";
import type { Claim, ClaimResult, EvidenceSource, Verdict } from "../types";

const verdictSchema = z.object({
  verdict: z.enum(["Supported", "Refuted", "Need More Info"]),
  confidence: z
    .number()
    .min(0)
    .max(100)
    .describe("Confidence in the verdict, 0-100"),
  reasoning: z
    .string()
    .describe("Concise explanation citing which evidence supports the verdict"),
});

export async function verifyClaim(
  claim: Claim,
  evidence: EvidenceSource[],
  searchQueries: string[],
  log?: Logger,
): Promise<ClaimResult> {
  if (evidence.length === 0) {
    return {
      claim,
      verdict: "Need More Info",
      confidence: 0,
      reasoning: "No evidence could be retrieved for this claim.",
      sources: [],
      searchQueries,
    };
  }

  const { output } = await withLLMRetry(
    "Claim verification",
    () =>
      generateText({
        maxRetries: 0,
        model: groqClient()(FAST_MODEL),
        output: Output.object({ schema: verdictSchema }),
        prompt: `You are a fact-checking verification model. Compare the claim against the evidence and decide a verdict.

Claim: "${claim.text}"

Evidence:
${evidence.map((e, i) => `[${i + 1}] ${e.title} (${e.url})${e.publishedDate ? ` - ${e.publishedDate}` : ""}\n${e.snippet}`).join("\n\n")}

Verdict options:
- "Supported": the evidence confirms the claim.
- "Refuted": the evidence contradicts the claim.
- "Need More Info": the evidence is inconclusive, mixed, or insufficient.

Give a calibrated confidence score (0-100) and cite which evidence numbers back your reasoning.`,
      }),
    log,
  );

  const verdict = output.verdict as Verdict;

  return {
    claim,
    verdict,
    confidence: Math.round(output.confidence),
    reasoning: output.reasoning,
    sources: evidence,
    searchQueries,
  };
}
