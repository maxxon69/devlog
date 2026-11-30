"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { StoredCodeBrief } from "../code-brief";
import { AgentApiError } from "./api-client";

const briefKey = (taskId: number) => ["code-brief", taskId] as const;

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new AgentApiError(res.status, json?.error ?? `Request failed (${res.status})`, json?.code);
  return json as T;
}

export function useCodeBrief(taskId: number) {
  return useQuery({
    queryKey: briefKey(taskId),
    queryFn: () => call<{ brief: StoredCodeBrief | null }>(`/api/agents/code-scout?taskId=${taskId}`).then((r) => r.brief),
  });
}

/** Runs Agent D and stores the new brief in the cache. */
export function useCodeScout(taskId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      call<{ brief: StoredCodeBrief }>("/api/agents/code-scout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ taskId }),
      }).then((r) => r.brief),
    onSuccess: (brief) => queryClient.setQueryData(briefKey(taskId), brief),
  });
}
