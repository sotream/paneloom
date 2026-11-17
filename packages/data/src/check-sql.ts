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
  // the MySQL token allow-list comes with the MySQL adapter; until then nothing is accepted for it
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
