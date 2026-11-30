/**
 * Shared agent types and schemas (client-safe). Every agent returns its
 * validated result together with a trace of how it got there.
 */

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
