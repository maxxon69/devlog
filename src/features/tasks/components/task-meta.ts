import type { TaskPriority, TaskStatus } from "../domain";

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  "in-progress": "In progress",
  done: "Done",
};

/** Small colored dot next to a status. */
export const STATUS_DOT: Record<TaskStatus, string> = {
  todo: "bg-muted-foreground/50",
  "in-progress": "bg-sky-500",
  done: "bg-emerald-500",
};

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export const PRIORITY_BADGE: Record<TaskPriority, string> = {
  low: "bg-muted text-muted-foreground",
  medium: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  high: "bg-red-500/15 text-red-700 dark:text-red-400",
};
