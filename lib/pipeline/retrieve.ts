import { generateText, Output } from "ai";
import { z } from "zod";
import { groqClient, FAST_MODEL, withLLMRetry } from "./groq";
import { searchWeb } from "./search";
import type { Logger } from "../logger";
import type { Claim, EvidenceSource } from "../types";

const MAX_ITERATIONS = 3;

const queryGenSchema = z.object({
  query: z.string().min(1).describe("A concise, effective web search query"),
});

const evaluationSchema = z.object({
  sufficient: z
    .boolean()
    .describe("Whether the evidence is enough to confidently verify or refute the claim"),
  reason: z.string().describe("Brief reason for the sufficiency judgment"),
});

export interface RetrievalResult {
  evidence: EvidenceSource[];
  queriesTried: string[];
}

export async function retrieveEvidence(
  claim: Claim,
  onQuery?: (query: string, iteration: number) => void,
  log?: Logger,
): Promise<RetrievalResult> {
  const queriesTried: string[] = [];
  let evidence: EvidenceSource[] = [];
  let lastQuery = "";

  for (let iteration = 1; iteration <= MAX_ITERATIONS; iteration++) {
    const query = await generateQuery(claim, queriesTried, lastQuery, log);
    queriesTried.push(query);
    lastQuery = query;
    log?.step(`${claim.id} iteration ${iteration}/${MAX_ITERATIONS}: query "${query}"`);
    onQuery?.(query, iteration);

    let results: EvidenceSource[];
    try {
      results = await searchWeb(query, 5, log);
      log?.info(`Tavily returned ${results.length} results`);
    } catch (err) {
      log?.error(`Search failed: ${err instanceof Error ? err.message : String(err)}`);
      if (iteration === 1) throw err;
      break;
    }

    evidence = mergeEvidence(evidence, results);

    if (evidence.length === 0) continue;

    const sufficient = await evaluateEvidence(claim, evidence, log);
    log?.info(
      `${evidence.length} unique sources, evidence ${sufficient ? "sufficient" : "insufficient"}`,
    );
    if (sufficient) break;
  }

  return { evidence, queriesTried };
}

async function generateQuery(
  claim: Claim,
  previousQueries: string[],
  lastQuery: string,
  log?: Logger,
): Promise<string> {
  const context = previousQueries.length
    ? `\n\nPreviously tried queries (avoid repeating, broaden or refine instead):\n${previousQueries.map((q) => `- ${q}`).join("\n")}\nThe last query "${lastQuery}" did not return sufficient evidence — generate a better, more specific or differently-angled query.`
    : "";

  const { output } = await withLLMRetry(
    "Search query generation",
    () =>
      generateText({
        maxRetries: 0,
        model: groqClient()(FAST_MODEL),
        output: Output.object({ schema: queryGenSchema }),
        prompt: `Generate an effective web search query to find evidence that confirms or refutes this factual claim.

Claim: "${claim.text}"${context}

Return only the search query text, optimized for a web search engine (include key entities, dates, names).`,
      }),
    log,
  );

  return output.query;
}

async function evaluateEvidence(
  claim: Claim,
  evidence: EvidenceSource[],
  log?: Logger,
): Promise<boolean> {
  const { output } = await withLLMRetry(
    "Evidence evaluation",
    () =>
      generateText({
        maxRetries: 0,
        model: groqClient()(FAST_MODEL),
        output: Output.object({ schema: evaluationSchema }),
        prompt: `Claim: "${claim.text}"

Evidence gathered so far:
${evidence.map((e, i) => `[${i + 1}] ${e.title} (${e.url})${e.publishedDate ? ` - ${e.publishedDate}` : ""}\n${e.snippet}`).join("\n\n")}

Is this evidence sufficient (relevant, recent enough, and complete enough) to confidently determine whether the claim is Supported, Refuted, or still needs more info? Judge strictly — vague or tangential evidence is not sufficient.`,
      }),
    log,
  );

  return output.sufficient;
}

function mergeEvidence(
  existing: EvidenceSource[],
  incoming: EvidenceSource[],
): EvidenceSource[] {
  const seen = new Set(existing.map((e) => e.url));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.url)) {
      merged.push(item);
      seen.add(item.url);
    }
  }
  return merged.slice(0, 8);
}
