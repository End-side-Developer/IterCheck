import { decomposeClaims } from "@/lib/pipeline/decompose";
import { retrieveEvidence } from "@/lib/pipeline/retrieve";
import { verifyClaim } from "@/lib/pipeline/verify";
import { computeOverallScore } from "@/lib/pipeline/score";
import { extractArticleFromUrl, extractUrlFromInput } from "@/lib/pipeline/extract-url";
import { domainOf } from "@/lib/format";
import { createLogger, ms, truncate } from "@/lib/logger";
import { classifyError, PipelineError } from "@/lib/errors";
import type { CheckResult, ClaimResult, ProgressEvent } from "@/lib/types";

export const maxDuration = 300;

function sseLine(event: ProgressEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export async function POST(req: Request) {
  const log = createLogger(crypto.randomUUID().slice(0, 6), "route");
  const startedAt = Date.now();

  let articleText: string | undefined;
  try {
    ({ articleText } = (await req.json()) as { articleText?: string });
  } catch {
    log.warn("Rejected: request body was not valid JSON");
    return new Response(JSON.stringify({ error: "Invalid request. Please try again." }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  const rawInput = articleText?.trim() ?? "";
  const detectedUrl = extractUrlFromInput(rawInput);

  log.step(
    `Request received from frontend (${rawInput.length} chars${detectedUrl ? `, detected URL: ${detectedUrl}` : ""})`,
  );

  if (!detectedUrl && rawInput.length < 40) {
    log.warn("Rejected: article too short");
    return new Response(
      JSON.stringify({
        error: "Please provide a longer article (at least 40 characters) or enter an article link.",
      }),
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

      let finalArticleText = rawInput;
      let articleTitle: string | undefined;
      let articleUrl: string | undefined;

      try {
        if (detectedUrl) {
          log.step(`Verifying link and extracting article from ${detectedUrl}`);
          send({
            type: "status",
            message: `Verifying link and retrieving article from ${domainOf(detectedUrl)}...`,
          });
          const extracted = await extractArticleFromUrl(detectedUrl, log.scope("extract-url"));
          articleTitle = extracted.title;
          articleUrl = extracted.url;
          finalArticleText = extracted.title
            ? `${extracted.title}\n\n${extracted.text}`
            : extracted.text;
          log.ok(`Retrieved article "${extracted.title}" (${extracted.text.length} chars)`);
          send({
            type: "status",
            message: `Article retrieved${extracted.title ? `: "${truncate(extracted.title, 50)}"` : ""}. Analyzing claims...`,
          });
        }

        log.step("Step 1/3: decomposing article into claims");
        send({ type: "status", message: "Decomposing article into claims..." });
        const t0 = Date.now();
        const claims = await decomposeClaims(finalArticleText, log.scope("decompose"));
        if (claims.length === 0) {
          log.warn(`No checkable claims found (${ms(t0)}) — likely opinion or non-factual text`);
          throw new PipelineError(
            "Decomposition returned 0 claims",
            detectedUrl
              ? "We retrieved the page from the link, but found no verifiable factual claims. The text may be an opinion piece or non-factual statement. Try an article with specific, checkable facts (names, dates, numbers, events)."
              : "No verifiable factual claims were found. The text looks like opinion or a non-factual statement. Try an article with specific, checkable facts (names, dates, numbers, events).",
            { retryable: false, fatal: true },
          );
        }
        log.ok(`Decomposed into ${claims.length} claims (${ms(t0)})`);
        claims.forEach((c) => log.info(`${c.id}: ${truncate(c.text, 100)}`));
        send({ type: "claims_decomposed", claims });

        const claimResults = [];
        for (const claim of claims) {
          const claimStart = Date.now();
          log.step(`Step 2/3: retrieving evidence for ${claim.id}`);
          send({ type: "claim_start", claimId: claim.id });

          let result: ClaimResult;
          try {
            const { evidence, queriesTried } = await retrieveEvidence(
              claim,
              (query, iteration) =>
                send({ type: "claim_query", claimId: claim.id, query, iteration }),
              log.scope("retrieve"),
            );

            log.step(`Step 3/3: verifying ${claim.id} against ${evidence.length} sources`);
            result = await verifyClaim(claim, evidence, queriesTried, log.scope("verify"));
          } catch (err) {
            const failure = err instanceof PipelineError ? err : classifyError(err, "llm");
            // Config/credential problems affect every claim, so stop the run.
            if (failure.fatal) throw failure;
            log.warn(`${claim.id} could not be checked: ${failure.message}`);
            result = {
              claim,
              verdict: "Need More Info",
              confidence: 0,
              reasoning: `This claim could not be checked: ${failure.userMessage}`,
              sources: [],
              searchQueries: [],
            };
          }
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
          articleTitle,
          articleUrl,
          articleExcerpt: articleTitle || finalArticleText.slice(0, 200),
          articleText: finalArticleText,
          overallScore: score,
          overallLabel: label,
          claims: claimResults,
        };

        send({ type: "done", result });
      } catch (err) {
        const failure = err instanceof PipelineError ? err : classifyError(err, "llm");
        log.error(`Pipeline failed after ${ms(startedAt)}: ${failure.message}`);
        send({ type: "error", message: failure.userMessage });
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
