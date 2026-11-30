import { describe, expect, it } from "vitest";

import { DomainError } from "@/features/tasks/core";

import {
  assertCanDecompose,
  checkDecomposition,
  checkProposedTitles,
  clarifyAllowed,
  type DecomposeContext,
} from "./domain";
import type { DecomposeResult, ProposedSubtask } from "./schemas";

const ctx: DecomposeContext = {
  parent: { title: "Add Google login", parentId: null, status: "todo" },
  existingSubtaskTitles: ["Register OAuth app"],
  clarifyAllowed: true,
};

const sub = (title: string): ProposedSubtask => ({ title, description: "", priority: "medium", rationale: "" });
const subtasks = (...titles: string[]): DecomposeResult => ({ kind: "subtasks", subtasks: titles.map(sub) });

describe("clarifyAllowed", () => {
  it("allows up to 2 answered rounds, then stops", () => {
    expect(clarifyAllowed(0, false)).toBe(true);
    expect(clarifyAllowed(1, false)).toBe(true);
    expect(clarifyAllowed(2, false)).toBe(false);
  });

  it("is off when the user skipped clarification", () => {
    expect(clarifyAllowed(0, true)).toBe(false);
  });
});

describe("assertCanDecompose", () => {
  it("allows a top-level task that is not done", () => {
    expect(() => assertCanDecompose({ parentId: null, status: "in-progress" })).not.toThrow();
  });

  it("rejects subtasks and done tasks", () => {
    expect(() => assertCanDecompose({ parentId: 1, status: "todo" })).toThrow(DomainError);
    expect(() => assertCanDecompose({ parentId: null, status: "done" })).toThrow(/already done/);
  });
});

describe("checkProposedTitles", () => {
  it("accepts 2–8 new, unique titles", () => {
    expect(checkProposedTitles(["Add login button", "Handle callback"], ctx)).toEqual([]);
  });

  it("rejects fewer than 2 or more than 8", () => {
    expect(checkProposedTitles(["Only one"], ctx)[0]).toMatch(/between 2 and 8 .*got 1/);
    expect(checkProposedTitles(Array.from({ length: 9 }, (_, i) => `Step ${i}`), ctx)[0]).toMatch(/got 9/);
  });

  it("rejects duplicates inside the proposal (normalized)", () => {
    expect(checkProposedTitles(["Write tests", "write tests!"], ctx)).toEqual([
      expect.stringContaining('repeat inside the proposal: "write tests!"'),
    ]);
  });

  it("rejects duplicates of existing subtasks", () => {
    expect(checkProposedTitles(["register oauth app.", "Handle callback"], ctx)).toEqual([
      expect.stringContaining("already exist"),
    ]);
  });

  it("rejects a copy of the task title", () => {
    expect(checkProposedTitles(["Add Google login!", "Handle callback"], ctx)).toEqual([
      expect.stringContaining("must not repeat the task title"),
    ]);
  });

  it("reports every issue at once", () => {
    expect(checkProposedTitles(["Add google login"], ctx)).toHaveLength(2);
  });
});

describe("checkDecomposition", () => {
  const clarify: DecomposeResult = { kind: "clarify", questions: [{ question: "Which provider?", options: [] }] };

  it("accepts clarify while it is allowed", () => {
    expect(checkDecomposition(clarify, ctx)).toEqual([]);
  });

  it("rejects clarify once it is no longer allowed", () => {
    expect(checkDecomposition(clarify, { ...ctx, clarifyAllowed: false })).toEqual([
      expect.stringContaining("not allowed anymore"),
    ]);
  });

  it("checks subtask titles", () => {
    expect(checkDecomposition(subtasks("Add button", "Handle callback"), ctx)).toEqual([]);
    expect(checkDecomposition(subtasks("Add button"), ctx)).toHaveLength(1);
  });
});
