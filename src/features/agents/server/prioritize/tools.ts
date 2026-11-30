import "server-only";

import { tool } from "ai";
import { z } from "zod";

import { tasksService } from "@/features/tasks/server";

import { checkPlan, openTaskSignals } from "../../domain";
import { OPEN_TASKS_MAX, planActionSchema } from "../../schemas";

/**
 * Read-only tools for one prioritization run. They go through tasksService,
 * so they see the same data and rules as the REST API. Signals (age, idle
 * days, stale, score) are computed in code, not by the model.
 */
export function createPrioritizeTools(now: () => Date = () => new Date()) {
  const signals = () => openTaskSignals(tasksService.list(), now());

  return {
    listOpenTasks: tool({
      description:
        "List open (todo / in-progress) top-level tasks with computed signals: ageDays, idleDays, stale (in progress, no updates for 3+ days), subtask progress, almostDone and baseScore (a heuristic, highest first). Also returns how many tasks are in progress (wip). Call this first.",
      inputSchema: z.object({}),
      execute: async () => {
        const all = signals();
        return {
          wip: all.filter((t) => t.status === "in-progress").length,
          total: all.length,
          truncated: all.length > OPEN_TASKS_MAX,
          tasks: all.slice(0, OPEN_TASKS_MAX),
        };
      },
    }),

    getTask: tool({
      description: "Read one task in full: description and subtasks with their statuses. Use it to look closer at a candidate.",
      inputSchema: z.object({ taskId: z.number().int().positive() }),
      execute: async ({ taskId }) => {
        const task = tasksService.get(taskId);
        return {
          id: task.id,
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          createdAt: task.createdAt,
          updatedAt: task.updatedAt,
          subtasks: task.subtasks.map((s) => ({ title: s.title, status: s.status, priority: s.priority })),
        };
      },
    }),

    checkPlan: tool({
      description:
        "Check a draft plan against the rules before the final answer: ids are open tasks, no task twice, action fits the status, and every high-priority or stale task is in focus or later.",
      inputSchema: z.object({
        focus: z.array(z.object({ taskId: z.number().int(), action: planActionSchema })),
        later: z.array(z.object({ taskId: z.number().int() })),
      }),
      execute: async (draft) => {
        const issues = checkPlan(draft, signals());
        return { ok: issues.length === 0, issues };
      },
    }),
  };
}
