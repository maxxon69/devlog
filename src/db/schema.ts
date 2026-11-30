import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

// Enums come from the pure domain module so storage and validation share one source of truth.
import { TASK_PRIORITIES, TASK_STATUSES } from "../features/tasks/domain";

export const tasks = sqliteTable(
  "tasks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: text("status", { enum: TASK_STATUSES }).notNull().default("todo"),
    priority: text("priority", { enum: TASK_PRIORITIES })
      .notNull()
      .default("medium"),
    parentId: integer("parent_id").references(
      (): AnySQLiteColumn => tasks.id,
      { onDelete: "cascade" },
    ),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    index("tasks_parent_id_idx").on(t.parentId),
    index("tasks_status_idx").on(t.status),
  ],
);

export type TaskRow = typeof tasks.$inferSelect;
export type NewTaskRow = typeof tasks.$inferInsert;

// ---------------------------------------------------------------------------
// Linked repo (Code Scout): one snapshot of a public GitHub repo at a commit.
// ---------------------------------------------------------------------------

export const linkedRepos = sqliteTable("linked_repos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  owner: text("owner").notNull(),
  name: text("name").notNull(),
  branch: text("branch").notNull(),
  sha: text("sha").notNull(),
  fileCount: integer("file_count").notNull(),
  indexedFileCount: integer("indexed_file_count").notNull(),
  totalBytes: integer("total_bytes").notNull(),
  syncedAt: integer("synced_at", { mode: "timestamp_ms" }).notNull(),
});

export const repoFiles = sqliteTable(
  "repo_files",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    repoId: integer("repo_id")
      .notNull()
      .references(() => linkedRepos.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    size: integer("size").notNull(),
    /** null = indexed; otherwise why the content was not stored. */
    skipped: text("skipped"),
    content: text("content"),
  },
  (t) => [index("repo_files_repo_id_idx").on(t.repoId)],
);

export const codeBriefs = sqliteTable("code_briefs", {
  taskId: integer("task_id")
    .primaryKey()
    .references(() => tasks.id, { onDelete: "cascade" }),
  /** Snapshot commit the brief was made at; differs from the repo SHA → stale. */
  sha: text("sha").notNull(),
  brief: text("brief", { mode: "json" }).notNull(),
  trace: text("trace", { mode: "json" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export type LinkedRepoRow = typeof linkedRepos.$inferSelect;
export type RepoFileRow = typeof repoFiles.$inferSelect;
export type CodeBriefRow = typeof codeBriefs.$inferSelect;
