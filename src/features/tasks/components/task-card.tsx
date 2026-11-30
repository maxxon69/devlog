"use client";

import { RelativeTime } from "@/components/common/relative-time";
import { cn } from "@/lib/utils";

import type { TaskStatus } from "../domain";
import type { TaskListItem } from "../schemas";
import { PriorityBadge } from "./priority-icon";
import { StatusSelect } from "./status-select";
import { SubtaskProgress } from "./subtask-progress";

type Props = {
  task: TaskListItem;
  onOpen: (id: number) => void;
  onStatusChange: (id: number, status: TaskStatus) => void;
};

export function TaskCard({ task, onOpen, onStatusChange }: Props) {
  const isDone = task.status === "done";

  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`Open task: ${task.title}`}
      onClick={() => onOpen(task.id)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(task.id);
        }
      }}
      className="group cursor-pointer rounded-lg border bg-card px-4 py-3 text-left transition-colors outline-none hover:border-white/[0.12] hover:bg-accent/60 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
    >
      <h3 className={cn("text-sm font-medium leading-snug", isDone && "text-muted-foreground line-through")}>
        {task.title}
      </h3>

      {task.description && (
        <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">{task.description}</p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
        {/* Inline status change must not open the Sheet. */}
        <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <StatusSelect
            size="sm"
            value={task.status}
            onChange={(status) => onStatusChange(task.id, status)}
          />
        </div>
        <PriorityBadge priority={task.priority} />
        <RelativeTime date={task.createdAt} className="text-xs text-subtle-foreground" />

        {task.subtaskCount > 0 && (
          <SubtaskProgress done={task.subtaskDoneCount} total={task.subtaskCount} className="ml-auto" />
        )}
      </div>
    </article>
  );
}
