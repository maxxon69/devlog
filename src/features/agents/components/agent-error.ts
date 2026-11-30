import { AgentApiError } from "../client/api-client";

/**
 * User-facing text for a failed agent run. `what` names the result, e.g.
 * "breakdown" or "plan", for the invalid-output message.
 */
export function agentErrorMessage(error: Error, what: string): string {
  if (!(error instanceof AgentApiError)) return error.message;
  switch (error.code) {
    case "invalid_output":
      return `The agent couldn't produce a valid ${what}, even after correcting itself. Try again.`;
    case "step_limit":
      return "The agent ran out of steps before finishing. Try again.";
    case "timeout":
      return "The agent took too long to answer. Try again.";
    case "provider_error":
      return "The AI provider request failed. Check OPENAI_API_KEY and try again.";
    default:
      return error.message;
  }
}
