export function ScoreGauge({ score, label }: { score: number; label: string }) {
  const radius = 70;
  const circumference = Math.PI * radius;
  const offset = circumference * (1 - score / 100);

  return (
    <div className="flex flex-col items-center">
      <svg width="200" height="112" viewBox="0 0 180 100" role="img" aria-label={`Credibility score ${score} percent, ${label}`}>
        <path d="M 20 90 A 70 70 0 0 1 160 90" fill="none" stroke="var(--line)" strokeWidth="12" strokeLinecap="round" />
        <path
          d="M 20 90 A 70 70 0 0 1 160 90"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.8s ease" }}
        />
        <text x="90" y="82" textAnchor="middle" fontSize="34" fontWeight="700" fill="var(--ink)">
          {score}
          <tspan fontSize="16" fill="var(--subtle)">%</tspan>
        </text>
      </svg>
      <span className="-mt-1 text-sm font-semibold">{label}</span>
    </div>
  );
}
