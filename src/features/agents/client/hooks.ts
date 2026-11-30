"use client";

import { useMutation } from "@tanstack/react-query";

import type { DecomposeRequestInput, PrioritizeRequestInput } from "../schemas";
import { agentsApi } from "./api-client";

/** Runs Agent B. Nothing is cached: every run is a fresh proposal. */
export function useDecompose() {
  return useMutation({
    mutationFn: (input: DecomposeRequestInput) => agentsApi.decompose(input),
  });
}

/** Runs Agent A. The plan lives in the panel's state until Regenerate or reload. */
export function usePrioritize() {
  return useMutation({
    mutationFn: (input: PrioritizeRequestInput) => agentsApi.prioritize(input),
  });
}
