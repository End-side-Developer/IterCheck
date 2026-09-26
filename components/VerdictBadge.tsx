import type { Verdict } from "@/lib/types";

const STYLES: Record<Verdict, string> = {
  Supported: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  Refuted: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  "Need More Info": "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${STYLES[verdict]}`}>
      {verdict}
    </span>
  );
}
