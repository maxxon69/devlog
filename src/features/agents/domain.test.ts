import { describe, expect, it } from "vitest";

import { DomainError, type TaskListItem } from "@/features/tasks/core";

import {
  assertCanDecompose,
  checkDecomposition,
  checkProposedTitles,
  clarifyAllowed,
  checkPlan,
  type DecomposeContext,
  openTaskSignals,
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

describe("Agent A: openTaskSignals / checkPlan", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
  const item = (over: Partial<TaskListItem>): TaskListItem => ({
    id: 1,
    title: "T",
    description: "d",
    status: "todo",
    priority: "medium",
    parentId: null,
    createdAt: daysAgo(1),
    updatedAt: daysAgo(1),
    completedAt: null,
    subtaskCount: 0,
    subtaskDoneCount: 0,
    ...over,
  });

  it("drops done tasks, flags stale in-progress and orders by score", () => {
    const signals = openTaskSignals(
      [
        item({ id: 1, priority: "low" }),
        item({ id: 2, status: "done", completedAt: daysAgo(0) }),
        item({ id: 3, status: "in-progress", priority: "medium", updatedAt: daysAgo(4) }),
        item({ id: 4, priority: "high", subtaskCount: 4, subtaskDoneCount: 3 }),
      ],
      now,
    );
    expect(signals.map((s) => s.id)).toEqual([4, 3, 1]);
    expect(signals.find((s) => s.id === 3)).toMatchObject({ stale: true, idleDays: 4 });
    expect(signals.find((s) => s.id === 4)?.almostDone).toBe(true);
  });

  it("reports unknown ids, duplicates, wrong actions and missing high/stale tasks", () => {
    const open = openTaskSignals(
      [
        item({ id: 1, priority: "high" }),
        item({ id: 2, status: "in-progress", updatedAt: daysAgo(5) }),
        item({ id: 3, priority: "low" }),
      ],
      now,
    );
    const issues = checkPlan(
      { focus: [{ taskId: 3, action: "continue" }, { taskId: 42, action: "start" }], later: [{ taskId: 3 }] },
      open,
    );
    expect(issues.join("\n")).toMatch(/#42 is not an open/);
    expect(issues.join("\n")).toMatch(/#3 appears more than once/);
    expect(issues.join("\n")).toMatch(/#3 is todo: action "continue"/);
    expect(issues.join("\n")).toMatch(/#1 .*high priority/);
    expect(issues.join("\n")).toMatch(/#2 .*without updates for 5 days/);
    expect(checkPlan({ focus: [{ taskId: 2, action: "unblock" }], later: [{ taskId: 1 }] }, open)).toEqual([]);
  });
});
