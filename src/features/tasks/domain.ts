/**
 * Pure task rules. No DB, no React — used by the service, the UI and agents,
 * and covered by unit tests.
 */
import { DomainError } from "@/lib/errors";

export { DomainError, NotFoundError } from "@/lib/errors";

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

/** Most subtasks that can be created in one batch (agent decomposition). */
export const SUBTASK_BATCH_MAX = 8;

/** Title key for duplicate checks: case, punctuation and extra spaces are ignored. */
export function normalizeTitle(title: string): string {
  return title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Titles that repeat inside `titles` (`inBatch`, each reported once) or match
 * one of `existing` (`existing`), compared by `normalizeTitle`.
 */
export function findDuplicateTitles(
  titles: string[],
  existing: string[] = [],
): { inBatch: string[]; existing: string[] } {
  const existingKeys = new Set(existing.map(normalizeTitle));
  const seen = new Set<string>();
  const inBatch: string[] = [];
  const matchesExisting: string[] = [];
  for (const title of titles) {
    const key = normalizeTitle(title);
    if (existingKeys.has(key)) matchesExisting.push(title);
    else if (seen.has(key) && !inBatch.some((t) => normalizeTitle(t) === key)) inBatch.push(title);
    seen.add(key);
  }
  return { inBatch, existing: matchesExisting };
}

/**
 * Rules for creating a batch of subtasks: the parent is a top-level task that
 * is not done, 1–SUBTASK_BATCH_MAX items, and no duplicate titles inside the
 * batch or with the parent's existing subtasks.
 */
export function assertCanAddSubtasks(
  parent: { parentId: number | null; status: TaskStatus },
  titles: string[],
  existingSubtaskTitles: string[],
): void {
  assertCanBeParent(parent);
  if (parent.status === "done") {
    throw new DomainError("Cannot add subtasks to a done task", "parentId");
  }
  if (titles.length === 0 || titles.length > SUBTASK_BATCH_MAX) {
    throw new DomainError(`Add between 1 and ${SUBTASK_BATCH_MAX} subtasks at a time`, "subtasks");
  }
  const dups = findDuplicateTitles(titles, existingSubtaskTitles);
  if (dups.existing.length > 0) {
    throw new DomainError(`Subtask already exists: ${dups.existing.join(", ")}`, "subtasks");
  }
  if (dups.inBatch.length > 0) {
    throw new DomainError(`Duplicate subtask: ${dups.inBatch.join(", ")}`, "subtasks");
  }
}

/** Search keywords from free text: letter/digit words of 3+ characters, deduplicated, at most `max`. */
export function keywordsFrom(text: string, max = 8): string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  return [...new Set(words)].slice(0, max);
}
