import "server-only";

import { Output, ToolLoopAgent } from "ai";

import { checkCitations, createRepoTools, repoService, RepoSession } from "@/features/repo/server";
import type { TaskWithSubtasks } from "@/features/tasks/core";
import { tasksService } from "@/features/tasks/server";

import {
  checkVerdict,
  type CodeBrief,
  codeBriefOutputSchema,
  CODE_SCOUT_MAX_STEPS,
  CODE_SCOUT_TIMEOUT_MS,
  codeScoutRequestSchema,
} from "../../code-brief";
import { type AgentDefinition, runAgent } from "../run-agent";
import { mockCodeScout } from "./mock";
import { codeScoutInstructions, codeScoutPrompt } from "./prompt";

export type CodeScoutInput = {
  task: TaskWithSubtasks;
  /** Snapshot + read budget + files seen in this run (used to check citations). */
  session: RepoSession;
  /** Set when the last allowed step forced a final answer without tools. */
  state: { forced: boolean };
};

export const codeScoutAgent: AgentDefinition<CodeScoutInput, CodeBrief> = {
  name: "code-scout",
  limits: { maxSteps: CODE_SCOUT_MAX_STEPS, timeoutMs: CODE_SCOUT_TIMEOUT_MS },

  createAgent: ({ model, stopWhen }, { session, state }) =>
    new ToolLoopAgent({
      model,
      stopWhen,
      instructions: codeScoutInstructions,
      tools: createRepoTools(session),
      output: Output.object({ schema: codeBriefOutputSchema, name: "code_brief" }),
      // Out of steps → no more tools: the model must answer with what it has (partial brief, not an error).
      // stepNumber restarts at 0 for the repair attempt, so `forced` reflects only the attempt that answered.
      prepareStep: ({ stepNumber }) => {
        if (stepNumber === 0) state.forced = false;
        if (stepNumber < CODE_SCOUT_MAX_STEPS - 1) return {};
        state.forced = true;
        return { toolChoice: "none" as const };
      },
    }),

  prepare: ({ task }) => ({ prompt: codeScoutPrompt(task) }),

  validate: (raw, { session, state }) => {
    const parsed = codeBriefOutputSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, issues: parsed.error.issues.map((i) => `${i.path.join(".") || "brief"}: ${i.message}`) };
    }
    const issues = [
      ...checkVerdict(parsed.data),
      ...checkCitations(
        session,
        parsed.data.files.map((f) => ({ path: f.path, startLine: f.startLine ?? undefined, endLine: f.endLine ?? undefined })),
      ),
    ];
    return issues.length ? { ok: false, issues } : { ok: true, value: { ...parsed.data, partial: state.forced } };
  },

  mock: mockCodeScout,
};

/** Agent D entry point: needs a linked repo (400) and an existing task (404); saves the brief. */
export async function runCodeScout(rawRequest: unknown, overrides?: Parameters<typeof runAgent>[2]) {
  const { taskId } = codeScoutRequestSchema.parse(rawRequest);
  const task = tasksService.get(taskId);
  const snapshot = repoService.requireSnapshot();
  const session = new RepoSession(snapshot);
  const { output, trace } = await runAgent(codeScoutAgent, { task, session, state: { forced: false } }, overrides);
  return repoService.saveBrief(taskId, snapshot.sha, output, trace);
}
