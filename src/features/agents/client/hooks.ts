"use client";

import { useMutation } from "@tanstack/react-query";

import type { DecomposeRequestInput } from "../schemas";
import { agentsApi } from "./api-client";

/** Runs Agent B. Nothing is cached: every run is a fresh proposal. */
export function useDecompose() {
  return useMutation({
    mutationFn: (input: DecomposeRequestInput) => agentsApi.decompose(input),
  });
}
