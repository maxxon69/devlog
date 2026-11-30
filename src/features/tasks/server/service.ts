import "server-only";

import {
  assertCanAddSubtasks,
  assertCanBeParent,
  assertDescriptionAllowed,
  DomainError,
  completedAtAfter,
  keywordsFrom,
  NotFoundError,
} from "../domain";
import {
  createSubtasksSchema,
  loadDemoSchema,
  createTaskSchema,
  listTasksQuerySchema,
  type Task,
  type TaskListItem,
  type TaskWithSubtasks,
  taskIdSchema,
  updateTaskSchema,
} from "../schemas";
import { type TaskRow, tasksRepository as repo } from "./repository";

/**
 * Task use cases for route handlers and agent tools. Every method validates
 * its own input with zod, so callers can pass raw (unknown) data.
 * Throws ZodError, DomainError or NotFoundError.
 */
export const tasksService = {
  /**
   * Loads the demo tasks. Refuses to touch a non-empty board unless `reset`
   * is set, in which case every task (and its code brief) is replaced.
   */
  loadDemo(rawInput: unknown = {}): { inserted: number; replaced: number } {
    const { reset } = loadDemoSchema.parse(rawInput);
    const existing = repo.count();
    if (existing > 0 && !reset) {
      throw new DomainError(`The board already has ${existing} tasks. Confirm replacing them to load demo data.`);
    }
    return { inserted: repo.insertDemo(reset), replaced: reset ? existing : 0 };
  },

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
      if (!parent) throw new NotFoundError("Parent task not found");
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

  /**
   * Creates several subtasks under one parent in a single transaction
   * (used after the user confirms an agent decomposition).
   */
  createSubtasks(rawParentId: unknown, rawInput: unknown): Task[] {
    const parent = findOrThrow(taskIdSchema.parse(rawParentId));
    const { subtasks } = createSubtasksSchema.parse(rawInput);
    const existing = repo.listSubtasks(parent.id).map((s) => s.title);
    assertCanAddSubtasks(parent, subtasks.map((s) => s.title), existing);

    const now = new Date();
    const rows = repo.insertMany(
      subtasks.map((s) => ({
        ...s,
        status: "todo" as const,
        parentId: parent.id,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      })),
    );
    return rows.map(toTask);
  },

  /** Other tasks that share keywords with `query` (excludes the task and its subtasks). */
  findRelated(rawTaskId: unknown, query: string, limit = 5): Task[] {
    const task = findOrThrow(taskIdSchema.parse(rawTaskId));
    return repo.searchByKeywords(keywordsFrom(query), task.id, limit).map(toTask);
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
