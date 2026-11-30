"use client";

import { ChevronRightIcon, Loader2Icon, PlusIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { TITLE_MAX } from "../domain";
import type { Task, TaskWithSubtasks } from "../schemas";
import { useCreateTask } from "../client/hooks";
import { PriorityIcon } from "./priority-icon";
import { StatusIcon } from "./status-icon";
import { PRIORITY_LABEL, STATUS_LABEL } from "./task-meta";

/** Renders extra tools for a top-level task's Subtasks section (filled by other features). */
export type SubtaskToolsSlot = (task: TaskWithSubtasks) => ReactNode;

type Props = {
  parentId: number;
  subtasks: Task[];
  onOpenSubtask: (id: number) => void;
  /** Extra tools shown under the quick-add field (e.g. AI decomposition). */
  tools?: ReactNode;
};

export function SubtaskSection({ parentId, subtasks, onOpenSubtask, tools }: Props) {
  const [title, setTitle] = useState("");
  const createTask = useCreateTask();
  const done = subtasks.filter((s) => s.status === "done").length;

  function addSubtask() {
    const trimmed = title.trim();
    if (!trimmed || createTask.isPending) return;
    createTask.mutate(
      { title: trimmed, parentId },
      {
        onSuccess: () => setTitle(""),
        onError: (error) => toast.error(`Could not add subtask: ${error.message}`),
      },
    );
  }

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Subtasks</h3>
        {subtasks.length > 0 && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {done}/{subtasks.length} done
          </span>
        )}
      </div>

      {subtasks.length > 0 && (
        <ul className="flex flex-col divide-y overflow-hidden rounded-md border bg-card">
          {subtasks.map((subtask) => (
            <li key={subtask.id}>
              <button
                type="button"
                onClick={() => onOpenSubtask(subtask.id)}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] transition-colors hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:outline-none"
              >
                <StatusIcon status={subtask.status} />
                <span className="sr-only">{STATUS_LABEL[subtask.status]}</span>
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate",
                    subtask.status === "done" && "text-muted-foreground line-through",
                  )}
                >
                  {subtask.title}
                </span>
                <PriorityIcon priority={subtask.priority} />
                <span className="sr-only">{PRIORITY_LABEL[subtask.priority]} priority</span>
                <ChevronRightIcon className="size-4 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="relative">
        <PlusIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addSubtask();
            }
          }}
          maxLength={TITLE_MAX}
          placeholder="Add subtask"
          aria-label="New subtask title"
          className="pl-8"
          disabled={createTask.isPending}
        />
        {createTask.isPending && (
          <Loader2Icon className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
        )}
      </div>

      {tools}
    </section>
  );
}
