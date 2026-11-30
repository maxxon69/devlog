import "server-only";

import { Output, ToolLoopAgent } from "ai";
import type { z } from "zod";

import { tasksService } from "@/features/tasks/server";

import { checkPlan, openTaskSignals } from "../../domain";
import {
  type AgentTrace,
  type PlanResult,
  type PrioritizeRequest,
  prioritizeOutputSchema,
  prioritizeRequestSchema,
  type PrioritizeResult,
  type TaskSignals,
} from "../../schemas";
import { type AgentDefinition, type AgentRun, runAgent, type Validation } from "../run-agent";
import { mockPrioritize } from "./mock";
import { prioritizeInstructions, prioritizePrompt } from "./prompt";
import { createPrioritizeTools } from "./tools";

/** Request plus the open tasks as they were when the run started (for validation and mock). */
export type PrioritizeInput = PrioritizeRequest & { openTasks: TaskSignals[] };

export const prioritizeAgent: AgentDefinition<PrioritizeInput, PlanResult> = {
  name: "prioritize",

  createAgent: ({ model, stopWhen }) =>
    new ToolLoopAgent({
      model,
      stopWhen,
      instructions: prioritizeInstructions(),
      tools: createPrioritizeTools(),
      output: Output.object({ schema: prioritizeOutputSchema, name: "day_plan" }),
      // Read the task list before anything else: only for the first step of a fresh run, not on repair.
      prepareStep: ({ stepNumber, messages }) =>
        stepNumber === 0 && messages.length === 1
          ? { toolChoice: { type: "tool" as const, toolName: "listOpenTasks" as const } }
          : {},
    }),

  prepare: (input) => ({ prompt: prioritizePrompt(input) }),

  validate: (raw, { openTasks }) => {
    const parsed = prioritizeOutputSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
    const issues = checkPlan(parsed.data.result, openTasks);
    return issues.length ? { ok: false, issues } : ({ ok: true, value: parsed.data.result } as Validation<PlanResult>);
  },

  mock: mockPrioritize,
};

/**
 * Agent A entry point. With no open tasks it answers `empty` in code, with no
 * model call; otherwise it runs the agent. Returns the open tasks' signals too,
 * so the panel can show titles and badges for the ids in the plan.
 */
export async function runPrioritize(
  rawRequest: unknown,
  overrides?: Parameters<typeof runAgent>[2],
): Promise<AgentRun<PrioritizeResult> & { tasks: TaskSignals[] }> {
  const request = prioritizeRequestSchema.parse(rawRequest ?? {});
  const openTasks = openTaskSignals(tasksService.list(), new Date());

  if (openTasks.length === 0) {
    return {
      output: { kind: "empty", reason: "There are no open tasks. Add a task or reopen one to plan the day." },
      trace: emptyTrace(),
      tasks: [],
    };
  }

  const run = await runAgent(prioritizeAgent, { ...request, openTasks }, overrides);
  return { ...run, tasks: openTasks };
}

/** Trace for the `empty` answer: decided in code, so no steps and no model. */
function emptyTrace(): AgentTrace {
  return {
    agent: "prioritize",
    mock: false,
    mockReason: null,
    model: null,
    startedAt: new Date().toISOString(),
    durationMs: 0,
    stoppedBy: "no-open-tasks",
    repairAttempted: false,
    repairIssues: [],
    usage: { inputTokens: 0, outputTokens: 0 },
    steps: [],
  };
}

function zodIssues(error: z.ZodError): string[] {
  return error.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message));
}
