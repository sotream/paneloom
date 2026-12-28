import { DataError } from "./errors.js";

const KEYWORDS = new Set(
  "SELECT FROM WHERE AND OR GROUP BY ORDER ASC DESC NULLS LAST LIMIT AS DISTINCT IS NOT NULL ILIKE ANY ALL BETWEEN TEXT LEFT JOIN ON CASE WHEN THEN ELSE END OVER PARTITION".split(" "),
);
const FUNCTIONS = new Set(["count", "sum", "avg", "min", "max", "date_trunc", "row_number"]);
const MAX_LENGTH = 100_000;

const fail = (): never => {
  throw new DataError("not_a_select", "The SQL is not a single SELECT of the allowed form.");
};
const isWord = (c: string | undefined) => c !== undefined && /[A-Za-z0-9_$]/.test(c);
const isSpace = (c: string | undefined) => c === " " || c === "\t" || c === "\n" || c === "\r";


const MAX_JOINS = 4;
const CLAUSE_END = new Set(["WHERE", "GROUP", "ORDER", "LIMIT"]);

/**
 * The FROM clause, checked over the tokens of a statement whose every token the scan already allowed (`Q` a quoted identifier, words upper-cased,
 * punctuation as itself): there is one `FROM`, and up to the next clause the tokens are `Q [. Q]` and then one to four times
 * `LEFT JOIN Q . Q AS Q ON Q . Q = Q . Q [AND Q . Q = Q . Q]*`; `LEFT`, `JOIN` and `ON` appear nowhere else. So there is no comma join and no other join.
 */
function assertFromClause(toks: readonly string[]): void {
  const from = toks.indexOf("FROM");
  if (from < 0) return toks.some((t) => t === "LEFT" || t === "JOIN" || t === "ON") ? fail() : undefined;
  if (toks.indexOf("FROM", from + 1) >= 0) return fail();
  let end = from + 1;
  while (end < toks.length && !CLAUSE_END.has(toks[end]!)) end++;
  if (toks.some((t, i) => (t === "LEFT" || t === "JOIN" || t === "ON") && (i <= from || i >= end))) return fail();
  const r = toks.slice(from + 1, end);
  let p = 0;
  const take = (...want: string[]) => {
    for (const w of want) if (r[p++] !== w) return fail();
  };
  const col = () => take("Q", ".", "Q");
  take("Q");
  if (r[p] === ".") take(".", "Q");
  let joins = 0;
  while (p < r.length) {
    if (++joins > MAX_JOINS) return fail();
    take("LEFT", "JOIN");
    col();
    take("AS", "Q", "ON");
    col();
    take("=");
    col();
    while (r[p] === "AND") {
      p++;
      col();
      take("=");
      col();
    }
  }
}

const NAMES = /^Q(,Q)*$/;
/** The index of the `)` that closes the `(` at `open`, or -1. */
function closeOf(toks: readonly string[], open: number): number {
  let depth = 0;
  for (let i = open; i < toks.length; i++) {
    if (toks[i] === "(") depth++;
    else if (toks[i] === ")" && --depth === 0) return i;
  }
  return -1;
}

/** `OR` only in the one condition of an excluded row (`row-rules`): `( col IS NULL OR col <= P | col < P | col <> ALL ( P ) | col NOT IN ( P, ... ) )` (a token has no name, so the check is of the shape). */
function assertOr(toks: readonly string[]): void {
  toks.forEach((t, i) => {
    if (t !== "OR") return;
    const before = /\( (?:Q \. )?Q IS NULL$/.exec(toks.slice(Math.max(0, i - 6), i).join(" "));
    const after = /^(?:Q \. )?Q (?:<= P|< P|<> ALL \( P \)|NOT IN \( P(?: , P)* \)) \)/.exec(toks.slice(i + 1, i + 60).join(" "));
    if (!before || !after) fail();
  });
}

/** A flat statement (`assertFromClause`), or the one nested form `sum_last` compiles to, checked over the tokens (see below). */
function assertShape(toks: readonly string[]): void {
  assertOr(toks);
  const selects = toks.filter((t) => t === "SELECT").length;
  const windowed = toks.some((t) => t === "OVER" || t === "PARTITION" || t === "ROW_NUMBER");
  if (selects === 1) return windowed ? fail() : assertFromClause(toks);
  if (selects !== 3) return fail();
  // SELECT Q,Q FROM ( <ranked> ) AS Q WHERE Q = N [ORDER BY ...] LIMIT P|N
  const outerFrom = toks.indexOf("FROM");
  if (!NAMES.test(toks.slice(1, outerFrom).join("")) || toks[outerFrom + 1] !== "(" || toks[outerFrom + 2] !== "SELECT") return fail();
  const rankedEnd = closeOf(toks, outerFrom + 1);
  if (rankedEnd < 0) return fail();
  const tail = toks.slice(rankedEnd + 1);
  const head = ["AS", "Q", "WHERE", "Q", "=", "N"];
  if (head.some((t, i) => tail[i] !== t)) return fail();
  // the rest is the order and the limit: names, directions, `ISNULL ( Q )` and the one limit value, no clause of its own
  const rest = tail.slice(head.length);
  if (rest.length === 0 || rest.some((t) => !["ORDER", "BY", "Q", "ASC", "DESC", "NULLS", "LAST", ",", "ISNULL", "(", ")", "LIMIT", "P", "N"].includes(t))) return fail();
  if (rest.indexOf("ORDER") > 0 || rest.filter((t) => t === "LIMIT").length !== 1 || rest.some((t) => t === "ORDER") !== rest.some((t) => t === "BY")) return fail();
  // SELECT Q,Q, ROW_NUMBER ( ) OVER ( [PARTITION BY Q,Q] ORDER BY Q DESC ) AS Q FROM ( <flat> ) AS Q
  const ranked = toks.slice(outerFrom + 2, rankedEnd);
  const from = ranked.indexOf("FROM");
  const rank = ranked.indexOf("ROW_NUMBER");
  if (from < 0 || rank < 0 || rank > from || !/^(Q,)+$/.test(ranked.slice(1, rank).join(""))) return fail();
  if (!/^ROW_NUMBER \( \) OVER \( (PARTITION BY Q( , Q)* )?ORDER BY Q DESC \) AS Q$/.test(ranked.slice(rank, from).join(" "))) return fail();
  const innerOpen = from + 1;
  if (ranked[innerOpen] !== "(" || ranked[innerOpen + 1] !== "SELECT" || closeOf(ranked, innerOpen) !== ranked.length - 3) return fail();
  if (ranked[ranked.length - 2] !== "AS" || ranked[ranked.length - 1] !== "Q") return fail();
  const flat = ranked.slice(innerOpen + 1, ranked.length - 3);
  if (flat.some((t) => t === "OVER" || t === "PARTITION" || t === "ROW_NUMBER")) return fail();
  assertFromClause(flat);
}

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
  const toks: string[] = [];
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
      toks.push("Q");
      i = j + 1;
    } else if (c === "$") {
      let j = i + 1;
      while (j < n && /[0-9]/.test(sql[j]!)) j++;
      const digits = j - i - 1;
      if (digits < 1 || digits > 5 || isWord(sql[j])) return fail();
      toks.push("P");
      i = j;
    } else if (/[0-9]/.test(c)) {
      let j = i;
      while (j < n && /[0-9]/.test(sql[j]!)) j++;
      if (isWord(sql[j])) return fail();
      toks.push("N");
      i = j;
    } else if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_]/.test(sql[j]!)) j++;
      if (sql[j] === "$") return fail();
      const word = sql.slice(i, j);
      const upper = word.toUpperCase();
      if (first && upper !== "SELECT") return fail();
      if (!first && upper === "SELECT" && toks[toks.length - 1] !== "(") return fail(); // a nested SELECT only as `( SELECT`, and only the shape `assertShape` accepts
      toks.push(upper);
      if (!KEYWORDS.has(upper)) {
        if (!FUNCTIONS.has(word.toLowerCase())) return fail();
        let k = j;
        while (isSpace(sql[k])) k++;
        if (sql[k] !== "(") return fail();
      }
      i = j;
    } else {
      const two = sql.slice(i, i + 2);
      if (two === "<>" || two === ">=" || two === "<=" || two === "::") {
        toks.push(two);
        i += 2;
      } else if ("(),.*=<>".includes(c)) {
        toks.push(c);
        i++;
      } else return fail();
    }
    first = false;
  }
  if (first) return fail();
  assertShape(toks);
}

const MYSQL_KEYWORDS = new Set(
  "SELECT FROM WHERE AND OR GROUP BY ORDER ASC DESC LIMIT AS DISTINCT IS NOT NULL LIKE IN BETWEEN CAST DATETIME INTERVAL DAY HOUR MONTH LEFT JOIN ON CASE WHEN THEN ELSE END BINARY OVER PARTITION".split(" "),
);
const MYSQL_FUNCTIONS = new Set("count sum avg min max row_number lower isnull date date_sub date_add weekday dayofmonth year quarter hour makedate".split(" "));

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
  const toks: string[] = [];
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
      toks.push("Q");
      i = end + 1;
      // a quoted name followed by `(` is a call of a stored function (`db`.`f`(1)): the compiler never writes one
      let k = i;
      while (isSpace(sql[k])) k++;
      if (sql[k] === "(") return fail();
    } else if (c === "?") {
      toks.push("P");
      i++;
    } else if (/[0-9]/.test(c)) {
      let j = i;
      while (j < n && /[0-9]/.test(sql[j]!)) j++;
      if (isWord(sql[j])) return fail();
      toks.push("N");
      i = j;
    } else if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_]/.test(sql[j]!)) j++;
      if (sql[j] === "$") return fail();
      const word = sql.slice(i, j);
      const upper = word.toUpperCase();
      if (first && upper !== "SELECT") return fail();
      if (!first && upper === "SELECT" && toks[toks.length - 1] !== "(") return fail(); // a nested SELECT only as `( SELECT`, and only the shape `assertShape` accepts
      toks.push(upper);
      if (!MYSQL_KEYWORDS.has(upper)) {
        if (!MYSQL_FUNCTIONS.has(word.toLowerCase()) || sql[j] !== "(") return fail();
      }
      i = j;
    } else {
      const two = sql.slice(i, i + 2);
      if (two === "--") return fail();
      if (two === "<>" || two === ">=" || two === "<=") {
        toks.push(two);
        i += 2;
      } else if ("(),.*=<>-".includes(c)) {
        afterDot = c === ".";
        toks.push(c);
        i++;
      } else return fail();
    }
    first = false;
  }
  if (first || afterDot) return fail();
  assertShape(toks);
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
