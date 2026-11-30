"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { repoApi } from "./api-client";

export const repoKeys = { linked: ["linked-repo"] as const };

export function useLinkedRepo() {
  return useQuery({ queryKey: repoKeys.linked, queryFn: repoApi.get });
}

/** Any change to the link can change briefs (stale / deleted), so everything is refetched. */
function useRepoMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries() });
}

export const useConnectRepo = () => useRepoMutation(repoApi.connect);
export const useResyncRepo = () => useRepoMutation(() => repoApi.resync());
export const useDisconnectRepo = () => useRepoMutation(() => repoApi.disconnect());
