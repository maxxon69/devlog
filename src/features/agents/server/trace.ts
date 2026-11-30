import "server-only";

import type { StepResult, ToolExecutionEndEvent, ToolSet } from "ai";

import type { AgentMockReason, AgentStepTrace, AgentToolCallTrace, AgentTrace } from "../schemas";

/**
 * Collects an `AgentTrace` from AI SDK lifecycle callbacks. Tool executions
 * are buffered and attached to the step that ran them.
 */
export class TraceRecorder {
  private readonly started = Date.now();
  private readonly steps: AgentStepTrace[] = [];
  private pendingTools: AgentToolCallTrace[] = [];
  private stoppedBy: string | null = null;
  private repairIssues: string[] = [];
  attempt: 1 | 2 = 1;

  constructor(
    private readonly agent: string,
    private readonly model: string | null,
    private readonly mockReason: AgentMockReason | null,
  ) {}

  /** Callbacks to spread into `agent.generate()`. */
  callbacks() {
    return {
      onToolExecutionEnd: (event: ToolExecutionEndEvent<ToolSet>) => {
        const { toolCall, toolOutput, toolExecutionMs } = event;
        this.pendingTools.push({
          name: toolCall.toolName,
          input: toolCall.input,
          ok: toolOutput.type === "tool-result",
          ...(toolOutput.type === "tool-result"
            ? { output: toolOutput.output }
            : { error: errorMessage(toolOutput.error) }),
          ms: Math.round(toolExecutionMs),
        });
      },
      onStepEnd: (step: StepResult<ToolSet>) => {
        this.steps.push({
          n: this.steps.length + 1,
          attempt: this.attempt,
          finishReason: step.finishReason,
          toolCalls: this.pendingTools,
          inputTokens: step.usage.inputTokens,
          outputTokens: step.usage.outputTokens,
        });
        this.pendingTools = [];
      },
    };
  }

  setStoppedBy(stoppedBy: string | undefined) {
    this.stoppedBy = stoppedBy ?? null;
  }

  startRepair(issues: string[]) {
    this.attempt = 2;
    this.repairIssues = issues;
  }

  finish(): AgentTrace {
    const trace: AgentTrace = {
      agent: this.agent,
      mock: this.mockReason !== null,
      mockReason: this.mockReason,
      model: this.mockReason ? null : this.model,
      startedAt: new Date(this.started).toISOString(),
      durationMs: Date.now() - this.started,
      stoppedBy: this.stoppedBy,
      repairAttempted: this.attempt === 2,
      repairIssues: this.repairIssues,
      usage: {
        inputTokens: sum(this.steps.map((s) => s.inputTokens)),
        outputTokens: sum(this.steps.map((s) => s.outputTokens)),
      },
      steps: this.steps,
    };
    logTrace(trace);
    return trace;
  }
}

function sum(values: (number | undefined)[]): number {
  return values.reduce<number>((acc, v) => acc + (v ?? 0), 0);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Compact one-run summary in the dev server console. */
function logTrace(trace: AgentTrace) {
  if (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "test") return;
  const head = `[agent:${trace.agent}] ${trace.mock ? `mock (${trace.mockReason})` : trace.model} · ${trace.steps.length} steps · ${trace.durationMs}ms · stoppedBy=${trace.stoppedBy ?? "-"}${trace.repairAttempted ? " · repaired" : ""}`;
  const lines = trace.steps.map(
    (s) =>
      `  #${s.n} (attempt ${s.attempt}) ${s.finishReason}${s.toolCalls.length ? ": " + s.toolCalls.map((t) => `${t.name}${t.ok ? "" : "!"} ${t.ms}ms`).join(", ") : ""}`,
  );
  console.info([head, ...lines].join("\n"));
}
