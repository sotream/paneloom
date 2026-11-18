import type { PlanNode } from "./types.js";
export const dataErrorCodes = [
  "invalid_config",
  "connection_failed",
  "connection_closed",
  "invalid_limits",
  "invalid_query",
  "unknown_table",
  "unknown_column",
  "column_hidden",
  "unknown_alias",
  "duplicate_alias",
  "join_no_relation",
  "join_ambiguous",
  "join_fan_out",
  "join_limit",
  "join_alias",
  "join_disabled",
  "type_mismatch",
  "unsupported_capability",
  "invalid_compiled",
  "not_a_select",
  "timeout",
  "cancelled",
  "permission_denied",
  "read_only_violation",
  "execution_failed",
  "too_expensive",
  "estimate_unavailable",
  "csv_empty",
  "csv_too_large",
  "csv_too_many_rows",
  "csv_too_many_columns",
  "csv_cell_too_large",
  "csv_too_many_cells",
  "csv_malformed",
  "csv_invalid_encoding",
  "invalid_dataset_id",
  "dataset_exists",
  "dataset_not_found",
  "sandbox_is_internal_store",
] as const;
export type DataErrorCode = (typeof dataErrorCodes)[number];

/** A detail is a number or a short text; the plan nodes of a refusal (`too_expensive`, only when `guard.nodes` is on) stay in the process: no route puts them in an answer. */
export type DetailValue = string | number | readonly PlanNode[];
type Extra = { path?: string; sqlState?: string; details?: Record<string, DetailValue> };

export class DataError extends Error {
  readonly code: DataErrorCode;
  readonly path?: string;
  readonly sqlState?: string;
  readonly details?: Record<string, DetailValue>;

  constructor(code: DataErrorCode, message: string, extra: Extra = {}) {
    // messages are for logs and screens: one short line
    // eslint-disable-next-line no-control-regex
    super(message.replace(new RegExp("[\\u0000-\\u001F\\u007F\\u2028\\u2029]","g")," ").slice(0,300));
    this.name = "DataError";
    this.code = code;
    if (extra.path !== undefined) this.path = extra.path;
    if (extra.sqlState !== undefined) this.sqlState = extra.sqlState;
    if (extra.details !== undefined) this.details = extra.details;
  }

  toJSON(): { code: DataErrorCode; message: string; path?: string; sqlState?: string } {
    const out: { code: DataErrorCode; message: string; path?: string; sqlState?: string } = {
      code: this.code,
      message: this.message,
    };
    if (this.path !== undefined) out.path = this.path;
    if (this.sqlState !== undefined) out.sqlState = this.sqlState;
    return out;
  }
}
