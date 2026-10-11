export type Verdict = "Supported" | "Refuted" | "Need More Info";

export interface Claim {
  id: string;
  text: string;
}

export interface EvidenceSource {
  title: string;
  url: string;
  snippet: string;
  publishedDate?: string;
}

export interface ClaimResult {
  claim: Claim;
  verdict: Verdict;
  confidence: number; // 0-100
  reasoning: string;
  sources: EvidenceSource[];
  searchQueries: string[]; // every query tried during iterative search
}

export interface CheckResult {
  id: string;
  createdAt: string;
  articleExcerpt: string;
  articleText: string;
  articleTitle?: string;
  articleUrl?: string;
  overallScore: number; // 0-100
  overallLabel: string;
  claims: ClaimResult[];
}

export type ProgressEvent =
  | { type: "status"; message: string }
  | { type: "claims_decomposed"; claims: Claim[] }
  | { type: "claim_start"; claimId: string }
  | { type: "claim_query"; claimId: string; query: string; iteration: number }
  | { type: "claim_result"; result: ClaimResult }
  | { type: "done"; result: CheckResult }
  | { type: "error"; message: string };
