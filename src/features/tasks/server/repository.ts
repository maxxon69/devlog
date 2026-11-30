import "server-only";

import { and, asc, desc, eq, isNull, like, ne, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

import { db } from "@/db/client";
import { countTasks, insertDemoTasks } from "@/db/demo-data";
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
  count(): number {
    return countTasks(db);
  },

  /** Demo tasks from `db/demo-data.ts`; `reset` deletes all tasks first. Returns how many were inserted. */
  insertDemo(reset: boolean): number {
    return insertDemoTasks(db, { reset });
  },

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

  /** Inserts all rows in one transaction: either every row is created or none. */
  insertMany(values: NewTaskRow[]): TaskRow[] {
    return db.transaction((tx) => values.map((v) => tx.insert(tasks).values(v).returning().get()));
  },

  /**
   * Tasks (top-level and subtasks) whose title or description contains any of
   * the words, ranked by how many words match. Excludes `excludeId` and its subtasks.
   */
  searchByKeywords(words: string[], excludeId: number, limit: number): TaskRow[] {
    if (words.length === 0) return [];
    const matches = words.map((w) => {
      const pattern = `%${w}%`; // words come from the service tokenizer: letters and digits only
      return or(like(tasks.title, pattern), like(tasks.description, pattern))!;
    });
    const score = sql<number>`(${sql.join(
      matches.map((m) => sql`(case when ${m} then 1 else 0 end)`),
      sql` + `,
    )})`;
    return db
      .select()
      .from(tasks)
      .where(
        and(
          ne(tasks.id, excludeId),
          or(isNull(tasks.parentId), ne(tasks.parentId, excludeId)),
          or(...matches),
        ),
      )
      .orderBy(desc(score), desc(tasks.updatedAt))
      .limit(limit)
      .all();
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
