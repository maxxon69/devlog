import { beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = "./data/test/decompose-route.db";
  process.env.AI_MOCK = "true";
});

import { tasksService } from "@/features/tasks/server";

import { POST as applySubtasks } from "../../tasks/[id]/subtasks/route";
import { POST as decompose } from "./route";

const post = (body: unknown) =>
  new Request("http://test/api/agents/decompose", { method: "POST", body: JSON.stringify(body) }) as never;

beforeEach(() => {
  for (const task of tasksService.list()) tasksService.delete(task.id);
});

describe("POST /api/agents/decompose (mock mode) → POST /api/tasks/[id]/subtasks", () => {
  it("clarify → answers → proposal → apply creates the subtasks", async () => {
    const task = tasksService.create({ title: "Fix bug", description: "Broken" });

    const first = await decompose(post({ taskId: task.id }));
    expect(first.status).toBe(200);
    const clarify = await first.json();
    expect(clarify).toMatchObject({ mock: true, result: { kind: "clarify" }, trace: { agent: "decompose" } });

    const answers = clarify.result.questions.map((q: { question: string }) => ({ question: q.question, answer: "Login page" }));
    const second = await (await decompose(post({ taskId: task.id, clarifications: [answers] }))).json();
    expect(second.result.kind).toBe("subtasks");

    const picked = second.result.subtasks.slice(0, 2).map(({ title, priority }: { title: string; priority: string }) => ({ title, priority }));
    const apply = await applySubtasks(
      new Request("http://test", { method: "POST", body: JSON.stringify({ subtasks: picked }) }) as never,
      { params: Promise.resolve({ id: String(task.id) }) } as never,
    );
    expect(apply.status).toBe(201);
    expect(tasksService.get(task.id).subtasks).toHaveLength(2);

    // Applying the same titles again is rejected as duplicates.
    const again = await applySubtasks(
      new Request("http://test", { method: "POST", body: JSON.stringify({ subtasks: picked }) }) as never,
      { params: Promise.resolve({ id: String(task.id) }) } as never,
    );
    expect(again.status).toBe(400);
    expect((await again.json()).fieldErrors.subtasks[0]).toMatch(/already exists/);
  });

  it("maps request and domain errors to 400/404", async () => {
    const done = tasksService.create({ title: "Ship", description: "Release v1.", status: "done" });
    expect((await decompose(post({ taskId: done.id }))).status).toBe(400);
    expect((await decompose(post({ taskId: 999_999 }))).status).toBe(404);
    expect((await decompose(post({}))).status).toBe(400);
  });
});
