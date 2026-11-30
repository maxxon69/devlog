import type { ConnectRepoInput, LinkedRepoDto } from "../schemas";

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.fieldErrors?.url?.[0] ?? json?.error ?? `Request failed (${res.status})`);
  return json as T;
}

export const repoApi = {
  get: () => request<{ repo: LinkedRepoDto | null }>("GET", "/api/repo").then((r) => r.repo),
  connect: (input: ConnectRepoInput) =>
    request<{ repo: LinkedRepoDto }>("PUT", "/api/repo", input).then((r) => r.repo),
  resync: () => request<{ repo: LinkedRepoDto }>("POST", "/api/repo/resync").then((r) => r.repo),
  disconnect: () => request<void>("DELETE", "/api/repo"),
};
