import type { Verdict } from "@/lib/types";
import { CheckIcon, QuestionIcon, XIcon } from "./Icons";

const STYLES: Record<Verdict, { cls: string; Icon: typeof CheckIcon }> = {
  Supported: { cls: "bg-accent text-accent-fg border-accent", Icon: CheckIcon },
  Refuted: { cls: "bg-transparent text-ink border-ink", Icon: XIcon },
  "Need More Info": { cls: "bg-canvas text-subtle border-line", Icon: QuestionIcon },
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const { cls, Icon } = STYLES[verdict];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${cls}`}
    >
      <Icon className="h-3 w-3" strokeWidth={3} />
      {verdict}
    </span>
  );
}
