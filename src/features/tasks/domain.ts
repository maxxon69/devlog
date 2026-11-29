/**
 * Pure task rules. No DB, no React — used by the service, the UI and agents,
 * and covered by unit tests.
 */

export const TASK_STATUSES = ["todo", "in-progress", "done"] as const;
export const TASK_PRIORITIES = ["low", "medium", "high"] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 5000;

/** A rule was violated by valid-looking input (maps to HTTP 400). */
export class DomainError extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = "DomainError";
  }
}

/** The requested task does not exist (maps to HTTP 404). */
export class NotFoundError extends Error {
  constructor(message = "Task not found") {
    super(message);
    this.name = "NotFoundError";
  }
}

/**
 * Returns the `completedAt` value after a status change: set when the task
 * becomes done, kept while it stays done, cleared when it leaves done.
 */
export function completedAtAfter(
  current: { status: TaskStatus; completedAt: Date | null },
  nextStatus: TaskStatus,
  now: Date,
): Date | null {
  if (nextStatus !== "done") return null;
  if (current.status === "done" && current.completedAt) return current.completedAt;
  return now;
}

/** Only one level of nesting: a subtask cannot be a parent. */
export function assertCanBeParent(parent: { parentId: number | null }): void {
  if (parent.parentId !== null) {
    throw new DomainError("Subtasks cannot have their own subtasks", "parentId");
  }
}

/** Description is required for top-level tasks and optional for subtasks. */
export function assertDescriptionAllowed(isSubtask: boolean, description: string): void {
  if (!isSubtask && description.trim().length === 0) {
    throw new DomainError("Description is required", "description");
  }
}
