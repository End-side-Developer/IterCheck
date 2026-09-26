import type { ClaimResult } from "../types";

export function computeOverallScore(claims: ClaimResult[]): {
  score: number;
  label: string;
} {
  if (claims.length === 0) return { score: 0, label: "Unknown" };

  const points = claims.map((c) => {
    const weight = c.confidence / 100;
    if (c.verdict === "Supported") return weight;
    if (c.verdict === "Refuted") return 1 - weight;
    return 0.5;
  });

  const score = Math.round(
    (points.reduce((a, b) => a + b, 0) / points.length) * 100,
  );

  let label: string;
  if (score >= 85) label = "Likely True";
  else if (score >= 60) label = "Likely Partially True";
  else if (score >= 35) label = "Mixed / Uncertain";
  else label = "Likely False";

  return { score, label };
}
