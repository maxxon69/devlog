import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import type { TaskPriority } from "../domain";
import { PRIORITY_BADGE, PRIORITY_LABEL } from "./task-meta";

export function PriorityBadge({ priority, className }: { priority: TaskPriority; className?: string }) {
  return (
    <Badge variant="secondary" className={cn(PRIORITY_BADGE[priority], className)}>
      {PRIORITY_LABEL[priority]}
    </Badge>
  );
}
