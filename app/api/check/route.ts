import { decomposeClaims } from "@/lib/pipeline/decompose";
import { retrieveEvidence } from "@/lib/pipeline/retrieve";
import { verifyClaim } from "@/lib/pipeline/verify";
import { computeOverallScore } from "@/lib/pipeline/score";
import { createLogger, ms, truncate } from "@/lib/logger";
import type { CheckResult, ProgressEvent } from "@/lib/types";

export const maxDuration = 300;

function sseLine(event: ProgressEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export async function POST(req: Request) {
  const { articleText } = (await req.json()) as { articleText?: string };
  const log = createLogger(crypto.randomUUID().slice(0, 6), "route");
  const startedAt = Date.now();
  log.step(`Request received from frontend (${articleText?.length ?? 0} chars)`);

  if (!articleText || articleText.trim().length < 40) {
    log.warn("Rejected: article too short");
    return new Response(
      JSON.stringify({ error: "Please provide a longer article (at least 40 characters)." }),
      { status: 400, headers: { "content-type": "application/json" } },
    );
  }

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const sseLog = log.scope("frontend");
      const send = (event: ProgressEvent) => {
        sseLog.info(`→ sent "${event.type}" event`);
        controller.enqueue(encoder.encode(sseLine(event)));
      };

      try {
        log.step("Step 1/3: decomposing article into claims");
        send({ type: "status", message: "Decomposing article into claims..." });
        const t0 = Date.now();
        const claims = await decomposeClaims(articleText);
        log.ok(`Decomposed into ${claims.length} claims (${ms(t0)})`);
        claims.forEach((c) => log.info(`${c.id}: ${truncate(c.text, 100)}`));
        send({ type: "claims_decomposed", claims });

        const claimResults = [];
        for (const claim of claims) {
          const claimStart = Date.now();
          log.step(`Step 2/3: retrieving evidence for ${claim.id}`);
          send({ type: "claim_start", claimId: claim.id });

          const { evidence, queriesTried } = await retrieveEvidence(
            claim,
            (query, iteration) =>
              send({ type: "claim_query", claimId: claim.id, query, iteration }),
            log.scope(`retrieve`),
          );

          log.step(`Step 3/3: verifying ${claim.id} against ${evidence.length} sources`);
          const result = await verifyClaim(claim, evidence, queriesTried);
          log.ok(
            `${claim.id} → ${result.verdict} (${result.confidence}%) in ${ms(claimStart)}`,
          );
          claimResults.push(result);
          send({ type: "claim_result", result });
        }

        const { score, label } = computeOverallScore(claimResults);
        log.ok(`Overall score ${score} (${label}) — total ${ms(startedAt)}`);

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
        log.error(
          `Pipeline failed after ${ms(startedAt)}: ${err instanceof Error ? err.message : String(err)}`,
        );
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
