import "server-only";

import { mustCover } from "../../domain";
import { type PlanAction, type PlanResult, PLAN_FOCUS_MAX, PLAN_LATER_MAX, type TaskSignals } from "../../schemas";
import type { PrioritizeInput } from "./agent";

/**
 * Deterministic stand-in for the model in mock mode: the top tasks by
 * baseScore go to focus, the remaining high-priority and stale tasks go to
 * later, so the result passes the same coverage rule as a real answer.
 */
export function mockPrioritize({ openTasks }: PrioritizeInput): { result: PlanResult } {
  const focus = openTasks.slice(0, PLAN_FOCUS_MAX);
  const later = openTasks.slice(PLAN_FOCUS_MAX).filter(mustCover).slice(0, PLAN_LATER_MAX);
  return {
    result: {
      kind: "plan",
      summary: `Ranked by priority, status, age and staleness. Start with "${focus[0].title}"; ${
        later.length ? `${later.length} more important task(s) can wait.` : "nothing else urgent is waiting."
      }`,
      focus: focus.map((t) => ({ taskId: t.id, action: actionFor(t), reason: reasonFor(t) })),
      later: later.map((t) => ({ taskId: t.id, reason: `Lower overall score today (${reasonFor(t)}).` })),
    },
  };
}

function actionFor(t: TaskSignals): PlanAction {
  if (t.status === "todo") return "start";
  if (t.stale) return "unblock";
  return t.almostDone ? "finish" : "continue";
}

function reasonFor(t: TaskSignals): string {
  const parts = [`${t.priority} priority`];
  if (t.stale) parts.push(`in progress for ${t.idleDays} days without updates`);
  else if (t.status === "in-progress") parts.push("already in progress");
  if (t.almostDone) parts.push(`${t.subtaskDoneCount}/${t.subtaskCount} subtasks done`);
  if (t.ageDays >= 7) parts.push(`open for ${t.ageDays} days`);
  return parts.join(", ");
}
