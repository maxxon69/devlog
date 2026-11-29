"use client";

import { AlertCircleIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { TaskStatus } from "../domain";
import type { TaskListItem } from "../schemas";
import { TaskCard } from "./task-card";
import { TaskListSkeleton } from "./task-card-skeleton";
import { TaskEmptyState } from "./task-empty-state";

type Props = {
  tasks: TaskListItem[] | undefined;
  isPending: boolean;
  isRefetching: boolean;
  error: Error | null;
  onRetry: () => void;
  statusFilter: TaskStatus | undefined;
  onShowAll: () => void;
  onCreate: () => void;
  onOpen: (id: number) => void;
  onStatusChange: (id: number, status: TaskStatus) => void;
};

export function TaskList({
  tasks,
  isPending,
  isRefetching,
  error,
  onRetry,
  statusFilter,
  onShowAll,
  onCreate,
  onOpen,
  onStatusChange,
}: Props) {
  if (isPending) return <TaskListSkeleton />;

  if (error && !tasks) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-10 text-center">
        <AlertCircleIcon className="size-6 text-destructive" />
        <p className="mt-3 font-medium">Couldn&apos;t load tasks</p>
        <p className="mt-1 text-sm text-muted-foreground">{error.message}</p>
        <Button variant="outline" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }

  if (!tasks?.length) {
    return statusFilter ? (
      <TaskEmptyState kind="no-matches" status={statusFilter} onShowAll={onShowAll} />
    ) : (
      <TaskEmptyState kind="no-tasks" onCreate={onCreate} />
    );
  }

  return (
    <ul
      aria-busy={isRefetching}
      className={cn("flex flex-col gap-3 transition-opacity", isRefetching && "opacity-60")}
    >
      {tasks.map((task) => (
        <li key={task.id}>
          <TaskCard task={task} onOpen={onOpen} onStatusChange={onStatusChange} />
        </li>
      ))}
    </ul>
  );
}
