import { cn } from "@/lib/utils";

type Props = {
  value: number;
  max: number;
  className?: string;
};

/** Thin decorative progress track; pair it with a text label for screen readers. */
export function ProgressBar({ value, max, className }: Props) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;

  return (
    <div aria-hidden className={cn("h-1 w-12 overflow-hidden rounded-full bg-secondary", className)}>
      <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
    </div>
  );
}
