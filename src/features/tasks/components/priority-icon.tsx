import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import type { TaskPriority } from "../domain";
import { PRIORITY_BARS, PRIORITY_COLOR, PRIORITY_LABEL } from "./task-meta";

const BARS = [
  { x: 1.5, height: 4 },
  { x: 6, height: 7 },
  { x: 10.5, height: 10 },
];

/** Three signal bars; the number of filled bars encodes the priority. */
export function PriorityIcon({ priority, className }: { priority: TaskPriority; className?: string }) {
  const filled = PRIORITY_BARS[priority];

  return (
    <svg viewBox="0 0 14 14" aria-hidden className={cn("size-3.5 shrink-0", PRIORITY_COLOR[priority], className)}>
      {BARS.map((bar, i) => (
        <rect
          key={bar.x}
          x={bar.x}
          y={12 - bar.height}
          width="2.5"
          height={bar.height}
          rx="0.75"
          fill="currentColor"
          opacity={i < filled ? 1 : 0.25}
        />
      ))}
    </svg>
  );
}

/** Pill with the bars glyph and the label (task cards). */
export function PriorityBadge({ priority, className }: { priority: TaskPriority; className?: string }) {
  return (
    <Badge variant="outline" className={cn("gap-1.5 text-muted-foreground", className)}>
      <PriorityIcon priority={priority} />
      {PRIORITY_LABEL[priority]}
    </Badge>
  );
}
