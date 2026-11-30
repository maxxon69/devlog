import { beforeEach, describe, expect, it, vi } from "vitest";

// Separate SQLite file for this test file (set before the DB client is imported).
vi.hoisted(() => {
  process.env.DATABASE_URL = "./data/test/tasks-service.db";
});

import { DomainError } from "../domain";
import { tasksService } from "./service";

beforeEach(() => {
  for (const task of tasksService.list()) tasksService.delete(task.id);
});

describe("tasksService.createSubtasks", () => {
  const parent = () => tasksService.create({ title: "Add Google login", description: "OAuth sign-in." });

  it("creates all subtasks as todo under the parent", () => {
    const { id } = parent();
    const created = tasksService.createSubtasks(id, {
      subtasks: [{ title: "Register app", priority: "high" }, { title: "Handle callback", description: "Exchange the code." }],
    });

    expect(created.map((t) => [t.title, t.status, t.priority, t.parentId])).toEqual([
      ["Register app", "todo", "high", id],
      ["Handle callback", "todo", "medium", id],
    ]);
    expect(tasksService.get(id).subtasks).toHaveLength(2);
  });

  it("creates nothing when one title duplicates an existing subtask", () => {
    const { id } = parent();
    tasksService.create({ title: "Register app", parentId: id });

    expect(() =>
      tasksService.createSubtasks(id, { subtasks: [{ title: "Handle callback" }, { title: "register app!" }] }),
    ).toThrow(/already exists/);
    expect(tasksService.get(id).subtasks.map((s) => s.title)).toEqual(["Register app"]);
  });

  it("rejects a done parent", () => {
    const done = tasksService.create({ title: "Ship", description: "Release.", status: "done" });
    expect(() => tasksService.createSubtasks(done.id, { subtasks: [{ title: "Late step" }] })).toThrow(DomainError);
  });

  it("validates the batch size", () => {
    const { id } = parent();
    expect(() => tasksService.createSubtasks(id, { subtasks: [] })).toThrow();
    const nine = Array.from({ length: 9 }, (_, i) => ({ title: `Step ${i}` }));
    expect(() => tasksService.createSubtasks(id, { subtasks: nine })).toThrow();
  });
});

describe("tasksService.findRelated", () => {
  it("finds other tasks by keywords, excluding the task and its subtasks", () => {
    const task = tasksService.create({ title: "Add Google login", description: "OAuth sign-in." });
    tasksService.create({ title: "OAuth callback", parentId: task.id });
    const other = tasksService.create({ title: "Shared OAuth config", description: "Provider settings." });
    tasksService.create({ title: "Fix CSV export", description: "Too slow." });

    expect(tasksService.findRelated(task.id, "google oauth").map((t) => t.id)).toEqual([other.id]);
  });
});

describe("tasksService.loadDemo", () => {
  it("loads demo tasks into an empty board", () => {
    const { inserted, replaced } = tasksService.loadDemo({});
    expect(replaced).toBe(0);
    expect(inserted).toBeGreaterThan(5);
    expect(tasksService.list().map((t) => t.title)).toContain("Episodes render in 16:9 instead of 9:16");
  });

  it("refuses a non-empty board without reset, and replaces everything with reset", () => {
    tasksService.create({ title: "My real task", description: "Keep me?" });

    expect(() => tasksService.loadDemo({})).toThrow(DomainError);
    expect(tasksService.list()).toHaveLength(1);

    const { replaced } = tasksService.loadDemo({ reset: true });
    expect(replaced).toBe(1);
    expect(tasksService.list().map((t) => t.title)).not.toContain("My real task");
  });
});
