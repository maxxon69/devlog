/** A rule was violated by valid-looking input (maps to HTTP 400). */
export class DomainError extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = "DomainError";
  }
}

/** The requested entity does not exist (maps to HTTP 404). */
export class NotFoundError extends Error {
  constructor(message = "Not found") {
    super(message);
    this.name = "NotFoundError";
  }
}

export type AgentErrorCode = "invalid_output" | "step_limit" | "timeout" | "provider_error";

/**
 * An in-product agent run failed (maps to HTTP 502/504). `details` carries
 * validation issues or the underlying cause for logs and the trace.
 */
export class AgentError extends Error {
  constructor(
    readonly code: AgentErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "AgentError";
  }
}
