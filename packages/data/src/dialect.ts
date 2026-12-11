import type { CompiledParam } from "./types.js";

/** `param` adds a value to `Compiled.params` and returns its placeholder (`$n`, `?`). */
export type AddParam = (value: CompiledParam) => string;

/**
 * The text of SQL that differs between databases. Everything else (parsing, the order of errors, the type and capability
 * checks, the whole-day rewrite, `columns`, `enumOrder`) is one body of code in `compileQuery`. Every identifier handed in
 * is already quoted by `quote`; every value goes through `param`.
 */
export interface Dialect {
  readonly name: "postgres" | "mysql";
  quote(identifier: string): string;
  /** A time bucket of a quoted column; may add a parameter. */
  bucket(bucket: string, column: string, param: AddParam): string;
  /** `column IN (values)` or `NOT IN`. */
  inList(column: string, values: readonly (string | number | boolean)[], not: boolean, param: AddParam): string;
  /** A case-insensitive match; `pattern` is the value with its `LIKE` characters escaped and its `%` added. */
  textMatch(column: string, pattern: string, param: AddParam): string;
  /**
   * One `ORDER BY` key with `NULL` last; `column` is the quoted alias, `alias` the raw one. `expression` is the select expression the alias names, given
   * only when the query has joins: a dialect that reads a bare name inside an expression as a column (MySQL, error 1052 when two tables have it) writes it.
   */
  orderItem(column: string, alias: string, dir: "asc" | "desc", expression?: string, keepAlias?: boolean): string;
  limit(n: number, param: AddParam): string;
  /** A text column read through value rules (`value-rules`): a `CASE` over the exact raw values; values and names go through `param`, never into the text. `NULL` and any other value stay as they are. */
  valueCase(column: string, rules: readonly { values: readonly string[]; name: string }[], param: AddParam): string;
  /** `true`: a query of dimensions and no measure is written `GROUP BY` the dimensions; `false`: `SELECT DISTINCT`. */
  readonly groupDistinct: boolean;
  /** The form in which a date or timestamp filter value is bound. */
  dateValue(iso: string): string;
  /** A parameter as a SQL literal, for reading only: nothing written with it is ever sent to a database. */
  literal(value: unknown): string;
  placeholder(index: number): string;
  /** The text of a suggested index, for a person to read and run; every identifier is quoted. Never executed by this package. */
  createIndex?(index: { schema: string; table: string; columns: readonly string[]; name: string }): string;
  /** The text of a suggested view over a `SELECT` the compiler wrote. Never executed by this package. */
  createView?(view: { schema: string; name: string; select: string }): string;
}

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

function literal(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (Array.isArray(v)) return `(${v.map(literal).join(", ")})`;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
}

export const postgresDialect: Dialect = Object.freeze<Dialect>({
  name: "postgres",
  quote,
  bucket: (bucket, column, param) => `date_trunc(${param(bucket)}::text, ${column})`,
  inList: (column, values, not, param) => `${column} ${not ? "<> ALL" : "= ANY"}(${param([...values] as string[])})`,
  textMatch: (column, pattern, param) => `${column} ILIKE ${param(pattern)}`,
  orderItem: (column, _alias, dir) => `${column} ${dir === "asc" ? "ASC" : "DESC"} NULLS LAST`,
  limit: (n, param) => `LIMIT ${param(n)}`,
  valueCase: (column, rules, param) => `CASE ${rules.map((r) => `WHEN ${column}::text = ANY(${param([...r.values])}) THEN ${param(r.name)}`).join(" ")} ELSE ${column}::text END`,
  groupDistinct: false,
  dateValue: (iso) => iso,
  literal,
  placeholder: (index) => `$${index}`,
  createIndex: (i) => `-- Run this outside a transaction block.\nCREATE INDEX CONCURRENTLY IF NOT EXISTS ${quote(i.name)} ON ${quote(i.schema)}.${quote(i.table)} (${i.columns.map(quote).join(", ")});`,
  createView: (v) => `CREATE VIEW ${quote(v.schema)}.${quote(v.name)} AS ${v.select};`,
});
