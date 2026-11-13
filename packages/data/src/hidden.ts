import { SENSITIVE } from "./postgres/introspect.js";

/**
 * Whether a column is hidden: listed in Settings `redactColumns` (as `column`, `table.column` or `*.column`) or matching the default
 * redaction pattern. A hidden column is never sampled, compared or filtered on.
 */
export function isHiddenColumn(table: string, column: string, hidden: readonly string[]): boolean {
  return hidden.includes(column) || hidden.includes(`${table}.${column}`) || hidden.includes(`*.${column}`) || SENSITIVE.test(column);
}
