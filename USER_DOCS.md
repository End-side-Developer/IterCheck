# IterCheck — User Documentation & Technical Guide

Welcome to **IterCheck**, an AI-powered iterative fact-checking system engineered to analyze news articles, extract testable claims, search the live web for authoritative evidence, and provide transparent credibility ratings with traceable sources.

---

## 1. Executive Summary & Core Value

In an era of viral misinformation, single-shot LLM queries suffer from:
1. **Hallucinations** — inventing convincing yet false narratives.
2. **Knowledge Cutoffs** — inability to verify recent breaking news.
3. **Black-box reasoning** — asserting claims are true or false without verifiable citations.

**IterCheck** eliminates these pitfalls through an **iterative multi-agent pipeline**:
- **Direct Article Link Ingestion**: Paste article links directly; IterCheck verifies link availability, extracts the article body via Tavily Extract (with direct fetch fallback), and checks the story's authenticity without manual copying.
- **Atomic Claim Decomposition**: Breaks complex articles down into individual, testable statements.
- **Dynamic Search Query Formulation**: Converts statements into targeted search queries.
- **Iterative Live Web Retrieval**: Queries the live web (via Tavily) and evaluates whether gathered evidence is sufficient; if not, it automatically pivots queries and searches again.
- **Objective Multi-Source Verification**: Calibrates claim truthfulness against verified sources with explicit confidence levels.
- **Overall Credibility Scoring**: Aggregates claim verdicts into a weighted score and visual dashboard.
- **Private Device-Level History**: Stores check history seamlessly in Cloud Firestore without requiring user sign-in.

---

## 2. System Architecture & Working Flow Graphs

### 2.1 High-Level End-to-End Workflow

The following diagram illustrates the complete user lifecycle from pasting an article or link to viewing the verified verdict breakdown:

```mermaid
flowchart TD
    classDef client fill:#3b82f6,stroke:#1d4ed8,color:#fff
    classDef server fill:#10b981,stroke:#047857,color:#fff
    classDef ai fill:#8b5cf6,stroke:#6d28d9,color:#fff
    classDef ext fill:#f59e0b,stroke:#d97706,color:#fff
    classDef db fill:#ec4899,stroke:#be185d,color:#fff

    User(["👤 User"]):::client
    UI["🖥️ Next.js Web Dashboard"]:::client
    API["⚡ Next.js API Route<br/><code>/api/check</code>"]:::server
    LinkCheck["🔗 Link Verifier & Extractor<br/>(Tavily / Direct Fetch)"]:::ext
    Decompose["🧩 Claim Decomposition<br/>(Groq LPU)"]:::ai
    IterLoop{"🔄 Evidence Sufficient?<br/>(Max 3 iterations)"}:::ai
    Search["🌐 Tavily Web Search<br/>(Live Web Index)"]:::ext
    Verify["⚖️ Claim Verification & Reasoning<br/>(Groq LPU)"]:::ai
    Score["📊 Credibility Aggregator<br/>(Weighted Formula)"]:::server
    Firestore[("🔥 Cloud Firestore<br/>(Check History)")]:::db

    User -->|1. Pastes article text or link & clicks 'Check'| UI
    UI -->|2. POST request /api/check| API
    API -->|3. SSE Stream Started| UI
    API -->|4. If URL: verify link & extract content| LinkCheck
    LinkCheck -->|Extracted article text| Decompose
    API -->|If text: send directly| Decompose
    Decompose -->|5. Emits atomic claims| API
    API -.->|SSE: claims_decomposed| UI

    subgraph PerClaim ["Per-Claim Iterative Verification Loop"]
        API -->|6. Start Claim| IterLoop
        IterLoop -->|Generate Query| Search
        Search -->|Return Top 5 Results| IterLoop
        IterLoop -->|Evaluate Sufficiency| IterLoop
        IterLoop -->|Sufficient or Max Iterations reached| Verify
    end

    Verify -->|7. Verdict + Confidence + Sources| API
    API -.->|SSE: claim_result| UI
    API -->|8. Aggregate verdicts| Score
    Score -->|9. Final CheckResult| API
    API -.->|SSE: done event| UI
    UI -->|10. Auto-save result with deviceId| Firestore
    UI -->|11. Interactive Results Rendered| User
```

---

### 2.2 Deep Dive: Iterative Evidence Retrieval Loop (M2)

Unlike naive search tools that perform a single query and accept whatever appears, IterCheck employs an **autonomous retrieval agent** that re-evaluates evidence quality in real-time:

```mermaid
sequenceDiagram
    autonumber
    participant Pipeline as Orchestrator (/api/check)
    participant LLM as Groq Inference Engine
    participant Tavily as Tavily Search Engine
    participant Client as User Frontend (SSE)

    Pipeline->>Client: Send event: claim_start(claimId)
    
    loop Up to 3 Iterations
        Pipeline->>LLM: generateQuery(claim, previousQueriesTried)
        LLM-->>Pipeline: Return optimized query string
        Pipeline->>Client: Send event: claim_query(claimId, query, iteration)
        
        Pipeline->>Tavily: searchWeb(query, maxResults=5)
        Tavily-->>Pipeline: Return web sources (titles, URLs, snippets, dates)
        
        Pipeline->>Pipeline: Deduplicate & merge with existing sources
        
        Pipeline->>LLM: evaluateEvidence(claim, mergedSources)
        LLM-->>Pipeline: Sufficient? (true / false + reasoning)
        
        alt Evidence is Sufficient
            Note over Pipeline: Evidence is conclusive — break loop early
        else Evidence is Insufficient & Iteration < 3
            Note over Pipeline: Reformulate query with different angle / keywords
        end
    end

    Pipeline->>LLM: verifyClaim(claim, finalEvidence)
    LLM-->>Pipeline: Verdict (Supported/Refuted/Need More Info) + Confidence + Reasoning
    Pipeline->>Client: Send event: claim_result(result)
```

---

### 2.3 Real-time Server-Sent Events (SSE) Protocol

IterCheck streams updates to the browser using HTTP Server-Sent Events (`text/event-stream`), keeping the user informed at every millisecond:

```mermaid
stateDiagram-v2
    [*] --> status: "Decomposing article into claims..."
    status --> claims_decomposed: Emits list of extracted claims [c1, c2, c3...]
    
    state "Claim Processing Loop" as ProcessLoop {
        claims_decomposed --> claim_start: Processing claim c1
        claim_start --> claim_query: Emits current search query & iteration
        claim_query --> claim_result: Emits verdict, confidence %, sources
        claim_result --> claim_start: Move to claim c2...
    }
    
    claim_result --> done: All claims processed; emits overall score & CheckResult
    claim_result --> error: Fatal configuration or network issue
    done --> [*]
    error --> [*]
```

---

## 3. Technology Stack Breakdown

| Layer | Technology | Version | Purpose & Rationale |
| :--- | :--- | :--- | :--- |
| **Framework** | **Next.js** (App Router) | `16.3.6` | Full-stack React framework providing edge-ready API routes, Server-Sent Events (SSE) streaming, optimal bundle splitting, and zero-config deployment on Vercel. |
| **UI Library** | **React** | `19.2.8` | Latest React version utilizing concurrent rendering, server components, and responsive state synchronization. |
| **Styling & Design** | **Tailwind CSS** | `v4` | High-performance atomic styling via `@tailwindcss/postcss`. Implements semantic CSS variables for instant dark/light theme switching (`canvas`, `surface`, `line`, `ink`, `accent`). |
| **Language** | **TypeScript** | `5.x` | Strict type safety across the entire application, guaranteeing shared interface contracts (`Claim`, `EvidenceSource`, `CheckResult`, `ProgressEvent`). |
| **AI SDK** | **Vercel AI SDK** | `7.0.116` | Unified, streaming-first AI integration library (`ai`) standardizing LLM completions, structured outputs, and prompt management. |
| **LLM Provider** | **@ai-sdk/groq** | `4.0.50` | Official Groq provider for Vercel AI SDK. Leverages Groq’s LPU (Language Processing Unit) architecture for ultra-low latency inference (hundreds of tokens per second). |
| **AI Models** | **GPT-OSS-120B / Llama 3.3 70B** | — | High-performance open-weights models optimized for nuanced instruction following, entity extraction, claim validation, and strict JSON schema generation. |
| **Live Web Search** | **Tavily Search API** | REST API | Search engine specifically tailored for autonomous AI agents. Returns rich, pre-parsed textual snippets and publication dates stripped of ad noise and web scraping bloat. |
| **Data Validation** | **Zod** | `^4.6.5` | Strict schema validation ensuring every LLM response strictly satisfies typed objects (`claimsSchema`, `queryGenSchema`, `evaluationSchema`, `verdictSchema`). |
| **Database** | **Google Cloud Firestore** | `12.19.0` (Firebase SDK) | Serverless NoSQL document store used to persist fact-check history (`itercheck-47485`). Scoped anonymously by browser device ID without requiring user authentication. |
| **Icons & Visuals** | **Custom SVG Components** | — | Hand-crafted SVG icons (`CheckIcon`, `SpinnerIcon`, `HistoryIcon`, `TrashIcon`, `ExternalIcon`, `ChevronIcon`, `ThemeToggle`) with zero extra bundle weight. |

---

## 4. Key Architectural Modules & Pipeline Logic

### Module 1: Claim Decomposition (`lib/pipeline/decompose.ts`)
- **Input**: Raw text (min. 40 characters, up to 100,000 characters).
- **Function**: Instructs the model to parse the news article and extract atomic, independently checkable facts (max 12 claims).
- **Strict Guidelines**:
  - Eliminates subjective opinions, editorial remarks, rhetorical questions, and speculative predictions.
  - Resolves ambiguous pronouns into explicit entity names (e.g., *"He signed the bill"* $\rightarrow$ *"President Biden signed the CHIPS Act"*).
  - Normalizes compound sentences into discrete units of truth.

### Module 2: Iterative Evidence Retrieval (`lib/pipeline/retrieve.ts` & `search.ts`)
- **Iterative Search Loop (up to 3 attempts per claim)**:
  1. **Query Generation**: Generates clean keywords targeting named entities, locations, dates, and core actions.
  2. **Query Reformulation**: If iteration 1 returns inadequate information, iteration 2 feeds back the previous query and asks the LLM to approach the claim from an alternative angle (e.g., broadening terms, searching official registries, or using specific agency names).
  3. **Evidence Merging**: Aggregates up to 8 unique, deduplicated URLs per claim.
  4. **Sufficiency Judgement**: LLM evaluates whether the collected snippets are sufficient, fresh, and relevant.

### Module 3: Claim Verification & Verdicts (`lib/pipeline/verify.ts`)
- **Input**: The atomic claim + merged evidence snippets (with title, URL, published date).
- **Output Verdicts**:
  - **Supported**: Strong, verifiable evidence directly confirms the claim.
  - **Refuted**: Authoritative evidence directly contradicts the claim.
  - **Need More Info**: Inconclusive, ambiguous, conflicting, or unavailable evidence.
- **Calibrated Confidence**: Outputs a confidence percentage between `0%` and `100%`.
- **Reasoning**: Plain-text breakdown explicitly referencing numbered source citations (e.g., `[1]`, `[2]`).

### Module 4: Overall Credibility Scoring Formula (`lib/pipeline/score.ts`)
The aggregate score calculates a weighted index from $0$ to $100$:

$$\text{Points}_i = \begin{cases} \frac{\text{Confidence}_i}{100} & \text{if Verdict is Supported} \\ 1 - \frac{\text{Confidence}_i}{100} & \text{if Verdict is Refuted} \\ 0.5 & \text{if Verdict is Need More Info} \end{cases}$$

$$\text{Overall Score} = \text{round}\left( \frac{\sum_{i=1}^{N} \text{Points}_i}{N} \times 100 \right)$$

#### Credibility Labels:
- **85 – 100**: **Likely True** *(High truth-density across all extracted claims)*
- **60 – 84**: **Likely Partially True** *(Majority supported, minor discrepancies or unverified elements)*
- **35 – 59**: **Mixed / Uncertain** *(Conflicting reports, heavy ambiguity, or equal split of supported/refuted claims)*
- **0 – 34**: **Likely False** *(Core claims refuted by live sources)*

---

## 5. Resilience & Production Features

### 5.1 Free-Tier API Key Rotation (`lib/pipeline/key-rotation.ts`)
To prevent interruptions caused by free-tier API rate limits during demos or high usage:
- Supports multiple keys: `GROQ_API_KEY`, `GROQ_API_KEY_2`, `GROQ_API_KEY_3`, and `TAVILY_API_KEY_*`.
- Rotates keys round-robin across pipeline invocations.
- Each retry attempt automatically draws the next key to bypass transient 429 rate limits.

### 5.2 Exponential Backoff & Smart Retries (`lib/pipeline/retry.ts`)
- Automatically retries transient network interruptions (`ECONNRESET`, `ETIMEDOUT`, socket timeouts) and HTTP `429` / `5xx` errors.
- Respects `Retry-After` HTTP response headers.
- Employs jittered exponential backoff to avoid thundering-herd problems.

### 5.3 Error Classification & Graceful Degradation (`lib/pipeline/errors.ts`)
- **Fatal Errors**: Missing API keys or invalid credentials halt execution immediately with friendly guidance.
- **Non-Fatal Errors**: If a single search query fails after retries, that specific claim degrades gracefully to `"Need More Info"` without terminating the entire article check.

### 5.4 Privacy-Friendly Firestore History (`lib/storage.ts`)
- Generates a persistent browser UUID (`itercheck.deviceId`) stored in `window.localStorage`.
- Queries Firestore collection `checks` filtered by `deviceId == userDeviceId`, ordered by `createdAt desc` (max 25 entries).
- Enforces strict Firestore Security Rules (`firestore.rules`):
  - Document size capped at 100 KB.
  - Max 50 claims per check.
  - Disallows arbitrary updates; permits user deletion.
  - No personal email, password, or login required.

---

## 6. User Guide: How to Use IterCheck

### Step 1: Input an Article
1. Navigate to the IterCheck homepage (`http://localhost:3000` or production URL).
2. Paste any news excerpt, article body, or press release into the input box (minimum 40 characters).
3. Click **Check article** or press `Cmd + Enter` / `Ctrl + Enter`.

### Step 2: Watch Real-Time Verification
1. **Extraction phase**: Watch the pipeline break down your article into listed claims.
2. **Search phase**: See real-time spinner indicators and live query terms being tested on the live web.
3. **Progress meter**: Track the completed verification count in real time (e.g., `4/6 verified`).

### Step 3: Interpret Results
1. **Credibility Gauge**: View the circular score meter and rating (`Likely True`, `Likely Partially True`, `Mixed / Uncertain`, `Likely False`).
2. **Verdict Breakdown Bar**: Colored visual bar showing the ratio of Supported, Refuted, and Unclear claims.
3. **Claim Cards**:
   - Click any claim card to expand its details.
   - **Reasoning**: Read the AI rationale explaining why the claim was accepted or rejected.
   - **Sources**: Click live external links to view original publications, domains, and dates.
   - **Searches Tried**: Inspect all search queries formulated by the agent to verify the pipeline's thoroughness.

### Step 4: Manage History & Themes
- **History Drawer**: Access past checks in the sidebar (desktop) or slide-over drawer (mobile). Filter by credibility bands (*All*, *Credible*, *Mixed*, *Doubtful*), search past text, or delete old records.
- **Dark/Light Mode**: Toggle system/dark/light themes via the header theme button.
- **New Check**: Click **+ New check** to reset the input and analyze another article.

---

## 7. Project File Structure Reference

```
IterCheck/
├── app/
│   ├── api/
│   │   └── check/
│   │       └── route.ts         # SSE streaming pipeline orchestrator
│   ├── globals.css              # Design tokens, theme colors & animations
│   ├── layout.tsx               # Root layout with font imports & metadata
│   └── page.tsx                 # Main client application UI & state engine
├── components/
│   ├── ClaimCard.tsx            # Expandable card displaying reasoning & sources
│   ├── HistoryPanel.tsx         # Sidebar/drawer for filtering & recalling checks
│   ├── Icons.tsx                # Lightweight SVG icons
│   ├── ResultView.tsx           # Credibility score, breakdown bar & claim list
│   ├── ScoreGauge.tsx           # Radial gauge visualizer for overall credibility
│   ├── ThemeToggle.tsx          # Dark/Light mode theme switch
│   └── VerdictBadge.tsx         # Color-coded pill badge for claim verdict
├── lib/
│   ├── errors.ts                # Error classification & user-safe error messages
│   ├── firebase.ts              # Firebase app & Firestore initialization
│   ├── format.ts                # Date formatting, domain extraction & helpers
│   ├── logger.ts                # Structured server logging utility
│   ├── storage.ts               # Local deviceId generation & Firestore CRUD
│   ├── types.ts                 # TypeScript interfaces & SSE event definitions
│   └── pipeline/
│       ├── decompose.ts         # M1: Atomic claim decomposition prompt
│       ├── extract-url.ts       # Link verification & article extractor (Tavily/Direct Fetch)
│       ├── groq.ts              # Groq client instantiation & fast model selection
│       ├── key-rotation.ts      # Multi-key round-robin rotator
│       ├── retrieve.ts          # M2: Iterative search & sufficiency loop
│       ├── retry.ts             # Exponential backoff retry engine
│       ├── score.ts             # M4: Credibility scoring algorithm
│       ├── search.ts            # Tavily Search API wrapper
│       └── verify.ts            # M3: Claim verification & reasoning prompt
├── firestore.rules              # Firestore security rules
├── firestore.indexes.json       # Composite indexes for history queries
├── package.json                 # Project dependencies & scripts
└── README.md                    # Quickstart guide
```
