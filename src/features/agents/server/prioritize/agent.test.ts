import { beforeEach, describe, expect, it, vi } from "vitest";

// Real tasks service on a separate SQLite file (set before the DB client is imported).
vi.hoisted(() => {
  process.env.DATABASE_URL = "./data/test/prioritize-agent.db";
});

import { tasksService } from "@/features/tasks/server";
import { AgentError } from "@/lib/errors";

import { checkPlan } from "../../domain";
import { scriptedModel, type ScriptedResponse } from "../test-utils";
import { runPrioritize } from "./agent";

function resetTasks() {
  for (const task of tasksService.list()) tasksService.delete(task.id);
}

const list: ScriptedResponse = { toolCalls: [{ name: "listOpenTasks", input: {} }] };
const plan = (focus: object[], later: object[] = []) => ({
  json: { result: { kind: "plan", summary: "Because.", focus, later } },
});

describe("runPrioritize", () => {
  beforeEach(resetTasks);

  it("answers empty with no model call when there are no open tasks", async () => {
    tasksService.create({ title: "Shipped", description: "Done already", status: "done" });
    const model = scriptedModel([list]);
    const { output, trace } = await runPrioritize({}, { model });
    expect(output.kind).toBe("empty");
    expect(trace.steps).toHaveLength(0);
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  it("returns a valid plan after listing tasks", async () => {
    const a = tasksService.create({ title: "Fix login", description: "OAuth fails", priority: "high" });
    const { output, trace, tasks } = await runPrioritize(
      { note: "I have 2 hours" },
      { model: scriptedModel([list, plan([{ taskId: a.id, action: "start", reason: "High priority." }])]) },
    );
    expect(output.kind).toBe("plan");
    expect(tasks.map((t) => t.id)).toEqual([a.id]);
    expect(trace.steps[0].toolCalls[0].name).toBe("listOpenTasks");
  });

  it("repairs a plan with a hallucinated id and a missing high-priority task", async () => {
    const a = tasksService.create({ title: "Fix login", description: "OAuth fails", priority: "high" });
    const b = tasksService.create({ title: "Write docs", description: "README", priority: "low" });
    const { output, trace } = await runPrioritize(
      {},
      {
        model: scriptedModel([
          list,
          plan([{ taskId: 999, action: "start", reason: "Made up." }, { taskId: b.id, action: "start", reason: "Easy." }]),
          plan([{ taskId: a.id, action: "start", reason: "High priority." }], [{ taskId: b.id, reason: "Low." }]),
        ]),
      },
    );
    expect(output.kind).toBe("plan");
    expect(trace.repairAttempted).toBe(true);
    expect(trace.repairIssues.join(" ")).toMatch(/#999/);
    expect(trace.repairIssues.join(" ")).toMatch(new RegExp(`#${a.id}.*high priority`));
  });

  it("fails with invalid_output when the repair is still invalid", async () => {
    const a = tasksService.create({ title: "Fix login", description: "OAuth fails", status: "in-progress" });
    const bad = plan([{ taskId: a.id, action: "start", reason: "Wrong action for in-progress." }]);
    const err = await runPrioritize({}, { model: scriptedModel([list, bad, bad]) }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AgentError);
    expect((err as AgentError).code).toBe("invalid_output");
  });

  it("mock mode returns a plan that passes the rules", async () => {
    for (const p of ["high", "high", "medium", "low", "high"] as const) {
      tasksService.create({ title: `Task ${p} ${Math.random()}`, description: "Some work", priority: p });
    }
    const { output, tasks, trace } = await runPrioritize({}, { mock: true });
    expect(trace.mock).toBe(true);
    expect(output.kind).toBe("plan");
    if (output.kind === "plan") {
      expect(output.focus).toHaveLength(3);
      expect(checkPlan(output, tasks)).toEqual([]);
    }
  });
});
