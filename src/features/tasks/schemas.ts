/**
 * zod schemas and DTO types shared by the API, the client and agents.
 * Client-safe: no DB or server imports.
 */
import { z } from "zod";

import { DESCRIPTION_MAX, SUBTASK_BATCH_MAX, TASK_PRIORITIES, TASK_STATUSES, TITLE_MAX } from "./domain";

export const taskStatusSchema = z.enum(TASK_STATUSES);
export const taskPrioritySchema = z.enum(TASK_PRIORITIES);

const titleSchema = z
  .string()
  .trim()
  .min(1, "Title is required")
  .max(TITLE_MAX, `Title must be at most ${TITLE_MAX} characters`);

const descriptionSchema = z
  .string()
  .trim()
  .max(DESCRIPTION_MAX, `Description must be at most ${DESCRIPTION_MAX} characters`);

export const createTaskSchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema.default(""),
    status: taskStatusSchema.default("todo"),
    priority: taskPrioritySchema.default("medium"),
    parentId: z.number().int().positive().nullish(),
  })
  .superRefine((value, ctx) => {
    if (value.parentId == null && value.description.length === 0) {
      ctx.addIssue({ code: "custom", path: ["description"], message: "Description is required" });
    }
  });

/** PATCH body: any subset of editable fields (moving a task to another parent is not supported). */
export const updateTaskSchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema,
    status: taskStatusSchema,
    priority: taskPrioritySchema,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");

/** POST /api/tasks/[id]/subtasks: create several subtasks at once (agent decomposition). */
export const createSubtasksSchema = z.object({
  subtasks: z
    .array(
      z.object({
        title: titleSchema,
        description: descriptionSchema.default(""),
        priority: taskPrioritySchema.default("medium"),
      }),
    )
    .min(1, "Select at least one subtask")
    .max(SUBTASK_BATCH_MAX, `Add at most ${SUBTASK_BATCH_MAX} subtasks at a time`),
});

export const listTasksQuerySchema = z.object({
  status: taskStatusSchema.optional(),
  sort: z.enum(["date", "priority"]).default("date"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export const taskIdSchema = z.coerce
  .number({ error: "Invalid task id" })
  .int("Invalid task id")
  .positive("Invalid task id");

export type CreateTaskInput = z.input<typeof createTaskSchema>;
export type CreateTask = z.output<typeof createTaskSchema>;
export type UpdateTask = z.output<typeof updateTaskSchema>;
export type CreateSubtasksInput = z.input<typeof createSubtasksSchema>;
export type ListTasksQuery = z.output<typeof listTasksQuerySchema>;
export type TaskSort = ListTasksQuery["sort"];
export type SortOrder = ListTasksQuery["order"];

/** Task as sent over the API (dates are ISO strings). */
export type Task = {
  id: number;
  title: string;
  description: string;
  status: z.infer<typeof taskStatusSchema>;
  priority: z.infer<typeof taskPrioritySchema>;
  parentId: number | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type TaskListItem = Task & { subtaskCount: number; subtaskDoneCount: number };
export type TaskWithSubtasks = Task & { subtasks: Task[] };

/**
 * Form schema for the task Sheet (create and edit).
 * Description is required only for top-level tasks, same rule as the API.
 */
export function taskFormSchema({ isSubtask }: { isSubtask: boolean }) {
  return z
    .object({
      title: titleSchema,
      description: descriptionSchema,
      status: taskStatusSchema,
      priority: taskPrioritySchema,
    })
    .superRefine((value, ctx) => {
      if (!isSubtask && value.description.length === 0) {
        ctx.addIssue({ code: "custom", path: ["description"], message: "Description is required" });
      }
    });
}

export type TaskFormInput = z.input<ReturnType<typeof taskFormSchema>>;
export type TaskFormValues = z.output<ReturnType<typeof taskFormSchema>>;

/** POST /api/demo-data. `reset` replaces every existing task. */
export const loadDemoSchema = z.object({ reset: z.boolean().default(false) });
export type LoadDemoInput = z.input<typeof loadDemoSchema>;
