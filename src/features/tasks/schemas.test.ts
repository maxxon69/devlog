import { describe, expect, it } from "vitest";

import { createTaskSchema, listTasksQuerySchema, updateTaskSchema } from "./schemas";

describe("createTaskSchema", () => {
  it("applies defaults and trims text", () => {
    const result = createTaskSchema.parse({ title: "  Fix bug  ", description: " details " });
    expect(result).toMatchObject({
      title: "Fix bug",
      description: "details",
      status: "todo",
      priority: "medium",
    });
  });

  it("rejects a whitespace-only title", () => {
    const result = createTaskSchema.safeParse({ title: "   ", description: "x" });
    expect(result.success).toBe(false);
  });

  it("rejects a title over 200 characters", () => {
    expect(createTaskSchema.safeParse({ title: "a".repeat(201), description: "x" }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: "a".repeat(200), description: "x" }).success).toBe(true);
  });

  it("rejects a description over 5000 characters", () => {
    expect(createTaskSchema.safeParse({ title: "t", description: "a".repeat(5001) }).success).toBe(false);
  });

  it("requires a description for top-level tasks", () => {
    const result = createTaskSchema.safeParse({ title: "Task" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["description"]);
  });

  it("allows a subtask without a description", () => {
    expect(createTaskSchema.safeParse({ title: "Subtask", parentId: 3 }).success).toBe(true);
  });

  it("rejects unknown status and priority values", () => {
    expect(createTaskSchema.safeParse({ title: "t", description: "d", status: "blocked" }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: "t", description: "d", priority: "urgent" }).success).toBe(false);
  });
});

describe("updateTaskSchema", () => {
  it("accepts a partial update", () => {
    expect(updateTaskSchema.parse({ status: "done" })).toEqual({ status: "done" });
  });

  it("rejects an empty update", () => {
    expect(updateTaskSchema.safeParse({}).success).toBe(false);
  });

  it("drops fields that cannot be updated", () => {
    expect(updateTaskSchema.parse({ status: "done", parentId: 5, id: 9 })).toEqual({ status: "done" });
  });
});

describe("listTasksQuerySchema", () => {
  it("defaults to date, newest first", () => {
    expect(listTasksQuerySchema.parse({})).toEqual({ sort: "date", order: "desc" });
  });

  it("rejects unknown sort values", () => {
    expect(listTasksQuerySchema.safeParse({ sort: "title" }).success).toBe(false);
  });
});
