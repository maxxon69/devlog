"use client";

import { AlertCircleIcon } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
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
      <EmptyState icon={AlertCircleIcon} tone="destructive" title="Couldn't load tasks" description={error.message}>
        <Button variant="outline" onClick={onRetry}>
          Try again
        </Button>
      </EmptyState>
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
      className={cn("flex flex-col gap-2 transition-opacity", isRefetching && "opacity-60")}
    >
      {tasks.map((task) => (
        <li key={task.id}>
          <TaskCard task={task} onOpen={onOpen} onStatusChange={onStatusChange} />
        </li>
      ))}
    </ul>
  );
}
