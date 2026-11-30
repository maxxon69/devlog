import "server-only";

import { and, asc, desc, eq, isNull, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

import { db } from "@/db/client";
import { type NewTaskRow, type TaskRow, tasks } from "@/db/schema";

import { PRIORITY_WEIGHT, type TaskStatus } from "../domain";
import type { SortOrder, TaskSort } from "../schemas";

export type { TaskRow };

export type TaskListRow = TaskRow & { subtaskCount: number; subtaskDoneCount: number };

const subtasks = alias(tasks, "subtasks");

const priorityWeight = sql<number>`case ${tasks.priority} ${sql.join(
  Object.entries(PRIORITY_WEIGHT).map(([p, w]) => sql`when ${p} then ${w}`),
  sql` `,
)} end`;

function orderBy(sort: TaskSort, order: SortOrder): SQL[] {
  const dir = order === "asc" ? asc : desc;
  if (sort === "priority") {
    // Same priority: oldest first, so long-waiting tasks don't sink.
    return [dir(priorityWeight), asc(tasks.createdAt), asc(tasks.id)];
  }
  return [dir(tasks.createdAt), dir(tasks.id)];
}

export const tasksRepository = {
  /** Top-level tasks with subtask counters. */
  listTopLevel(filter: { status?: TaskStatus; sort: TaskSort; order: SortOrder }): TaskListRow[] {
    return db
      .select({
        ...tasksColumns(),
        subtaskCount: sql<number>`count(${subtasks.id})`,
        subtaskDoneCount: sql<number>`coalesce(sum(case when ${subtasks.status} = 'done' then 1 else 0 end), 0)`,
      })
      .from(tasks)
      .leftJoin(subtasks, eq(subtasks.parentId, tasks.id))
      .where(and(isNull(tasks.parentId), filter.status ? eq(tasks.status, filter.status) : undefined))
      .groupBy(tasks.id)
      .orderBy(...orderBy(filter.sort, filter.order))
      .all();
  },

  findById(id: number): TaskRow | undefined {
    return db.select().from(tasks).where(eq(tasks.id, id)).get();
  },

  listSubtasks(parentId: number): TaskRow[] {
    return db
      .select()
      .from(tasks)
      .where(eq(tasks.parentId, parentId))
      .orderBy(asc(tasks.createdAt), asc(tasks.id))
      .all();
  },

  countSubtasks(parentId: number): number {
    const row = db
      .select({ value: sql<number>`count(*)` })
      .from(tasks)
      .where(eq(tasks.parentId, parentId))
      .get();
    return row?.value ?? 0;
  },

  insert(values: NewTaskRow): TaskRow {
    return db.insert(tasks).values(values).returning().get();
  },

  update(id: number, values: Partial<NewTaskRow>): TaskRow | undefined {
    return db.update(tasks).set(values).where(eq(tasks.id, id)).returning().get();
  },

  /** Deletes the task; subtasks go with it (ON DELETE CASCADE). */
  delete(id: number): boolean {
    return db.delete(tasks).where(eq(tasks.id, id)).run().changes > 0;
  },
};

function tasksColumns() {
  return {
    id: tasks.id,
    title: tasks.title,
    description: tasks.description,
    status: tasks.status,
    priority: tasks.priority,
    parentId: tasks.parentId,
    createdAt: tasks.createdAt,
    updatedAt: tasks.updatedAt,
    completedAt: tasks.completedAt,
  };
}
