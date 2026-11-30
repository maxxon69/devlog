import { beforeEach, describe, expect, it, vi } from "vitest";

// Real tasks service on a separate SQLite file (set before the DB client is imported).
vi.hoisted(() => {
  process.env.DATABASE_URL = "./data/test/decompose-agent.db";
});

import { DomainError } from "@/features/tasks/core";
import { tasksService } from "@/features/tasks/server";
import { AgentError } from "@/lib/errors";

import type { DecomposeResult } from "../../schemas";
import { scriptedModel, type ScriptedResponse } from "../test-utils";
import { runDecompose } from "./agent";

function resetTasks() {
  for (const task of tasksService.list()) tasksService.delete(task.id);
}

function createTask(title: string, description: string, extra: { status?: "todo" | "done" } = {}) {
  return tasksService.create({ title, description, ...extra });
}

const sub = (title: string, priority = "medium") => ({ title, description: `Do: ${title}`, priority, rationale: "Needed." });
const subtasksAnswer = (...titles: string[]) => ({ json: { result: { kind: "subtasks", subtasks: titles.map((t) => sub(t)) } } });
const clarifyAnswer = { json: { result: { kind: "clarify", questions: [{ question: "Which bug?", options: ["Login", "Export"] }] } } };

/** The agent is forced to call getTask first. */
const readTask: ScriptedResponse = { toolCalls: [{ name: "getTask", input: {} }] };

function run(request: object, responses: ScriptedResponse[]) {
  const model = scriptedModel(responses);
  return { model, promise: runDecompose(request, { model }) };
}

async function agentError(promise: Promise<unknown>) {
  const err = await promise.catch((e: unknown) => e);
  expect(err).toBeInstanceOf(AgentError);
  return err as AgentError;
}

beforeEach(resetTasks);

describe("decompose agent", () => {
  it("asks for clarification on a vague task, after reading it", async () => {
    const task = createTask("Fix bug", "It is broken");
    const { promise } = run({ taskId: task.id }, [
      readTask,
      { toolCalls: [{ name: "findRelatedTasks", input: { query: "bug broken" } }] },
      clarifyAnswer,
    ]);
    const { output, trace } = await promise;

    expect(output.kind).toBe("clarify");
    const tools = trace.steps.flatMap((s) => s.toolCalls);
    expect(tools.map((t) => t.name)).toEqual(["getTask", "findRelatedTasks"]);
    expect(tools[0].output).toMatchObject({ id: task.id, title: "Fix bug", existingSubtasks: [] });
  });

  it("forces getTask as the first step", async () => {
    const task = createTask("Fix bug", "It is broken");
    const { model, promise } = run({ taskId: task.id }, [readTask, clarifyAnswer]);
    await promise;
    expect(model.doGenerateCalls[0].toolChoice).toEqual({ type: "tool", toolName: "getTask" });
    expect(model.doGenerateCalls[1].toolChoice).toEqual({ type: "auto" });
  });

  it("proposes subtasks for a clear task, checked with checkProposal", async () => {
    const task = createTask("Add Google login", "Users sign in with Google OAuth; store the profile; show avatar.");
    const { promise } = run({ taskId: task.id }, [
      readTask,
      { toolCalls: [{ name: "checkProposal", input: { titles: ["Register OAuth app", "Handle callback"] } }] },
      subtasksAnswer("Register OAuth app", "Handle callback"),
    ]);
    const { output, trace } = await promise;

    expect(output).toMatchObject({ kind: "subtasks", subtasks: [{ title: "Register OAuth app" }, { title: "Handle callback" }] });
    expect(trace.steps[1].toolCalls[0].output).toEqual({ ok: true, issues: [] });
    expect(trace.repairAttempted).toBe(false);
  });

  it("finds related tasks through the tasks service", async () => {
    const task = createTask("Add Google login", "OAuth sign-in with Google.");
    const related = createTask("Set up OAuth provider config", "Shared OAuth settings for all providers.");
    createTask("Fix export", "CSV export is slow.");
    const { promise } = run({ taskId: task.id }, [
      readTask,
      { toolCalls: [{ name: "findRelatedTasks", input: { query: "oauth google" } }] },
      subtasksAnswer("Register app", "Handle callback"),
    ]);
    const { trace } = await promise;
    expect(trace.steps[1].toolCalls[0].output).toEqual([
      { id: related.id, title: related.title, status: "todo", isSubtask: false },
    ]);
  });

  it("repairs a proposal that duplicates an existing subtask", async () => {
    const task = createTask("Add Google login", "OAuth sign-in with Google.");
    tasksService.create({ title: "Register OAuth app", parentId: task.id });
    const { model, promise } = run({ taskId: task.id }, [
      readTask,
      subtasksAnswer("register oauth app", "Handle callback"),
      subtasksAnswer("Handle callback", "Store profile"),
    ]);
    const { output, trace } = await promise;

    expect(output.kind === "subtasks" && output.subtasks.map((s) => s.title)).toEqual(["Handle callback", "Store profile"]);
    expect(trace.repairIssues).toEqual([expect.stringContaining("already exist")]);
    expect(JSON.stringify(model.doGenerateCalls.at(-1)?.prompt)).toContain("already exist");
  });

  it("repairs duplicate titles inside the proposal", async () => {
    const task = createTask("Add Google login", "OAuth sign-in with Google.");
    const { promise } = run({ taskId: task.id }, [
      readTask,
      subtasksAnswer("Write tests", "write tests!"),
      subtasksAnswer("Write unit tests", "Write e2e test"),
    ]);
    const { trace } = await promise;
    expect(trace.repairIssues[0]).toMatch(/repeat inside the proposal/);
  });

  it("fails with invalid_output when the output is broken twice", async () => {
    const task = createTask("Add Google login", "OAuth sign-in with Google.");
    const { promise } = run({ taskId: task.id }, [readTask, { text: "Sure! Here are the subtasks: 1. login" }, { json: { result: { kind: "subtasks", subtasks: [] } } }]);
    const err = await agentError(promise);
    expect(err.code).toBe("invalid_output");
  });

  it("rejects a schema-invalid proposal (too many subtasks) and repairs it", async () => {
    const task = createTask("Add Google login", "OAuth sign-in with Google.");
    const nine = Array.from({ length: 9 }, (_, i) => `Step ${i + 1}`);
    const { promise } = run({ taskId: task.id }, [readTask, subtasksAnswer(...nine), subtasksAnswer("Step 1", "Step 2")]);
    const { trace } = await promise;
    expect(trace.repairAttempted).toBe(true);
  });

  describe("clarify limit", () => {
    const rounds = [[{ question: "Which bug?", answer: "Login" }], [{ question: "Which browser?", answer: "Safari" }]];

    it("after 2 answered rounds, only subtasks are accepted", async () => {
      const task = createTask("Fix bug", "It is broken");
      const { model, promise } = run({ taskId: task.id, clarifications: rounds }, [
        readTask,
        clarifyAnswer,
        subtasksAnswer("Reproduce on Safari", "Fix login"),
      ]);
      const { output, trace } = await promise;

      expect(output.kind).toBe("subtasks");
      expect(trace.repairAttempted).toBe(true);
      // The model is not even offered the clarify branch.
      const call = model.doGenerateCalls[0];
      expect(JSON.stringify(call.responseFormat)).not.toContain("clarify");
      expect(JSON.stringify(call.prompt)).toContain("A: Safari");
      expect(JSON.stringify(call.prompt)).toContain("no longer allowed");
    });

    it("force skips clarification", async () => {
      const task = createTask("Fix bug", "It is broken");
      const { model, promise } = run({ taskId: task.id, force: true }, [
        readTask,
        subtasksAnswer("Reproduce the bug", "Fix it"),
      ]);
      await promise;
      expect(JSON.stringify(model.doGenerateCalls[0].responseFormat)).not.toContain("clarify");
      expect(JSON.stringify(model.doGenerateCalls[0].prompt)).toContain("skip clarification");
    });

    it("rejects more than 2 rounds in the request", async () => {
      const task = createTask("Fix bug", "It is broken");
      const { promise } = run({ taskId: task.id, clarifications: [...rounds, ...rounds] }, []);
      await expect(promise).rejects.toThrow();
    });
  });

  describe("before the model runs", () => {
    it("rejects a done task", async () => {
      const task = createTask("Ship it", "Release v1 to production.", { status: "done" });
      const { model, promise } = run({ taskId: task.id }, []);
      await expect(promise).rejects.toBeInstanceOf(DomainError);
      expect(model.doGenerateCalls).toHaveLength(0);
    });

    it("rejects a subtask", async () => {
      const task = createTask("Parent", "Parent task.");
      const child = tasksService.create({ title: "Child", parentId: task.id });
      await expect(run({ taskId: child.id }, []).promise).rejects.toBeInstanceOf(DomainError);
    });
  });
});

describe("decompose mock mode", () => {
  const mock = (request: object) => runDecompose(request, { mock: true });

  it("asks to clarify a vague task", async () => {
    const task = createTask("Fix bug", "It is broken");
    const { output, trace } = await mock({ taskId: task.id });
    expect(output.kind).toBe("clarify");
    expect(trace.mock).toBe(true);
  });

  it("proposes subtasks once clarifications are answered or skipped", async () => {
    const task = createTask("Fix bug", "It is broken");
    const answered = await mock({ taskId: task.id, clarifications: [[{ question: "Which?", answer: "Login" }]] });
    const skipped = await mock({ taskId: task.id, force: true });
    expect(answered.output.kind).toBe("subtasks");
    expect(skipped.output.kind).toBe("subtasks");
  });

  it("writes in the task's language and skips existing subtasks", async () => {
    const task = createTask("Додати експорт у CSV", "Користувачі хочуть вивантажувати всі задачі у CSV з фільтрами.");
    tasksService.create({ title: "Покрити тестами", parentId: task.id });
    const { output } = await mock({ taskId: task.id });

    const titles = (output as Extract<DecomposeResult, { kind: "subtasks" }>).subtasks.map((s) => s.title);
    expect(titles.length).toBeGreaterThanOrEqual(2);
    expect(titles.every((t) => /\p{Script=Cyrillic}/u.test(t))).toBe(true);
    expect(titles).not.toContain("Покрити тестами");
  });
});
