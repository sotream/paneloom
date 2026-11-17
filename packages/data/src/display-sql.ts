/**
 * The display form of compiled SQL: one clause per line, for a person to read. It only replaces the single spaces
 * between clauses and items with a line break and an indent; every token, quoted name and string stays as it is, so the
 * SQL that runs (`Compiled.sql`) is never touched. It splits only at nesting depth 0 and outside quotes. A statement of a
 * shape this function does not know (a subquery, UNION, JOIN, HAVING) is returned unchanged.
 */
const CLAUSES = [" FROM ", " WHERE ", " GROUP BY ", " ORDER BY ", " LIMIT "] as const;

const ISNULL_KEY = / ISNULL\((?:`(?:[^`]|``)*`|"(?:[^"]|"")*")\)$/;

export function displaySql(sql: string): string {
  if (!sql.startsWith("SELECT ")) return sql;
  // top-level positions of the clause keywords, the commas and the ANDs
  type Mark = { at: number; text: string };
  const clauses: Mark[] = [];
  const allCommas: number[] = [];
  const ands: number[] = [];
  let depth = 0;
  let ident: '"' | "`" | undefined; // the character that opened the identifier being read
  let str = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]!;
    if (ident) {
      if (ch === ident) {
        if (sql[i + 1] === ident) i++;
        else ident = undefined;
      }
      continue;
    }
    if (str) {
      if (ch === "'") {
        if (sql[i + 1] === "'") i++;
        else str = false;
      }
      continue;
    }
    if (ch === '"' || ch === "`") ident = ch;
    else if (ch === "'") str = true;
    else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (depth === 0) {
      if (ch === ",") allCommas.push(i);
      else if (ch === " ") {
        const hit = CLAUSES.find((c) => sql.startsWith(c, i));
        if (hit) clauses.push({ at: i, text: hit });
        else if (sql.startsWith(" AND ", i)) ands.push(i);
        else if (/^ (UNION|JOIN|HAVING|INTERSECT|EXCEPT|WINDOW|OFFSET)\b/i.test(sql.slice(i, i + 12))) return sql;
      }
    }
  }
  if (ident || str || depth !== 0 || /\(\s*SELECT\b/i.test(sql)) return sql;
  // the clauses must be in the compiler's order, each at most once, FROM present
  const order = clauses.map((c) => CLAUSES.indexOf(c.text as (typeof CLAUSES)[number]));
  if (order.length === 0 || order[0] !== 0 || order.some((o, k) => k > 0 && o <= order[k - 1]!)) return sql;

  const clauseAt = (pos: number) => {
    let k = -1;
    for (let j = 0; j < clauses.length; j++) if (clauses[j]!.at < pos) k = j;
    return k < 0 ? "SELECT" : clauses[k]!.text.trim();
  };
  // a BETWEEN keeps its own AND: `x BETWEEN $1 AND $2` is one condition
  const splitAnds = ands.filter((p) => {
    const from = Math.max(...clauses.filter((c) => c.at < p).map((c) => c.at), 0);
    const before = ands.filter((a) => a > from && a < p).at(-1) ?? from;
    const piece = sql.slice(before, p);
    return !/ BETWEEN [^ ]+$/.test(piece);
  });
  // `ISNULL(x), x ASC` (MySQL's null-last key) is one key: the comma after the call does not split an ORDER BY
  const commas = allCommas.filter((p) => !(clauseAt(p) === "ORDER BY" && ISNULL_KEY.test(sql.slice(0, p))));
  const cut = new Map<number, string>(); // position of a separator -> what replaces it
  for (const c of clauses) cut.set(c.at, `\n${c.text.slice(1)}`);
  for (const p of splitAnds) if (clauseAt(p) === "WHERE") cut.set(p, "\n  AND ");
  for (const p of commas) {
    const part = clauseAt(p);
    if (part === "SELECT" || part === "ORDER BY") cut.set(p, ",\n  ");
  }
  // SELECT items start on their own line; so do the items of an ORDER BY with more than one
  const orderBy = clauses.find((c) => c.text === " ORDER BY ");
  const orderCommas = commas.filter((p) => clauseAt(p) === "ORDER BY");
  if (orderBy && orderCommas.length > 0) cut.set(orderBy.at, "\nORDER BY\n  ");
  let out = "";
  let i = 0;
  while (i < sql.length) {
    const r = cut.get(i);
    if (r === undefined) {
      out += sql[i];
      i++;
      continue;
    }
    out += r;
    // a comma is followed by its own space, a clause keyword by the space after it, " AND " by its space: skip what `r` already wrote
    i += r.startsWith(",") ? 2 : r === "\nORDER BY\n  " ? " ORDER BY ".length : r === "\n  AND " ? " AND ".length : clauses.find((c) => c.at === i)!.text.length;
  }
  // SELECT: items start on their own line
  return out.replace(/^SELECT (DISTINCT )?/, (_, d: string | undefined) => `SELECT${d ? " DISTINCT" : ""}\n  `);
}
