import { PUBLIC_API_ERRORS, type PublicApiErrorCode } from "@agentic-hub/contracts";

/** An expected refusal of the public API. */
export class PublicApiError extends Error {
  override name = "PublicApiError";
  readonly code: PublicApiErrorCode;
  readonly status: (typeof PUBLIC_API_ERRORS)[PublicApiErrorCode][0];
  readonly fields: Record<string, string> | undefined;
  /** In seconds */
  readonly retryAfter: number | undefined;

  constructor(code: PublicApiErrorCode, options: { fields?: Record<string, string>; retryAfter?: number } = {}) {
    const [status, message] = PUBLIC_API_ERRORS[code];
    super(message);
    this.code = code;
    this.status = status;
    this.fields = options.fields;
    this.retryAfter = options.retryAfter;
  }
}
