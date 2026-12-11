import type { Dialect } from "../dialect.js";

const quote = (name: string) => `\`${name.replace(/`/g, "``")}\``;

/** The bucket's cut, as a DATETIME; `WEEKDAY` is 0 on Monday, so the week starts on Monday as `date_trunc('week')` does. */
const BUCKETS: Record<string, (c: string) => string> = {
  hour: (c) => `DATE_ADD(CAST(DATE(${c}) AS DATETIME), INTERVAL HOUR(${c}) HOUR)`,
  day: (c) => `CAST(DATE(${c}) AS DATETIME)`,
  week: (c) => `CAST(DATE_SUB(DATE(${c}), INTERVAL WEEKDAY(${c}) DAY) AS DATETIME)`,
  month: (c) => `CAST(DATE_SUB(DATE(${c}), INTERVAL DAYOFMONTH(${c}) - 1 DAY) AS DATETIME)`,
  quarter: (c) => `CAST(DATE_ADD(MAKEDATE(YEAR(${c}), 1), INTERVAL (QUARTER(${c}) - 1) * 3 MONTH) AS DATETIME)`,
  year: (c) => `CAST(MAKEDATE(YEAR(${c}), 1) AS DATETIME)`,
};

/**
 * A date or timestamp value in the form both servers read: a date-only value stays; a value with a time is converted to UTC and written
 * `YYYY-MM-DD HH:MM:SS[.fff]` (MySQL does not read a trailing `Z`, MariaDB reads no offset). The fraction is kept (up to nine digits) only when the value had one.
 */
export function dateValue(iso: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})?)?$/.exec(iso);
  if (!m || m[2] === undefined) return iso;
  const sec = m[4] ?? "00";
  const frac = m[5] ?? "";
  if (m[6] === undefined || m[6] === "Z") return `${m[1]} ${m[2]}:${m[3]}:${sec}${frac}`;
  // an offset: shift whole seconds and keep the fraction as written
  const t = Date.parse(`${m[1]}T${m[2]}:${m[3]}:${sec}${m[6]}`);
  return `${new Date(t).toISOString().slice(0, 19).replace("T", " ")}${frac}`;
}

function literal(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (Array.isArray(v)) return `(${v.map(literal).join(", ")})`;
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return String(v);
  return `'${String(v).replace(/\\/g, "\\\\").replace(/'/g, "''")}'`;
}

export const mysqlDialect: Dialect = Object.freeze<Dialect>({
  name: "mysql",
  quote,
  bucket: (bucket, column) => (BUCKETS[bucket] ?? (() => { throw new Error("unknown bucket"); }))(column),
  inList: (column, values, not, param) => `${column} ${not ? "NOT IN" : "IN"} (${values.map((v) => param(v)).join(", ")})`,
  textMatch: (column, pattern, param) => `LOWER(${column}) LIKE LOWER(${param(pattern)})`,
  // with joins the select expression, qualified, because a bare `id` inside ISNULL() is read as a column and is ambiguous when a joined table has an `id` (error 1052)
  // `keepAlias`: a ruled dimension; only the ISNULL operand is the raw column, the sort key stays the alias (the merged value)
  orderItem: (column, _alias, dir, expression, keepAlias) => {
    const key = expression ?? column;
    return dir === "asc" ? `ISNULL(${key}), ${keepAlias ? column : key} ASC` : `${column} DESC`;
  },
  // the validated integer is written into the text: `LIMIT ?` through a prepared statement is refused by MySQL 8.0.22+ for a JavaScript number
  limit: (n) => `LIMIT ${Math.trunc(n)}`,
  // by binary value, as the variants read groups them: a case-insensitive or pad-space collation never merges what the rule does not list
  valueCase: (column, rules, param) =>
    `CASE ${rules.map((r) => `WHEN CAST(${column} AS BINARY) IN (${r.values.map((v) => `CAST(${param(v)} AS BINARY)`).join(", ")}) THEN ${param(r.name)}`).join(" ")} ELSE ${column} END`,
  groupDistinct: true,
  dateValue,
  literal,
  placeholder: () => "?",
  // no CONCURRENTLY: MySQL and MariaDB build an index online by default for InnoDB; the text has no comment line of its own
  createIndex: (i) => `CREATE INDEX ${quote(i.name)} ON ${quote(i.schema)}.${quote(i.table)} (${i.columns.map(quote).join(", ")});`,
  createView: (v) => `CREATE VIEW ${quote(v.schema)}.${quote(v.name)} AS ${v.select};`,
});
