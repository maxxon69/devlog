import "server-only";

import { DomainError } from "@/lib/errors";

import { looksBinary, planSnapshot, type RepoSnapshot } from "../domain";

const API = "https://api.github.com";
const RAW = "https://raw.githubusercontent.com";
const FILE_CONCURRENCY = 8;
/** Whole snapshot (REST calls + file downloads) must finish within this time. */
export const SNAPSHOT_TIMEOUT_MS = 45_000;

export type GithubDeps = {
  fetch?: typeof fetch;
  /** Optional; raises the REST rate limit from 60 to 5000 requests/hour. */
  token?: string;
  timeoutMs?: number;
};

/** A GitHub request failed in a way the user can act on (maps to HTTP 400 with this message). */
export class GithubError extends DomainError {
  constructor(message: string) {
    super(message, "url");
    this.name = "GithubError";
  }
}

/**
 * Downloads a snapshot of a public repo at the head of `branch` (default: the
 * repo's default branch): 3 REST calls + one raw download per indexed file.
 */
export async function fetchSnapshot(
  ref: { owner: string; name: string; branch?: string },
  deps: GithubDeps = {},
): Promise<RepoSnapshot> {
  const baseFetch = deps.fetch ?? fetch;
  const timeoutMs = deps.timeoutMs ?? SNAPSHOT_TIMEOUT_MS;
  const signal = AbortSignal.timeout(timeoutMs);
  const doFetch = async (url: string, init: RequestInit) => {
    try {
      return await baseFetch(url, { ...init, signal });
    } catch (err) {
      if (signal.aborted) throw new GithubError(`GitHub did not respond within ${timeoutMs / 1000}s, try again`);
      throw new GithubError(`Could not reach GitHub: ${(err as Error).message}`);
    }
  };
  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "devlog-linked-repo",
  };
  if (deps.token) headers.authorization = `Bearer ${deps.token}`;

  const api = async <T>(path: string): Promise<T> => {
    const res = await doFetch(`${API}${path}`, { headers });
    if (res.ok) return (await res.json()) as T;
    throw toGithubError(res, `${ref.owner}/${ref.name}`);
  };

  const repo = await api<{ private: boolean; default_branch: string }>(`/repos/${ref.owner}/${ref.name}`);
  if (repo.private) throw new GithubError("Only public repositories can be linked");
  const branch = ref.branch ?? repo.default_branch;

  const commit = await api<{ sha: string }>(
    `/repos/${ref.owner}/${ref.name}/commits/${encodeURIComponent(branch)}`,
  );
  const tree = await api<{
    truncated: boolean;
    tree: { path: string; type: string; size?: number }[];
  }>(`/repos/${ref.owner}/${ref.name}/git/trees/${commit.sha}?recursive=1`);
  if (tree.truncated) throw new GithubError("Repo too large for Linked repo: GitHub truncated the file tree");

  const plan = planSnapshot(
    tree.tree.filter((e) => e.type === "blob").map((e) => ({ path: e.path, size: e.size ?? 0 })),
  );
  if (!plan.ok) throw new GithubError(plan.reason);

  const files = new Map<string, string>();
  const toFetch = plan.tree.filter((e) => e.skipped === null);
  await runPool(toFetch, FILE_CONCURRENCY, async (entry) => {
    const url = `${RAW}/${ref.owner}/${ref.name}/${commit.sha}/${entry.path.split("/").map(encodeURIComponent).join("/")}`;
    const res = await doFetch(url, { headers: { "user-agent": headers["user-agent"] } });
    if (!res.ok) throw new GithubError(`Could not download ${entry.path} (HTTP ${res.status})`);
    const content = await res.text();
    if (looksBinary(content)) entry.skipped = "binary";
    else files.set(entry.path, content);
  });

  return { owner: ref.owner, name: ref.name, branch, sha: commit.sha, tree: plan.tree, files };
}

function toGithubError(res: Response, repo: string): GithubError {
  if (res.status === 404) return new GithubError(`Repository or branch not found: ${repo} (private repos are not supported)`);
  if ((res.status === 403 || res.status === 429) && res.headers.get("x-ratelimit-remaining") === "0") {
    const reset = Number(res.headers.get("x-ratelimit-reset"));
    const at = reset ? new Date(reset * 1000).toISOString().slice(11, 16) + " UTC" : "later";
    return new GithubError(`GitHub rate limit reached, try again at ${at} or set GITHUB_TOKEN`);
  }
  return new GithubError(`GitHub request failed (HTTP ${res.status})`);
}

async function runPool<T>(items: T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) await work(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
}
