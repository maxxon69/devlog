import "server-only";

import type { TaskRow } from "@/db/schema";

import {
  assertCanBeParent,
  assertDescriptionAllowed,
  completedAtAfter,
  DomainError,
  NotFoundError,
} from "../domain";
import {
  createTaskSchema,
  listTasksQuerySchema,
  type Task,
  type TaskListItem,
  type TaskWithSubtasks,
  taskIdSchema,
  updateTaskSchema,
} from "../schemas";
import { tasksRepository as repo } from "./repository";

/**
 * Task use cases for route handlers and agent tools. Every method validates
 * its own input with zod, so callers can pass raw (unknown) data.
 * Throws ZodError, DomainError or NotFoundError.
 */
export const tasksService = {
  list(rawQuery: unknown = {}): TaskListItem[] {
    const query = listTasksQuerySchema.parse(rawQuery);
    return repo.listTopLevel(query).map((row) => ({
      ...toTask(row),
      subtaskCount: Number(row.subtaskCount),
      subtaskDoneCount: Number(row.subtaskDoneCount),
    }));
  },

  get(rawId: unknown): TaskWithSubtasks {
    const task = findOrThrow(taskIdSchema.parse(rawId));
    return { ...toTask(task), subtasks: repo.listSubtasks(task.id).map(toTask) };
  },

  create(rawInput: unknown): Task {
    const input = createTaskSchema.parse(rawInput);
    const parentId = input.parentId ?? null;

    if (parentId !== null) {
      const parent = repo.findById(parentId);
      if (!parent) throw new DomainError("Parent task not found", "parentId");
      assertCanBeParent(parent);
    }

    const now = new Date();
    const row = repo.insert({
      ...input,
      parentId,
      createdAt: now,
      updatedAt: now,
      completedAt: input.status === "done" ? now : null,
    });
    return toTask(row);
  },

  update(rawId: unknown, rawPatch: unknown): Task {
    const current = findOrThrow(taskIdSchema.parse(rawId));
    const patch = updateTaskSchema.parse(rawPatch);

    if (patch.description !== undefined) {
      assertDescriptionAllowed(current.parentId !== null, patch.description);
    }

    const now = new Date();
    const row = repo.update(current.id, {
      ...patch,
      updatedAt: now,
      ...(patch.status !== undefined && {
        completedAt: completedAtAfter(current, patch.status, now),
      }),
    });
    if (!row) throw new NotFoundError("Task not found");
    return toTask(row);
  },

  /** Returns how many subtasks were deleted together with the task. */
  delete(rawId: unknown): { deletedSubtasks: number } {
    const task = findOrThrow(taskIdSchema.parse(rawId));
    const deletedSubtasks = repo.countSubtasks(task.id);
    repo.delete(task.id);
    return { deletedSubtasks };
  },
};

function findOrThrow(id: number): TaskRow {
  const task = repo.findById(id);
  if (!task) throw new NotFoundError("Task not found");
  return task;
}

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    parentId: row.parentId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}
