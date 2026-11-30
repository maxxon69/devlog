import "server-only";

import { Output, ToolLoopAgent } from "ai";
import type { z } from "zod";

import type { TaskWithSubtasks } from "@/features/tasks/core";
import { tasksService } from "@/features/tasks/server";

import { assertCanDecompose, checkDecomposition, clarifyAllowed, type DecomposeContext } from "../../domain";
import {
  type DecomposeRequest,
  decomposeOutputSchema,
  decomposeRequestSchema,
  type DecomposeResult,
  decomposeSubtasksOnlyOutputSchema,
} from "../../schemas";
import { type AgentDefinition, runAgent, type Validation } from "../run-agent";
import { mockDecompose } from "./mock";
import { decomposeInstructions, decomposePrompt } from "./prompt";
import { createDecomposeTools } from "./tools";

/** Request plus what the runner needs to validate: the task as it was when the run started. */
export type DecomposeInput = DecomposeRequest & { task: TaskWithSubtasks; context: DecomposeContext };

export const decomposeAgent: AgentDefinition<DecomposeInput, DecomposeResult> = {
  name: "decompose",

  createAgent: ({ model, stopWhen }, { taskId, context }) =>
    new ToolLoopAgent({
      model,
      stopWhen,
      instructions: decomposeInstructions({ clarifyAllowed: context.clarifyAllowed }),
      tools: createDecomposeTools(taskId),
      output: Output.object({
        schema: context.clarifyAllowed ? decomposeOutputSchema : decomposeSubtasksOnlyOutputSchema,
        name: "decomposition",
      }),
      // Read the task before anything else: only for the first step of a fresh run, not on repair.
      prepareStep: ({ stepNumber, messages }) =>
        stepNumber === 0 && messages.length === 1
          ? { toolChoice: { type: "tool" as const, toolName: "getTask" as const } }
          : {},
    }),

  prepare: (input) => ({ prompt: decomposePrompt(input) }),

  validate: (raw, { context }) => {
    const schema = context.clarifyAllowed ? decomposeOutputSchema : decomposeSubtasksOnlyOutputSchema;
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
    const issues = checkDecomposition(parsed.data.result, context);
    return issues.length ? { ok: false, issues } : ({ ok: true, value: parsed.data.result } as Validation<DecomposeResult>);
  },

  mock: mockDecompose,
};

/**
 * Agent B entry point: validates the request, checks that the task can be
 * decomposed (404/400 before any model call), then runs the agent.
 */
export async function runDecompose(rawRequest: unknown, overrides?: Parameters<typeof runAgent>[2]) {
  const request = decomposeRequestSchema.parse(rawRequest);
  const task = tasksService.get(request.taskId);
  assertCanDecompose(task);

  const context: DecomposeContext = {
    parent: task,
    existingSubtaskTitles: task.subtasks.map((s) => s.title),
    clarifyAllowed: clarifyAllowed(request.clarifications.length, request.force),
  };
  return runAgent(decomposeAgent, { ...request, task, context }, overrides);
}

function zodIssues(error: z.ZodError): string[] {
  return error.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message));
}
