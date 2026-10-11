# IterCheck

An AI-powered fact-checking tool for news articles. Paste an article or enter an article link and it:

1. **Checks & extracts** links automatically, verifying availability and pulling clean article text (or reading pasted text)
2. **Decomposes** the article into atomic, checkable claims (M1)
3. **Iteratively searches** the live web for evidence on each claim, reformulating the query if evidence is insufficient (M2)
4. **Verifies** each claim against the evidence with a verdict, confidence score, and reasoning (M3)
5. **Displays** claim-by-claim results and an overall credibility score on a dashboard (M4)

Check history is stored in Cloud Firestore (project `itercheck-47485`), scoped per browser by a random device id. Deploy rules/indexes with `firebase deploy --only firestore`. Add the `NEXT_PUBLIC_FIREBASE_*` vars from `.env.example` to `.env.local` and to Vercel.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Get free API keys (no credit card required):

   - **Groq** (LLM inference): https://console.groq.com/keys
   - **Tavily** (live web search & extraction): https://tavily.com

3. Copy `.env.example` to `.env.local` and fill in your keys:

   ```bash
   cp .env.example .env.local
   ```

   ```env
   GROQ_API_KEY=your_key_here
   GROQ_API_KEY_2=       # optional, add more keys to rotate across requests
   GROQ_API_KEY_3=       # and avoid hitting one key's free-tier rate limit
   TAVILY_API_KEY=your_key_here
   ```

   Each pipeline call (decompose, generate query, evaluate evidence, verify) rotates to the
   next configured `GROQ_API_KEY_*` round-robin, so a demo can spread load across several
   free-tier keys.

4. Run the dev server:

   ```bash
   npm run dev
   ```

   Open http://localhost:3000.

## How it works

- `lib/pipeline/extract-url.ts` — validates links, checks availability, and extracts article text (Tavily Extract + direct fetch fallback)
- `lib/pipeline/decompose.ts` — breaks the article into claims (Groq LLM)
- `lib/pipeline/retrieve.ts` — per claim: generate search query → Tavily search → evaluate
  sufficiency → reformulate if needed (up to 3 iterations)
- `lib/pipeline/verify.ts` — compares claim vs. gathered evidence, returns a verdict
- `lib/pipeline/score.ts` — aggregates claim verdicts into an overall credibility score
- `app/api/check/route.ts` — orchestrates the pipeline and streams live progress to the UI
- `app/page.tsx` — the dashboard UI

## Tech stack

Next.js (App Router) · Groq (Llama 3.3 70B) · Tavily Search API · Vercel AI SDK
