/**
 * Pure agent rules. No DB, no React — used by agent validation, the
 * `checkProposal` tool, mock results and unit tests.
 */
import {
  DomainError,
  findDuplicateTitles,
  normalizeTitle,
  type TaskStatus,
} from "@/features/tasks/core";

import {
  CLARIFY_MAX_ROUNDS,
  DECOMPOSE_MAX_SUBTASKS,
  DECOMPOSE_MIN_SUBTASKS,
  type DecomposeResult,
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
