import { ListChecksIcon } from "lucide-react";

import { ProgressBar } from "@/components/common/progress-bar";
import { cn } from "@/lib/utils";

type Props = { done: number; total: number; className?: string };

/** "2/5 done" + thin bar. */
export function SubtaskProgress({ done, total, className }: Props) {
  return (
    <div
      className={cn("flex items-center gap-2 text-xs text-muted-foreground", className)}
      title={`${done} of ${total} subtasks done`}
    >
      <ListChecksIcon className="size-3.5" />
      <span className="tabular-nums">
        {done}/{total} done
      </span>
      <ProgressBar value={done} max={total} />
    </div>
  );
}
