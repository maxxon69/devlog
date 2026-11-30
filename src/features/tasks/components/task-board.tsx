"use client";

import { useState } from "react";

import { useTasks, useUpdateTaskStatus } from "../client/hooks";
import { useTaskFilters } from "../client/use-task-filters";
import type { SubtaskToolsSlot } from "./subtask-section";
import { TaskList } from "./task-list";
import { type SheetTarget, TaskSheet } from "./task-sheet";
import { TaskToolbar } from "./task-toolbar";

/**
 * Main screen: toolbar + task list + create/details Sheet.
 * `subtaskTools` renders extra tools (e.g. AI decomposition) in a top-level task's Subtasks section.
 */
export function TaskBoard({ subtaskTools }: { subtaskTools?: SubtaskToolsSlot } = {}) {
  const { filters, setFilters } = useTaskFilters();
  const tasksQuery = useTasks(filters);
  const updateStatus = useUpdateTaskStatus();
  const [sheet, setSheet] = useState<SheetTarget | null>(null);

  const openCreate = () => setSheet({ type: "create" });

  return (
    <div className="flex flex-col gap-4">
      <TaskToolbar filters={filters} onChange={setFilters} onCreate={openCreate} />

      <TaskList
        tasks={tasksQuery.data}
        isPending={tasksQuery.isPending}
        isRefetching={tasksQuery.isPlaceholderData}
        error={tasksQuery.error}
        onRetry={() => tasksQuery.refetch()}
        statusFilter={filters.status}
        onShowAll={() => setFilters({ status: undefined })}
        onCreate={openCreate}
        onOpen={(id) => setSheet({ type: "task", id })}
        onStatusChange={(id, status) => updateStatus.mutate({ id, status })}
      />

      <TaskSheet target={sheet} onTargetChange={setSheet} subtaskTools={subtaskTools} />
    </div>
  );
}
