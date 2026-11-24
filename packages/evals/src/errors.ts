export const evalErrorCodes = ["invalid_case", "invalid_options", "invalid_dataset", "schema_not_ours", "sandbox_is_internal_store", "connection_failed", "execution_failed", "seed_not_loaded", "unexpected_shape"] as const;
export type EvalErrorCode = (typeof evalErrorCodes)[number];

export class EvalError extends Error {
  readonly code: EvalErrorCode;
  constructor(code: EvalErrorCode, message: string) {
    super(message);
    this.name = "EvalError";
    this.code = code;
  }
}
