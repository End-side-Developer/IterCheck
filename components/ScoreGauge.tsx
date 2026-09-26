function colorFor(score: number): string {
  if (score >= 85) return "#16a34a"; // green-600
  if (score >= 60) return "#65a30d"; // lime-600
  if (score >= 35) return "#d97706"; // amber-600
  return "#dc2626"; // red-600
}

export function ScoreGauge({ score, label }: { score: number; label: string }) {
  const radius = 70;
  const circumference = Math.PI * radius; // half circle
  const offset = circumference * (1 - score / 100);
  const color = colorFor(score);

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width="180" height="100" viewBox="0 0 180 100" role="img" aria-label={`Credibility score ${score} percent`}>
        <path
          d="M 20 90 A 70 70 0 0 1 160 90"
          fill="none"
          stroke="var(--gauge-track)"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M 20 90 A 70 70 0 0 1 160 90"
          fill="none"
          stroke={color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.6s ease" }}
        />
        <text
          x="90"
          y="78"
          textAnchor="middle"
          fontSize="28"
          fontWeight="700"
          fill="var(--foreground)"
        >
          {score}%
        </text>
      </svg>
      <span className="text-sm font-medium" style={{ color }}>
        {label}
      </span>
    </div>
  );
}
