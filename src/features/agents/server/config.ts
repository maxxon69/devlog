import "server-only";

import type { AgentMockReason } from "../schemas";

export const DEFAULT_MODEL_ID = "gpt-6-luna";

export type AgentConfig = {
  mock: boolean;
  mockReason: AgentMockReason | null;
  apiKey: string | undefined;
  modelId: string;
};

/**
 * Agent settings from the environment. `AI_MOCK=true` forces mock mode, and a
 * missing `OPENAI_API_KEY` turns it on automatically so the app always runs.
 */
export function getAgentConfig(env: NodeJS.ProcessEnv = process.env): AgentConfig {
  const apiKey = env.OPENAI_API_KEY?.trim() || undefined;
  const modelId = env.AI_MODEL?.trim() || DEFAULT_MODEL_ID;
  const mockReason: AgentMockReason | null =
    env.AI_MOCK?.trim().toLowerCase() === "true" ? "env" : apiKey ? null : "no-api-key";
  return { mock: mockReason !== null, mockReason, apiKey, modelId };
}
