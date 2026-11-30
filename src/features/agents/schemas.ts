/**
 * Shared agent types and schemas (client-safe). Every agent returns its
 * validated result together with a trace of how it got there.
 */
import { z } from "zod";

import { SUBTASK_BATCH_MAX, TITLE_MAX, taskPrioritySchema } from "@/features/tasks/core";

/** One tool execution inside an agent step. */
export type AgentToolCallTrace = {
  name: string;
  input: unknown;
  ok: boolean;
  output?: unknown;
  error?: string;
  ms: number;
};

/** One model call in the loop (1-based `n` across both attempts). */
export type AgentStepTrace = {
  n: number;
  /** 1 = first run, 2 = repair run after invalid output. */
  attempt: 1 | 2;
  finishReason: string;
  toolCalls: AgentToolCallTrace[];
  inputTokens?: number;
  outputTokens?: number;
};

export type AgentMockReason = "env" | "no-api-key";

export type AgentTrace = {
  agent: string;
  mock: boolean;
  /** Why mock mode is on; null for real runs. */
  mockReason: AgentMockReason | null;
  model: string | null;
  startedAt: string;
  durationMs: number;
  /** Why the loop stopped (AI SDK `stoppedBy`); null in mock mode. */
  stoppedBy: string | null;
  repairAttempted: boolean;
  /** Validation issues that triggered the repair run. */
  repairIssues: string[];
  usage: { inputTokens: number; outputTokens: number };
  steps: AgentStepTrace[];
};

/** Body of a successful agent API response. */
export type AgentResponse<T> = {
  result: T;
  trace: AgentTrace;
  mock: boolean;
};

// ---------------------------------------------------------------------------
// Agent B: task decomposition
// ---------------------------------------------------------------------------

export const DECOMPOSE_MIN_SUBTASKS = 2;
export const DECOMPOSE_MAX_SUBTASKS = SUBTASK_BATCH_MAX;
export const CLARIFY_MAX_ROUNDS = 2;
export const CLARIFY_MAX_QUESTIONS = 3;
export const CLARIFY_MAX_OPTIONS = 4;

export const proposedSubtaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1)
    .max(TITLE_MAX)
    .describe("Short imperative title, in the task's language and tone"),
  description: z
    .string()
    .trim()
    .max(1000)
    .describe("1–2 sentences: what exactly to do and how to know it is done"),
  priority: taskPrioritySchema.describe("Priority of this subtask relative to the others"),
  rationale: z.string().trim().max(300).describe("Why this subtask is needed (shown to the user, not stored)"),
});

const clarifyQuestionSchema = z.object({
  question: z.string().trim().min(1).max(300),
  options: z
    .array(z.string().trim().min(1).max(100))
    .max(CLARIFY_MAX_OPTIONS)
    .describe("Up to 4 short suggested answers; the user can also type their own"),
});

export const clarifyResultSchema = z.object({
  kind: z.literal("clarify"),
  questions: z.array(clarifyQuestionSchema).min(1).max(CLARIFY_MAX_QUESTIONS),
});

export const subtasksResultSchema = z.object({
  kind: z.literal("subtasks"),
  subtasks: z.array(proposedSubtaskSchema).min(DECOMPOSE_MIN_SUBTASKS).max(DECOMPOSE_MAX_SUBTASKS),
});

/**
 * A plain union, not `z.discriminatedUnion`: zod turns the latter into JSON
 * Schema `oneOf`, which OpenAI strict structured outputs reject (only `anyOf`
 * is allowed). The `kind` literals still tell the branches apart.
 */
export const decomposeResultSchema = z.union([clarifyResultSchema, subtasksResultSchema]);

/**
 * What the model returns. The union is wrapped in an object because
 * structured outputs need an object at the top level.
 */
export const decomposeOutputSchema = z.object({ result: decomposeResultSchema });
/** Output when clarification is no longer allowed (2 rounds done, or the user skipped it). */
export const decomposeSubtasksOnlyOutputSchema = z.object({ result: subtasksResultSchema });

export const clarificationSchema = z.object({
  question: z.string().trim().min(1).max(300),
  answer: z.string().trim().min(1, "Answer the question").max(500),
});

export const decomposeRequestSchema = z.object({
  taskId: z.number().int().positive(),
  /** Answered clarify rounds, oldest first. */
  clarifications: z
    .array(z.array(clarificationSchema).min(1).max(CLARIFY_MAX_QUESTIONS))
    .max(CLARIFY_MAX_ROUNDS)
    .default([]),
  /** "Skip, break it down anyway": no more clarify questions. */
  force: z.boolean().default(false),
});

export type ProposedSubtask = z.infer<typeof proposedSubtaskSchema>;
export type ClarifyQuestion = z.infer<typeof clarifyQuestionSchema>;
export type Clarification = z.infer<typeof clarificationSchema>;
export type DecomposeResult = z.infer<typeof decomposeResultSchema>;
export type DecomposeRequest = z.output<typeof decomposeRequestSchema>;
export type DecomposeRequestInput = z.input<typeof decomposeRequestSchema>;
export type DecomposeResponse = AgentResponse<DecomposeResult>;
