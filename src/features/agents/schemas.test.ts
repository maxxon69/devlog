import { describe, expect, it } from "vitest";
import { z } from "zod";

import { decomposeOutputSchema, decomposeResultSchema, decomposeSubtasksOnlyOutputSchema } from "./schemas";

/** JSON Schema keywords OpenAI strict structured outputs reject (`oneOf` broke the first live eval run). */
const FORBIDDEN = ["oneOf", "allOf", "not", "if", "then", "else"];

function keywords(node: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(node)) node.forEach((n) => keywords(n, found));
  else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      found.add(key);
      keywords(value, found);
    }
  }
  return found;
}

describe("model-facing output schemas", () => {
  it.each([
    ["decomposeOutputSchema", decomposeOutputSchema],
    ["decomposeSubtasksOnlyOutputSchema", decomposeSubtasksOnlyOutputSchema],
  ])("%s has an object root and no keywords strict mode rejects", (_name, schema) => {
    const json = z.toJSONSchema(schema) as { type?: string };
    expect(json.type).toBe("object");
    const used = keywords(json);
    expect(FORBIDDEN.filter((k) => used.has(k))).toEqual([]);
  });

  it("uses anyOf for the clarify | subtasks union", () => {
    expect(keywords(z.toJSONSchema(decomposeOutputSchema)).has("anyOf")).toBe(true);
  });

  it("still tells the branches apart by kind", () => {
    const clarify = decomposeResultSchema.parse({ kind: "clarify", questions: [{ question: "Which?", options: [] }] });
    expect(clarify.kind).toBe("clarify");
    expect(decomposeResultSchema.safeParse({ kind: "clarify", subtasks: [] }).success).toBe(false);
  });
});
