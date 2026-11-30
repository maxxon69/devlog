import type { AgentErrorCode } from "@/lib/errors";

import type { DecomposeRequestInput, DecomposeResponse, PrioritizeRequestInput, PrioritizeResponse } from "../schemas";

/** Error thrown for non-2xx agent responses; `code` is set for agent failures. */
export class AgentApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: AgentErrorCode,
  ) {
    super(message);
    this.name = "AgentApiError";
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new AgentApiError(res.status, json?.error ?? `Request failed (${res.status})`, json?.code);
  return json as T;
}

export const agentsApi = {
  decompose(input: DecomposeRequestInput) {
    return post<DecomposeResponse>("/api/agents/decompose", input);
  },
  prioritize(input: PrioritizeRequestInput) {
    return post<PrioritizeResponse>("/api/agents/prioritize", input);
  },
};
