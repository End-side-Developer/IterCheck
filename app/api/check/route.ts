import { decomposeClaims } from "@/lib/pipeline/decompose";
import { retrieveEvidence } from "@/lib/pipeline/retrieve";
import { verifyClaim } from "@/lib/pipeline/verify";
import { computeOverallScore } from "@/lib/pipeline/score";
import type { CheckResult, ProgressEvent } from "@/lib/types";

export const maxDuration = 300;

function sseLine(event: ProgressEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export async function POST(req: Request) {
  const { articleText } = (await req.json()) as { articleText?: string };

  if (!articleText || articleText.trim().length < 40) {
    return new Response(
      JSON.stringify({ error: "Please provide a longer article (at least 40 characters)." }),
      { status: 400, headers: { "content-type": "application/json" } },
    );
  }

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (event: ProgressEvent) =>
        controller.enqueue(encoder.encode(sseLine(event)));

      try {
        send({ type: "status", message: "Decomposing article into claims..." });
        const claims = await decomposeClaims(articleText);
        send({ type: "claims_decomposed", claims });

        const claimResults = [];
        for (const claim of claims) {
          send({ type: "claim_start", claimId: claim.id });

          const { evidence, queriesTried } = await retrieveEvidence(
            claim,
            (query, iteration) =>
              send({ type: "claim_query", claimId: claim.id, query, iteration }),
          );

          const result = await verifyClaim(claim, evidence, queriesTried);
          claimResults.push(result);
          send({ type: "claim_result", result });
        }

        const { score, label } = computeOverallScore(claimResults);

        const result: CheckResult = {
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          articleExcerpt: articleText.slice(0, 200),
          articleText,
          overallScore: score,
          overallLabel: label,
          claims: claimResults,
        };

        send({ type: "done", result });
      } catch (err) {
        send({
          type: "error",
          message: err instanceof Error ? err.message : "Unknown error occurred.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
    },
  });
}
