/**
 * Pure agent rules. No DB, no React — used by agent validation, the
 * `checkProposal` tool, mock results and unit tests.
 */
import {
  DomainError,
  findDuplicateTitles,
  normalizeTitle,
  PRIORITY_WEIGHT,
  type TaskListItem,
  type TaskStatus,
} from "@/features/tasks/core";

import {
  CLARIFY_MAX_ROUNDS,
  DECOMPOSE_MAX_SUBTASKS,
  DECOMPOSE_MIN_SUBTASKS,
  type DecomposeResult,
  ALMOST_DONE_RATIO,
  type PlanAction,
  type PlanResult,
  STALE_IDLE_DAYS,
  type TaskSignals,
} from "./schemas";

/** The task being decomposed and what already exists under it. */
export type DecomposeContext = {
  parent: { title: string; parentId: number | null; status: TaskStatus };
  existingSubtaskTitles: string[];
  clarifyAllowed: boolean;
};

/** Clarify questions are allowed for at most CLARIFY_MAX_ROUNDS rounds, and never after "Skip". */
export function clarifyAllowed(answeredRounds: number, force: boolean): boolean {
  return !force && answeredRounds < CLARIFY_MAX_ROUNDS;
}

/** Only a top-level task that is not done can be decomposed (checked before the agent runs). */
export function assertCanDecompose(task: { parentId: number | null; status: TaskStatus }): void {
  if (task.parentId !== null) {
    throw new DomainError("Subtasks cannot be broken down further", "taskId");
  }
  if (task.status === "done") {
    throw new DomainError("This task is already done", "taskId");
  }
}

/**
 * Domain issues in a list of proposed subtask titles: count, duplicates inside
 * the list, duplicates of existing subtasks, and copies of the parent title.
 * Messages are written for the model, which gets them back on repair.
 */
export function checkProposedTitles(titles: string[], ctx: Omit<DecomposeContext, "clarifyAllowed">): string[] {
  const issues: string[] = [];

  if (titles.length < DECOMPOSE_MIN_SUBTASKS || titles.length > DECOMPOSE_MAX_SUBTASKS) {
    issues.push(
      `Propose between ${DECOMPOSE_MIN_SUBTASKS} and ${DECOMPOSE_MAX_SUBTASKS} subtasks (got ${titles.length}). If the task needs more, ask a clarifying question about scope instead.`,
    );
  }

  const dups = findDuplicateTitles(titles, ctx.existingSubtaskTitles);
  if (dups.inBatch.length > 0) {
    issues.push(`These titles repeat inside the proposal: ${quote(dups.inBatch)}. Merge or rename them.`);
  }
  if (dups.existing.length > 0) {
    issues.push(`These subtasks already exist on the task: ${quote(dups.existing)}. Propose only missing work.`);
  }

  const parentKey = normalizeTitle(ctx.parent.title);
  const copies = titles.filter((t) => normalizeTitle(t) === parentKey);
  if (copies.length > 0) {
    issues.push(`A subtask must not repeat the task title (${quote(copies)}). Make it a concrete step.`);
  }

  return issues;
}

/** All domain issues of a decomposition result (empty = valid). */
export function checkDecomposition(result: DecomposeResult, ctx: DecomposeContext): string[] {
  if (result.kind === "clarify") {
    return ctx.clarifyAllowed
      ? []
      : ["Clarifying questions are not allowed anymore. Propose subtasks based on what you know."];
  }
  return checkProposedTitles(
    result.subtasks.map((s) => s.title),
    ctx,
  );
}

function quote(titles: string[]): string {
  return titles.map((t) => `"${t}"`).join(", ");
}

// ---------------------------------------------------------------------------
// Agent A: prioritization
// ---------------------------------------------------------------------------

const DAY_MS = 24 * 60 * 60 * 1000;

function daysBetween(fromIso: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(fromIso).getTime()) / DAY_MS));
}

/**
 * Signals for each open (todo / in-progress) top-level task, ordered by
 * `baseScore` (highest first). The model gets these from a tool instead of
 * computing ages and scores itself.
 */
export function openTaskSignals(tasks: TaskListItem[], now: Date): TaskSignals[] {
  return tasks
    .filter((t) => t.parentId === null && t.status !== "done")
    .map((t) => {
      const status = t.status as TaskSignals["status"];
      const ageDays = daysBetween(t.createdAt, now);
      const idleDays = daysBetween(t.updatedAt, now);
      const stale = status === "in-progress" && idleDays >= STALE_IDLE_DAYS;
      const almostDone = t.subtaskCount > 0 && t.subtaskDoneCount / t.subtaskCount >= ALMOST_DONE_RATIO;
      const baseScore =
        PRIORITY_WEIGHT[t.priority] * 10 +
        Math.min(ageDays, 14) * 0.5 +
        (status === "in-progress" ? 3 : 0) +
        (stale ? 4 : 0) +
        (almostDone ? 2 : 0);
      return {
        id: t.id,
        title: t.title,
        status,
        priority: t.priority,
        ageDays,
        idleDays,
        stale,
        subtaskCount: t.subtaskCount,
        subtaskDoneCount: t.subtaskDoneCount,
        almostDone,
        baseScore: Math.round(baseScore * 10) / 10,
      };
    })
    .sort((a, b) => b.baseScore - a.baseScore || a.id - b.id);
}

/** Tasks the plan must mention (in focus or later): high priority or stale in progress. */
export function mustCover(task: TaskSignals): boolean {
  return task.priority === "high" || task.stale;
}

export function actionFitsStatus(action: PlanAction, status: TaskSignals["status"]): boolean {
  return action === "start" ? status === "todo" : status === "in-progress";
}

type DraftPlan = {
  focus: { taskId: number; action: PlanAction }[];
  later: { taskId: number }[];
};

/**
 * Domain rules for a plan (used by `checkPlan` and validation): ids are open
 * top-level tasks, no task twice, action matches the status, and every
 * high-priority or stale task is covered. Returns issues for the model.
 */
export function checkPlan(plan: DraftPlan | PlanResult, openTasks: TaskSignals[]): string[] {
  const byId = new Map(openTasks.map((t) => [t.id, t]));
  const issues: string[] = [];
  const seen = new Set<number>();

  const ids = [...plan.focus.map((f) => f.taskId), ...plan.later.map((l) => l.taskId)];
  for (const id of ids) {
    if (!byId.has(id)) issues.push(`Task #${id} is not an open top-level task (it does not exist, is done, or is a subtask).`);
    if (seen.has(id)) issues.push(`Task #${id} appears more than once; list each task once, in focus or in later.`);
    seen.add(id);
  }

  for (const item of plan.focus) {
    const task = byId.get(item.taskId);
    if (task && !actionFitsStatus(item.action, task.status)) {
      issues.push(
        `Task #${task.id} is ${task.status}: action "${item.action}" does not fit (use "start" for todo; "continue", "finish" or "unblock" for in-progress).`,
      );
    }
  }

  for (const task of openTasks) {
    if (mustCover(task) && !seen.has(task.id)) {
      const why = task.stale ? `in progress without updates for ${task.idleDays} days` : "high priority";
      issues.push(`Task #${task.id} "${task.title}" is ${why}: include it in focus or in later with a reason.`);
    }
  }
  return issues;
}
