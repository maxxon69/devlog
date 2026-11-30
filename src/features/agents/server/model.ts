import "server-only";

import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

import type { AgentConfig } from "./config";

/** The OpenAI model used by all agents. Tests pass their own model to `runAgent`. */
export function getModel(config: AgentConfig): LanguageModel {
  return createOpenAI({ apiKey: config.apiKey })(config.modelId);
}
