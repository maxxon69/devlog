/**
 * Helpers for agent tests: a scripted MockLanguageModelV4 that returns one
 * response per model call (tool calls, JSON answers, or raw text).
 */
import { MockLanguageModelV4 } from "ai/test";

type DoGenerate = NonNullable<NonNullable<ConstructorParameters<typeof MockLanguageModelV4>[0]>["doGenerate"]>;
type MockResult = Extract<DoGenerate, unknown[]>[number];

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

export type ScriptedResponse =
  | { toolCalls: { name: string; input: unknown }[] }
  | { json: unknown }
  | { text: string };

let callCounter = 0;

function toResult(response: ScriptedResponse): MockResult {
  if ("toolCalls" in response) {
    return {
      content: response.toolCalls.map((call) => ({
        type: "tool-call" as const,
        toolCallId: `call-${++callCounter}`,
        toolName: call.name,
        input: JSON.stringify(call.input),
      })),
      finishReason: { unified: "tool-calls", raw: undefined },
      usage,
      warnings: [],
    };
  }
  const text = "json" in response ? JSON.stringify(response.json) : response.text;
  return {
    content: [{ type: "text" as const, text }],
    finishReason: { unified: "stop", raw: undefined },
    usage,
    warnings: [],
  };
}

/** A model that plays the given responses in order (the last one repeats). */
export function scriptedModel(responses: ScriptedResponse[]) {
  const results = responses.map(toResult);
  let i = 0;
  return new MockLanguageModelV4({
    doGenerate: async () => results[Math.min(i++, results.length - 1)],
  });
}
