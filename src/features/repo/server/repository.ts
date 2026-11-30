import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { codeBriefs, type LinkedRepoRow, linkedRepos, repoFiles } from "@/db/schema";

import type { RepoSnapshot, SkipReason, TreeEntry } from "../domain";

export type { LinkedRepoRow };

/** Single-row table: the workspace has at most one linked repo. */
export const repoRepository = {
  getLinked(): LinkedRepoRow | undefined {
    return db.select().from(linkedRepos).limit(1).get();
  },

  loadSnapshot(repo: LinkedRepoRow): RepoSnapshot {
    const rows = db.select().from(repoFiles).where(eq(repoFiles.repoId, repo.id)).all();
    const tree: TreeEntry[] = rows
      .map((r) => ({ path: r.path, size: r.size, skipped: (r.skipped as SkipReason | null) ?? null }))
      .sort((a, b) => a.path.localeCompare(b.path));
    const files = new Map(rows.filter((r) => r.content !== null).map((r) => [r.path, r.content as string]));
    return { owner: repo.owner, name: repo.name, branch: repo.branch, sha: repo.sha, tree, files };
  },

  /**
   * Replaces the snapshot in one transaction. Briefs are kept only when the
   * same repo is resynced (they become stale); linking another repo drops them.
   */
  replace(snapshot: RepoSnapshot, keepBriefs: boolean): LinkedRepoRow {
    return db.transaction((tx) => {
      tx.delete(linkedRepos).run();
      if (!keepBriefs) tx.delete(codeBriefs).run();
      const indexed = snapshot.tree.filter((e) => e.skipped === null && snapshot.files.has(e.path));
      const repo = tx
        .insert(linkedRepos)
        .values({
          owner: snapshot.owner,
          name: snapshot.name,
          branch: snapshot.branch,
          sha: snapshot.sha,
          fileCount: snapshot.tree.length,
          indexedFileCount: indexed.length,
          totalBytes: indexed.reduce((sum, e) => sum + e.size, 0),
          syncedAt: new Date(),
        })
        .returning()
        .get();
      for (const entry of snapshot.tree) {
        tx.insert(repoFiles)
          .values({
            repoId: repo.id,
            path: entry.path,
            size: entry.size,
            skipped: entry.skipped,
            content: snapshot.files.get(entry.path) ?? null,
          })
          .run();
      }
      return repo;
    });
  },

  /** Disconnect: snapshot (files cascade) and all briefs. */
  deleteAll(): void {
    db.transaction((tx) => {
      tx.delete(codeBriefs).run();
      tx.delete(linkedRepos).run();
    });
  },

  getBrief(taskId: number) {
    return db.select().from(codeBriefs).where(eq(codeBriefs.taskId, taskId)).get();
  },

  saveBrief(taskId: number, sha: string, brief: unknown, trace: unknown) {
    const row = { taskId, sha, brief, trace, createdAt: new Date() };
    db.insert(codeBriefs)
      .values(row)
      .onConflictDoUpdate({ target: codeBriefs.taskId, set: { sha, brief, trace, createdAt: row.createdAt } })
      .run();
    return row;
  },
};
