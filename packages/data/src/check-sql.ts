import { DataError } from "./errors.js";

const KEYWORDS = new Set(
  "SELECT FROM WHERE AND GROUP BY ORDER ASC DESC NULLS LAST LIMIT AS DISTINCT IS NOT NULL ILIKE ANY ALL BETWEEN TEXT".split(" "),
);
const FUNCTIONS = new Set(["count", "sum", "avg", "min", "max", "date_trunc"]);
const MAX_LENGTH = 100_000;

const fail = (): never => {
  throw new DataError("not_a_select", "The SQL is not a single SELECT of the allowed form.");
};
const isWord = (c: string | undefined) => c !== undefined && /[A-Za-z0-9_$]/.test(c);
const isSpace = (c: string | undefined) => c === " " || c === "\t" || c === "\n" || c === "\r";

/**
 * Accepts only the token set the compiler writes (see the query-compiler spec); anything else is refused.
 * Quoted identifiers are skipped as a whole, so their content is neither inspected nor able to end the statement.
 */
export function assertSingleSelect(sql: unknown, dialect: "postgres" | "mysql" = "postgres"): void {
  if (dialect === "mysql") return assertMysqlSelect(sql);
  if (dialect !== "postgres") return fail();
  if (typeof sql !== "string" || sql.trim().length === 0 || sql.length > MAX_LENGTH) return fail();
  const n = sql.length;
  let i = 0;
  let first = true;
  while (i < n) {
    const c = sql[i]!;
    if (isSpace(c)) {
      i++;
      continue;
    }
    if (first && !/[A-Za-z]/.test(c)) return fail();
    if (c === '"') {
      let j = i + 1;
      for (;;) {
        if (j >= n) return fail();
        const d = sql[j]!;
        if (d === "\0") return fail();
        if (d === '"') {
          if (sql[j + 1] === '"') j += 2;
          else break;
        } else j++;
      }
      if (j === i + 1) return fail(); // empty identifier
      i = j + 1;
    } else if (c === "$") {
      let j = i + 1;
      while (j < n && /[0-9]/.test(sql[j]!)) j++;
      const digits = j - i - 1;
      if (digits < 1 || digits > 5 || isWord(sql[j])) return fail();
      i = j;
    } else if (/[0-9]/.test(c)) {
      let j = i;
      while (j < n && /[0-9]/.test(sql[j]!)) j++;
      if (isWord(sql[j])) return fail();
      i = j;
    } else if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_]/.test(sql[j]!)) j++;
      if (sql[j] === "$") return fail();
      const word = sql.slice(i, j);
      const upper = word.toUpperCase();
      if (first && upper !== "SELECT") return fail();
      if (!KEYWORDS.has(upper)) {
        if (!FUNCTIONS.has(word.toLowerCase())) return fail();
        let k = j;
        while (isSpace(sql[k])) k++;
        if (sql[k] !== "(") return fail();
      }
      i = j;
    } else {
      const two = sql.slice(i, i + 2);
      if (two === "<>" || two === ">=" || two === "<=" || two === "::") i += 2;
      else if ("(),.*=<>".includes(c)) i++;
      else return fail();
    }
    first = false;
  }
  if (first) return fail();
}

const MYSQL_KEYWORDS = new Set(
  "SELECT FROM WHERE AND GROUP BY ORDER ASC DESC LIMIT AS DISTINCT IS NOT NULL LIKE IN BETWEEN CAST DATETIME INTERVAL DAY HOUR MONTH".split(" "),
);
const MYSQL_FUNCTIONS = new Set("count sum avg min max lower isnull date date_sub date_add weekday dayofmonth year quarter hour makedate".split(" "));

/** The end of the backtick identifier that starts at `i` (a doubled backtick is one), or -1 for an empty, NUL-holding or unterminated one. */
function backtickEnd(sql: string, i: number): number {
  let j = i + 1;
  for (;;) {
    if (j >= sql.length) return -1;
    const d = sql[j]!;
    if (d === "\0") return -1;
    if (d === "`") {
      if (sql[j + 1] === "`") j += 2;
      else break;
    } else j++;
  }
  return j === i + 1 ? -1 : j;
}

/**
 * The MySQL and MariaDB allow-list (see the mysql-read-only spec): whitespace, a closed set of keywords and functions, backtick identifiers
 * skipped whole, `?`, unsigned integers and a few operators. No quote, comment, `;`, `@` or `/` exists in it, so nothing depends on `sql_mode`
 * and nothing hides in a string or a version comment. After a `.` only a backtick identifier is accepted.
 */
function assertMysqlSelect(sql: unknown): void {
  if (typeof sql !== "string" || sql.trim().length === 0 || sql.length > MAX_LENGTH) return fail();
  const n = sql.length;
  let i = 0;
  let first = true;
  let afterDot = false;
  while (i < n) {
    const c = sql[i]!;
    if (isSpace(c)) {
      i++;
      continue;
    }
    if (first && !/[A-Za-z]/.test(c)) return fail();
    if (afterDot && c !== "`") return fail();
    afterDot = false;
    if (c === "`") {
      const end = backtickEnd(sql, i);
      if (end < 0) return fail();
      i = end + 1;
      // a quoted name followed by `(` is a call of a stored function (`db`.`f`(1)): the compiler never writes one
      let k = i;
      while (isSpace(sql[k])) k++;
      if (sql[k] === "(") return fail();
    } else if (c === "?") {
      i++;
    } else if (/[0-9]/.test(c)) {
      let j = i;
      while (j < n && /[0-9]/.test(sql[j]!)) j++;
      if (isWord(sql[j])) return fail();
      i = j;
    } else if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_]/.test(sql[j]!)) j++;
      if (sql[j] === "$") return fail();
      const word = sql.slice(i, j);
      const upper = word.toUpperCase();
      if (first && upper !== "SELECT") return fail();
      if (!first && upper === "SELECT") return fail(); // no subquery: SELECT is the first token and only that
      if (!MYSQL_KEYWORDS.has(upper)) {
        if (!MYSQL_FUNCTIONS.has(word.toLowerCase()) || sql[j] !== "(") return fail();
      }
      i = j;
    } else {
      const two = sql.slice(i, i + 2);
      if (two === "--") return fail();
      if (two === "<>" || two === ">=" || two === "<=") i += 2;
      else if ("(),.*=<>-".includes(c)) {
        afterDot = c === ".";
        i++;
      } else return fail();
    }
    first = false;
  }
  if (first || afterDot) return fail();
}

/** The number of `?` placeholders outside backtick identifiers of a statement that `assertSingleSelect(sql, "mysql")` accepted. */
export function countMysqlPlaceholders(sql: string): number {
  let count = 0;
  for (let i = 0; i < sql.length; i++) {
    if (sql[i] === "`") i = backtickEnd(sql, i);
    else if (sql[i] === "?") count++;
    if (i < 0) return count;
  }
  return count;
}
