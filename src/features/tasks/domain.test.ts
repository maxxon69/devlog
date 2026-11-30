import { describe, expect, it } from "vitest";

import {
  assertCanAddSubtasks,
  assertCanBeParent,
  assertDescriptionAllowed,
  completedAtAfter,
  DomainError,
  findDuplicateTitles,
  keywordsFrom,
  normalizeTitle,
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

describe("normalizeTitle", () => {
  it("ignores case, punctuation and extra spaces", () => {
    expect(normalizeTitle("  Write  Tests!! ")).toBe("write tests");
    expect(normalizeTitle("Add API: /tasks")).toBe("add api tasks");
  });

  it("keeps non-Latin letters", () => {
    expect(normalizeTitle("Написати Тести.")).toBe("написати тести");
  });
});

describe("findDuplicateTitles", () => {
  it("reports repeats inside the batch once", () => {
    expect(findDuplicateTitles(["Write tests", "write tests.", "WRITE TESTS", "Deploy"])).toEqual({
      inBatch: ["write tests."],
      existing: [],
    });
  });

  it("reports titles that match existing ones", () => {
    expect(findDuplicateTitles(["Deploy!", "Docs"], ["deploy"])).toEqual({ inBatch: [], existing: ["Deploy!"] });
  });
});

describe("assertCanAddSubtasks", () => {
  const parent = { parentId: null, status: "todo" as const };

  it("allows 1–8 unique new subtasks", () => {
    expect(() => assertCanAddSubtasks(parent, ["One"], [])).not.toThrow();
    expect(() => assertCanAddSubtasks(parent, Array.from({ length: 8 }, (_, i) => `Step ${i}`), [])).not.toThrow();
  });

  it("rejects an empty batch or more than 8", () => {
    expect(() => assertCanAddSubtasks(parent, [], [])).toThrow(DomainError);
    expect(() => assertCanAddSubtasks(parent, Array.from({ length: 9 }, (_, i) => `Step ${i}`), [])).toThrow(
      /between 1 and 8/,
    );
  });

  it("rejects a done parent and a subtask parent", () => {
    expect(() => assertCanAddSubtasks({ parentId: null, status: "done" }, ["One"], [])).toThrow(/done task/);
    expect(() => assertCanAddSubtasks({ parentId: 3, status: "todo" }, ["One"], [])).toThrow(DomainError);
  });

  it("rejects duplicates inside the batch and with existing subtasks", () => {
    expect(() => assertCanAddSubtasks(parent, ["Docs", "docs"], [])).toThrow(/Duplicate subtask: docs/);
    expect(() => assertCanAddSubtasks(parent, ["Write docs"], ["write docs."])).toThrow(/already exists/);
  });
});

describe("keywordsFrom", () => {
  it("extracts unique words of 3+ letters, lowercased", () => {
    expect(keywordsFrom("Add OAuth login to the API, oauth again")).toEqual(["add", "oauth", "login", "the", "api", "again"]);
  });

  it("caps the number of keywords", () => {
    expect(keywordsFrom("alpha beta gamma delta", 2)).toEqual(["alpha", "beta"]);
  });
});
