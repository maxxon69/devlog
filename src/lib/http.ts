import "server-only";

import { z } from "zod";

import { AgentError, type AgentErrorCode, DomainError, NotFoundError } from "@/lib/errors";

export type ApiErrorBody = {
  error: string;
  fieldErrors?: Record<string, string[]>;
  /** Set for agent failures so the client can pick the right message. */
  code?: AgentErrorCode;
};

const AGENT_ERROR_STATUS: Record<AgentErrorCode, number> = {
  invalid_output: 502,
  provider_error: 502,
  step_limit: 504,
  timeout: 504,
};

/** Runs a route handler body and maps known errors to JSON responses. */
export async function handle(fn: () => Response | Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    return errorResponse(err);
  }
}

export function errorResponse(err: unknown): Response {
  if (err instanceof z.ZodError) {
    const { formErrors, fieldErrors } = z.flattenError(err);
    const hasFieldErrors = Object.keys(fieldErrors).length > 0;
    return json<ApiErrorBody>(
      {
        error: formErrors[0] ?? "Validation failed",
        ...(hasFieldErrors && { fieldErrors: fieldErrors as Record<string, string[]> }),
      },
      400,
    );
  }
  if (err instanceof DomainError) {
    return json<ApiErrorBody>(
      { error: err.message, ...(err.field && { fieldErrors: { [err.field]: [err.message] } }) },
      400,
    );
  }
  if (err instanceof NotFoundError) {
    return json<ApiErrorBody>({ error: err.message }, 404);
  }
  if (err instanceof AgentError) {
    console.error(err, err.details);
    return json<ApiErrorBody>({ error: err.message, code: err.code }, AGENT_ERROR_STATUS[err.code]);
  }
  if (err instanceof SyntaxError) {
    return json<ApiErrorBody>({ error: "Request body must be valid JSON" }, 400);
  }
  console.error(err);
  return json<ApiErrorBody>({ error: "Internal server error" }, 500);
}

export function json<T>(body: T, status = 200): Response {
  return Response.json(body, { status });
}
