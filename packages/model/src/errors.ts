export const modelErrorCodes = [
  "invalid_config",
  "provider_unreachable",
  "provider_timeout",
  "provider_cancelled",
  "provider_http_error",
  "model_not_found",
  "provider_bad_response",
  "response_too_large",
  "remote_not_allowed",
  "invalid_input",
  "prompt_too_large",
  "cancelled",
] as const;
export type ModelErrorCode = (typeof modelErrorCodes)[number];

export class ModelError extends Error {
  readonly code: ModelErrorCode;
  readonly details?: Record<string, string | number>;

  constructor(code: ModelErrorCode, message: string, details?: Record<string, string | number>) {
    // one short line; callers never put keys, prompts, output or data in here
    // eslint-disable-next-line no-control-regex
    super(message.replace(new RegExp("[\\u0000-\\u001F\\u007F\\u2028\\u2029]", "g"), " ").slice(0, 300));
    this.name = "ModelError";
    this.code = code;
    if (details !== undefined) this.details = details;
  }

  toJSON(): { code: ModelErrorCode; message: string; details?: Record<string, string | number> } {
    const out: { code: ModelErrorCode; message: string; details?: Record<string, string | number> } = { code: this.code, message: this.message };
    if (this.details !== undefined) out.details = this.details;
    return out;
  }
}
