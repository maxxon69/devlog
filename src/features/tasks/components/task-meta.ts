import type { TaskPriority, TaskStatus } from "../domain";

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  "in-progress": "In progress",
  done: "Done",
};

/** Status color tokens (docs/DESIGN.md › Task semantics). */
export const STATUS_COLOR: Record<TaskStatus, string> = {
  todo: "text-status-todo",
  "in-progress": "text-status-progress",
  done: "text-status-done",
};

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

/** Priority color tokens (docs/DESIGN.md › Task semantics). */
export const PRIORITY_COLOR: Record<TaskPriority, string> = {
  low: "text-priority-low",
  medium: "text-priority-medium",
  high: "text-priority-high",
};

/** How many of the three priority bars are filled. */
export const PRIORITY_BARS: Record<TaskPriority, 1 | 2 | 3> = {
  low: 1,
  medium: 2,
  high: 3,
};
