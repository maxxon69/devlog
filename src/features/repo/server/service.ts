import "server-only";

import { DomainError, NotFoundError } from "@/lib/errors";

import type { RepoSnapshot } from "../domain";
import { connectRepoSchema, type LinkedRepoDto, parseRepoUrl } from "../schemas";
import { fetchSnapshot } from "./github";
import { type LinkedRepoRow, repoRepository } from "./repository";

const githubDeps = () => ({ token: process.env.GITHUB_TOKEN || undefined });

function toDto(row: LinkedRepoRow): LinkedRepoDto {
  return {
    owner: row.owner,
    name: row.name,
    branch: row.branch,
    sha: row.sha,
    fileCount: row.fileCount,
    indexedFileCount: row.indexedFileCount,
    totalBytes: row.totalBytes,
    syncedAt: row.syncedAt.toISOString(),
  };
}

export type StoredBrief = { taskId: number; sha: string; brief: unknown; trace: unknown; createdAt: string; stale: boolean };

export const repoService = {
  get(): LinkedRepoDto | null {
    const row = repoRepository.getLinked();
    return row ? toDto(row) : null;
  },

  async connect(raw: unknown): Promise<LinkedRepoDto> {
    const input = connectRepoSchema.parse(raw);
    const ref = parseRepoUrl(input.url)!;
    const snapshot = await fetchSnapshot({ ...ref, branch: input.branch ?? ref.branch }, githubDeps());
    const current = repoRepository.getLinked();
    const sameRepo = current?.owner === snapshot.owner && current?.name === snapshot.name;
    return toDto(repoRepository.replace(snapshot, sameRepo));
  },

  async resync(): Promise<LinkedRepoDto> {
    const current = repoRepository.getLinked();
    if (!current) throw new NotFoundError("No repo is linked");
    const snapshot = await fetchSnapshot(
      { owner: current.owner, name: current.name, branch: current.branch },
      githubDeps(),
    );
    return toDto(repoRepository.replace(snapshot, true));
  },

  disconnect(): void {
    repoRepository.deleteAll();
  },

  /** Snapshot for an agent run; 400 when nothing is linked. */
  requireSnapshot(): RepoSnapshot {
    const row = repoRepository.getLinked();
    if (!row) throw new DomainError("Link a GitHub repo first", "repo");
    return repoRepository.loadSnapshot(row);
  },

  getBrief(taskId: number): StoredBrief | null {
    const row = repoRepository.getBrief(taskId);
    if (!row) return null;
    const repo = repoRepository.getLinked();
    return { ...row, createdAt: row.createdAt.toISOString(), stale: repo?.sha !== row.sha };
  },

  saveBrief(taskId: number, sha: string, brief: unknown, trace: unknown): StoredBrief {
    const row = repoRepository.saveBrief(taskId, sha, brief, trace);
    return { ...row, createdAt: row.createdAt.toISOString(), stale: false };
  },
};
