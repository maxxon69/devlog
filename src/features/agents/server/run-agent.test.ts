import { Output, tool, ToolLoopAgent } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { AgentError } from "@/lib/errors";

import { type AgentDefinition, runAgent, type Validation } from "./run-agent";
import { scriptedModel, type ScriptedResponse } from "./test-utils";

/** A toy agent: looks up words, returns a list of unique items. */
const outputSchema = z.object({ items: z.array(z.string()).min(1) });
type ToyOutput = z.infer<typeof outputSchema>;

function validate(raw: unknown): Validation<ToyOutput> {
  const parsed = outputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, issues: parsed.error.issues.map((i) => i.message) };
  const dups = parsed.data.items.filter((item, i, all) => all.indexOf(item) !== i);
  return dups.length ? { ok: false, issues: [`Duplicate items: ${dups.join(", ")}`] } : { ok: true, value: parsed.data };
}

const lookups: string[] = [];

const toyAgent: AgentDefinition<{ topic: string }, ToyOutput> = {
  name: "toy",
  createAgent: ({ model, stopWhen }) =>
    new ToolLoopAgent({
      model,
      stopWhen,
      instructions: "List items for the topic.",
      tools: {
        lookup: tool({
          description: "Look up a word",
          inputSchema: z.object({ word: z.string() }),
          execute: async ({ word }) => {
            lookups.push(word);
            if (word === "boom") throw new Error("lookup failed");
            return { found: true };
          },
        }),
      },
      output: Output.object({ schema: outputSchema }),
    }),
  prepare: ({ topic }) => ({ prompt: `Topic: ${topic}` }),
  validate,
  mock: ({ topic }) => ({ items: [`${topic} (mock)`] }),
};

function run(responses: ScriptedResponse[], def = toyAgent) {
  const model = scriptedModel(responses);
  return { model, promise: runAgent(def, { topic: "fruit" }, { model }) };
}

async function agentError(promise: Promise<unknown>): Promise<AgentError> {
  const err = await promise.catch((e: unknown) => e);
  expect(err).toBeInstanceOf(AgentError);
  return err as AgentError;
}

beforeEach(() => {
  lookups.length = 0;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("runAgent", () => {
  it("runs tools, validates the output and records a trace", async () => {
    const { promise } = run([
      { toolCalls: [{ name: "lookup", input: { word: "apple" } }] },
      { json: { items: ["apple", "pear"] } },
    ]);
    const { output, trace } = await promise;

    expect(output).toEqual({ items: ["apple", "pear"] });
    expect(lookups).toEqual(["apple"]);
    expect(trace.mock).toBe(false);
    expect(trace.stoppedBy).toBe("model");
    expect(trace.repairAttempted).toBe(false);
    expect(trace.steps).toHaveLength(2);
    expect(trace.steps[0].toolCalls).toEqual([
      expect.objectContaining({ name: "lookup", input: { word: "apple" }, ok: true, output: { found: true } }),
    ]);
    expect(trace.usage).toEqual({ inputTokens: 20, outputTokens: 10 });
  });

  it("records failed tool calls in the trace and lets the model continue", async () => {
    const { promise } = run([
      { toolCalls: [{ name: "lookup", input: { word: "boom" } }] },
      { json: { items: ["apple"] } },
    ]);
    const { trace } = await promise;
    expect(trace.steps[0].toolCalls[0]).toMatchObject({ name: "lookup", ok: false, error: "lookup failed" });
  });

  it("repairs output that is not valid JSON", async () => {
    const { model, promise } = run([{ text: "here are some fruits: apple" }, { json: { items: ["apple"] } }]);
    const { output, trace } = await promise;

    expect(output).toEqual({ items: ["apple"] });
    expect(trace.repairAttempted).toBe(true);
    expect(trace.repairIssues[0]).toMatch(/not valid JSON/);
    expect(trace.steps.map((s) => s.attempt)).toEqual([1, 2]);
    // The repair call sees the rejected answer and the list of issues.
    const repairPrompt = JSON.stringify(model.doGenerateCalls[1].prompt);
    expect(repairPrompt).toContain("rejected by validation");
  });

  it("keeps the first attempt's tool calls in the repair history", async () => {
    const { model, promise } = run([
      { toolCalls: [{ name: "lookup", input: { word: "kiwi" } }] },
      { text: "not json" },
      { json: { items: ["kiwi"] } },
    ]);
    await promise;
    const repairPrompt = JSON.stringify(model.doGenerateCalls[2].prompt);
    expect(repairPrompt).toContain("kiwi");
    expect(repairPrompt).toContain("not json");
  });

  it("repairs output that breaks a domain rule", async () => {
    const { model, promise } = run([{ json: { items: ["apple", "apple"] } }, { json: { items: ["apple", "pear"] } }]);
    const { output, trace } = await promise;

    expect(output.items).toEqual(["apple", "pear"]);
    expect(trace.repairIssues).toEqual(["Duplicate items: apple"]);
    expect(JSON.stringify(model.doGenerateCalls[1].prompt)).toContain("Duplicate items: apple");
  });

  it("fails with invalid_output after one unsuccessful repair", async () => {
    const { model, promise } = run([{ json: { items: ["a", "a"] } }, { json: { items: [] } }]);
    const err = await agentError(promise);

    expect(err.code).toBe("invalid_output");
    expect(model.doGenerateCalls).toHaveLength(2);
    expect(err.details).toMatchObject({ issues: [expect.any(String)], trace: { repairAttempted: true } });
  });

  it("stops at the step limit with step_limit", async () => {
    const looping: AgentDefinition<{ topic: string }, ToyOutput> = { ...toyAgent, limits: { maxSteps: 3 } };
    const { model, promise } = run([{ toolCalls: [{ name: "lookup", input: { word: "again" } }] }], looping);
    const err = await agentError(promise);

    expect(err.code).toBe("step_limit");
    expect(model.doGenerateCalls).toHaveLength(3);
    expect(err.details).toMatchObject({ trace: { stoppedBy: "stop-condition" } });
  });

  it("maps a timeout to timeout", async () => {
    const slow: AgentDefinition<{ topic: string }, ToyOutput> = { ...toyAgent, limits: { timeoutMs: 20 } };
    const model = scriptedModel([{ json: { items: ["late"] } }]);
    const original = model.doGenerate.bind(model);
    model.doGenerate = async (options) => {
      await new Promise((resolve, reject) => {
        setTimeout(resolve, 200);
        options.abortSignal?.addEventListener("abort", () => reject(options.abortSignal?.reason));
      });
      return original(options);
    };
    const err = await agentError(runAgent(slow, { topic: "fruit" }, { model }));
    expect(err.code).toBe("timeout");
  });

  describe("mock mode", () => {
    it("returns the mock result without calling a model and still validates it", async () => {
      const { output, trace } = await runAgent(toyAgent, { topic: "fruit" }, { mock: true });
      expect(output).toEqual({ items: ["fruit (mock)"] });
      expect(trace).toMatchObject({ mock: true, model: null, stoppedBy: null, steps: [] });
    });

    it("rejects a mock result that fails validation", async () => {
      const broken = { ...toyAgent, mock: () => ({ items: ["x", "x"] }) };
      const err = await agentError(runAgent(broken, { topic: "fruit" }, { mock: true }));
      expect(err.code).toBe("invalid_output");
    });

    it("turns on automatically without OPENAI_API_KEY", async () => {
      vi.stubEnv("OPENAI_API_KEY", "");
      vi.stubEnv("AI_MOCK", "false");
      const { trace } = await runAgent(toyAgent, { topic: "fruit" });
      expect(trace).toMatchObject({ mock: true, mockReason: "no-api-key" });
    });

    it("is forced by AI_MOCK=true even with a key", async () => {
      vi.stubEnv("OPENAI_API_KEY", "sk-test");
      vi.stubEnv("AI_MOCK", "true");
      const { trace } = await runAgent(toyAgent, { topic: "fruit" });
      expect(trace).toMatchObject({ mock: true, mockReason: "env" });
    });
  });
});
