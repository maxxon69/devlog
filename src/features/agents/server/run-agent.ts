import "server-only";

import {
  AISDKError,
  APICallError,
  isStepCount,
  type LanguageModel,
  type ModelMessage,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  RetryError,
  type StopCondition,
  type ToolSet,
} from "ai";

import { AgentError } from "@/lib/errors";

import type { AgentTrace } from "../schemas";
import { getAgentConfig } from "./config";
import { getModel } from "./model";
import { TraceRecorder } from "./trace";

export type AgentLimits = { maxSteps: number; timeoutMs: number };

export const DEFAULT_LIMITS: AgentLimits = { maxSteps: 8, timeoutMs: 60_000 };

/** Result of checking a raw agent output: zod first, then domain rules. */
export type Validation<T> = { ok: true; value: T } | { ok: false; issues: string[] };

/**
 * Everything an agent defines. The runner owns the rest: model choice, mock
 * mode, step limit, timeout, trace, one repair attempt and error mapping.
 */
export type AgentDefinition<TInput, TOutput> = {
  name: string;
  limits?: Partial<AgentLimits>;
  /**
   * Builds the tool loop for one run. Pass `model` and `stopWhen` through to
   * `ToolLoopAgent`. Gets the input because the output schema and tool scope
   * can depend on it (`prepareCall` cannot change `output`).
   */
  createAgent(settings: { model: LanguageModel; stopWhen: StopCondition<ToolSet> }, input: TInput): LoopAgent;
  /** The user message and call options (`callOptionsSchema`) for this input. */
  prepare(input: TInput): { prompt: string; options?: unknown } | Promise<{ prompt: string; options?: unknown }>;
  /** Validates the final output (zod + domain). Issues are sent back to the model on repair. */
  validate(raw: unknown, input: TInput): Validation<TOutput> | Promise<Validation<TOutput>>;
  /** Deterministic result for mock mode. It goes through `validate` like a real one. */
  mock(input: TInput): unknown;
};

/**
 * The part of `ToolLoopAgent` the runner uses. Method syntax keeps it
 * assignable from agents with their own call options, tools and output.
 */
export type LoopAgent = {
  generate(
    params: {
      messages: ModelMessage[];
      options: unknown;
      abortSignal?: AbortSignal;
    } & ReturnType<TraceRecorder["callbacks"]>,
  ): PromiseLike<{
    readonly stoppedBy?: string;
    /** Getter: throws NoOutputGeneratedError when the run ended without an answer. */
    readonly output: unknown;
    readonly responseMessages: ModelMessage[];
  }>;
};

export type AgentRun<T> = { output: T; trace: AgentTrace };

type RunOverrides = {
  /** Use this model instead of the configured one (tests). Forces a real run. */
  model?: LanguageModel;
  /** Force mock mode on or off. */
  mock?: boolean;
};

type Attempt<T> =
  | { ok: true; value: T }
  | { ok: false; issues: string[]; responseMessages: ModelMessage[] };

export async function runAgent<TInput, TOutput>(
  def: AgentDefinition<TInput, TOutput>,
  input: TInput,
  overrides: RunOverrides = {},
): Promise<AgentRun<TOutput>> {
  const config = getAgentConfig();
  const mock = overrides.mock ?? (overrides.model ? false : config.mock);
  const mockReason = mock ? (config.mockReason ?? "env") : null;
  const limits = { ...DEFAULT_LIMITS, ...def.limits };
  const trace = new TraceRecorder(def.name, config.modelId, mockReason);

  try {
    if (mock) {
      const checked = await def.validate(await def.mock(input), input);
      if (!checked.ok) {
        throw new AgentError("invalid_output", "Mock output failed validation", { issues: checked.issues });
      }
      return { output: checked.value, trace: trace.finish() };
    }

    const agent = def.createAgent(
      { model: overrides.model ?? getModel(config), stopWhen: isStepCount(limits.maxSteps) },
      input,
    );
    const { prompt, options } = await def.prepare(input);
    // One deadline for the whole run, including the repair attempt.
    const abortSignal = AbortSignal.timeout(limits.timeoutMs);
    const messages: ModelMessage[] = [{ role: "user", content: prompt }];

    const attempt = async (history: ModelMessage[]): Promise<Attempt<TOutput>> => {
      // Messages produced by this attempt's steps, kept for the repair even when generate() throws.
      const stepMessages: ModelMessage[] = [];
      const callbacks = trace.callbacks();
      let result;
      try {
        result = await agent.generate({
          messages: history,
          options,
          abortSignal,
          ...callbacks,
          onStepEnd: (step) => {
            callbacks.onStepEnd(step);
            stepMessages.push(...step.response.messages);
          },
        });
      } catch (err) {
        if (NoObjectGeneratedError.isInstance(err)) {
          return {
            ok: false,
            issues: [`The final answer is not valid JSON for the required schema: ${causeMessage(err)}`],
            responseMessages:
              stepMessages.length > 0 ? stepMessages : err.text ? [{ role: "assistant", content: err.text }] : [],
          };
        }
        throw toAgentError(err, abortSignal, limits);
      }

      trace.setStoppedBy(result.stoppedBy);
      if (result.stoppedBy === "stop-condition") {
        throw new AgentError("step_limit", `The agent did not finish within ${limits.maxSteps} steps`);
      }

      let raw: unknown;
      try {
        raw = result.output;
      } catch (err) {
        if (!NoOutputGeneratedError.isInstance(err)) throw err;
        return {
          ok: false,
          issues: ["You finished without a final structured answer. Return the answer as JSON."],
          responseMessages: result.responseMessages,
        };
      }

      const checked = await def.validate(raw, input);
      return checked.ok ? checked : { ...checked, responseMessages: result.responseMessages };
    };

    const first = await attempt(messages);
    if (first.ok) return { output: first.value, trace: trace.finish() };

    trace.startRepair(first.issues);
    const second = await attempt([
      ...messages,
      ...first.responseMessages,
      { role: "user", content: repairPrompt(first.issues) },
    ]);
    if (second.ok) return { output: second.value, trace: trace.finish() };

    throw new AgentError("invalid_output", "The agent returned an invalid result twice", {
      issues: second.issues,
    });
  } catch (err) {
    if (err instanceof AgentError) {
      throw new AgentError(err.code, err.message, { ...(err.details as object), trace: trace.finish() });
    }
    throw err;
  }
}

function repairPrompt(issues: string[]): string {
  return [
    "Your previous answer was rejected by validation:",
    ...issues.map((issue) => `- ${issue}`),
    "Fix these problems and return a corrected final answer. Keep everything else that was valid.",
  ].join("\n");
}

function toAgentError(err: unknown, signal: AbortSignal, limits: AgentLimits): unknown {
  if (signal.aborted) {
    return new AgentError("timeout", `The agent did not finish within ${limits.timeoutMs / 1000}s`);
  }
  if (APICallError.isInstance(err) || RetryError.isInstance(err)) {
    return new AgentError("provider_error", "The AI provider request failed", { cause: err.message });
  }
  // Any other AI SDK failure (e.g. the model ignored a forced tool choice).
  if (AISDKError.isInstance(err)) {
    return new AgentError("provider_error", "The model response could not be used", { cause: err.message });
  }
  return err;
}

function causeMessage(err: NoObjectGeneratedError): string {
  return err.cause instanceof Error ? err.cause.message : err.message;
}
