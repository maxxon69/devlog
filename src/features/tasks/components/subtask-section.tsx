"use client";

import { ChevronRightIcon, Loader2Icon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import type { Task } from "../schemas";
import { useCreateTask } from "../client/hooks";
import { PriorityBadge } from "./priority-badge";
import { StatusDot } from "./status-select";
import { STATUS_LABEL } from "./task-meta";

type Props = {
  parentId: number;
  subtasks: Task[];
  onOpenSubtask: (id: number) => void;
};

export function SubtaskSection({ parentId, subtasks, onOpenSubtask }: Props) {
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
        <h3 className="text-sm font-medium">Subtasks</h3>
        {subtasks.length > 0 && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {done}/{subtasks.length} done
          </span>
        )}
      </div>

      {subtasks.length > 0 && (
        <ul className="flex flex-col divide-y rounded-lg border">
          {subtasks.map((subtask) => (
            <li key={subtask.id}>
              <button
                type="button"
                onClick={() => onOpenSubtask(subtask.id)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none"
              >
                <StatusDot status={subtask.status} />
                <span className="sr-only">{STATUS_LABEL[subtask.status]}</span>
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate",
                    subtask.status === "done" && "text-muted-foreground line-through",
                  )}
                >
                  {subtask.title}
                </span>
                <PriorityBadge priority={subtask.priority} />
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
          maxLength={200}
          placeholder="Add subtask and press Enter"
          aria-label="New subtask title"
          className="pl-8"
          disabled={createTask.isPending}
        />
        {createTask.isPending && (
          <Loader2Icon className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
        )}
      </div>
    </section>
  );
}
