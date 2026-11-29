"use client";

import { formatDistanceToNowStrict } from "date-fns";
import { ListChecksIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import type { TaskStatus } from "../domain";
import type { TaskListItem } from "../schemas";
import { PriorityBadge } from "./priority-badge";
import { StatusSelect } from "./status-select";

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
      className="group cursor-pointer rounded-xl border bg-card p-4 text-left transition-colors outline-none hover:border-foreground/20 hover:bg-accent/40 focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <h3 className={cn("font-medium leading-snug", isDone && "text-muted-foreground line-through")}>
        {task.title}
      </h3>

      {task.description && (
        <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{task.description}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {/* Inline status change must not open the Sheet. */}
        <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <StatusSelect
            size="sm"
            value={task.status}
            onChange={(status) => onStatusChange(task.id, status)}
          />
        </div>
        <PriorityBadge priority={task.priority} />
        <time dateTime={task.createdAt} className="text-xs text-muted-foreground" title={new Date(task.createdAt).toLocaleString()}>
          {formatDistanceToNowStrict(new Date(task.createdAt), { addSuffix: true })}
        </time>

        {task.subtaskCount > 0 && <SubtaskProgress done={task.subtaskDoneCount} total={task.subtaskCount} />}
      </div>
    </article>
  );
}

function SubtaskProgress({ done, total }: { done: number; total: number }) {
  return (
    <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground" title={`${done} of ${total} subtasks done`}>
      <ListChecksIcon className="size-3.5" />
      <span className="tabular-nums">
        {done}/{total} done
      </span>
      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(done / total) * 100}%` }} />
      </div>
    </div>
  );
}
