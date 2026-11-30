import "server-only";

import { tool } from "ai";
import { z } from "zod";

import { tasksService } from "@/features/tasks/server";

import { checkProposedTitles } from "../../domain";

/**
 * Read-only tools for one decomposition run, bound to the task being
 * decomposed. They go through tasksService, so they see the same data and
 * rules as the REST API.
 */
export function createDecomposeTools(taskId: number) {
  return {
    getTask: tool({
      description:
        "Read the task being decomposed: title, description, status, priority and its existing subtasks. Call this first.",
      inputSchema: z.object({}),
      execute: async () => {
        const task = tasksService.get(taskId);
        return {
          id: task.id,
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          createdAt: task.createdAt,
          existingSubtasks: task.subtasks.map((s) => ({ title: s.title, status: s.status, priority: s.priority })),
        };
      },
    }),

    findRelatedTasks: tool({
      description:
        "Search other tasks in the tracker by keywords, to avoid proposing work that already lives in another task.",
      inputSchema: z.object({
        query: z.string().min(1).max(200).describe("A few keywords from the task, e.g. 'oauth login google'"),
      }),
      execute: async ({ query }) =>
        tasksService.findRelated(taskId, query).map((t) => ({
          id: t.id,
          title: t.title,
          status: t.status,
          isSubtask: t.parentId !== null,
        })),
    }),

    checkProposal: tool({
      description:
        "Check draft subtask titles against the rules (count, duplicates, existing subtasks, copy of the task title) before giving the final answer.",
      inputSchema: z.object({
        titles: z.array(z.string()).describe("Draft subtask titles"),
      }),
      execute: async ({ titles }) => {
        const task = tasksService.get(taskId);
        const issues = checkProposedTitles(titles, {
          parent: task,
          existingSubtaskTitles: task.subtasks.map((s) => s.title),
        });
        return { ok: issues.length === 0, issues };
      },
    }),
  };
}
