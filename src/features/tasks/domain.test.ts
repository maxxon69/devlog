import { describe, expect, it } from "vitest";

import {
  assertCanBeParent,
  assertDescriptionAllowed,
  completedAtAfter,
  DomainError,
  PRIORITY_WEIGHT,
} from "./domain";

const now = new Date("2026-11-29T12:00:00Z");
const earlier = new Date("2026-11-20T12:00:00Z");

describe("completedAtAfter", () => {
  it("sets completedAt when a task becomes done", () => {
    expect(completedAtAfter({ status: "in-progress", completedAt: null }, "done", now)).toEqual(now);
  });

  it("keeps the original completedAt when a done task stays done", () => {
    expect(completedAtAfter({ status: "done", completedAt: earlier }, "done", now)).toEqual(earlier);
  });

  it("clears completedAt when a task leaves done", () => {
    expect(completedAtAfter({ status: "done", completedAt: earlier }, "todo", now)).toBeNull();
    expect(completedAtAfter({ status: "done", completedAt: earlier }, "in-progress", now)).toBeNull();
  });

  it("repairs a done task that has no completedAt", () => {
    expect(completedAtAfter({ status: "done", completedAt: null }, "done", now)).toEqual(now);
  });
});

describe("assertCanBeParent", () => {
  it("allows top-level tasks", () => {
    expect(() => assertCanBeParent({ parentId: null })).not.toThrow();
  });

  it("rejects subtasks as parents", () => {
    expect(() => assertCanBeParent({ parentId: 1 })).toThrow(DomainError);
  });
});

describe("assertDescriptionAllowed", () => {
  it("requires a description for top-level tasks", () => {
    expect(() => assertDescriptionAllowed(false, "   ")).toThrow(DomainError);
  });

  it("allows an empty description for subtasks", () => {
    expect(() => assertDescriptionAllowed(true, "")).not.toThrow();
  });
});

describe("PRIORITY_WEIGHT", () => {
  it("orders high > medium > low", () => {
    expect(PRIORITY_WEIGHT.high).toBeGreaterThan(PRIORITY_WEIGHT.medium);
    expect(PRIORITY_WEIGHT.medium).toBeGreaterThan(PRIORITY_WEIGHT.low);
  });
});
