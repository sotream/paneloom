/**
 * The account check of the MySQL adapter (layer 5): reads the lines of `SHOW GRANTS` and says whether the account can change data or the
 * server, and whether it can create objects. Pure: no server, no text kept. A line that is not understood throws `GrantsUnreadable`, which the
 * caller turns into a failed check (it fails closed). A password hash in a line is read as one token and dropped; it is never in any output.
 */

/** Thrown for a line or a role list that cannot be read. It carries no text of the input. */
export class GrantsUnreadable extends Error {
  constructor() {
    super("The grants could not be read.");
    this.name = "GrantsUnreadable";
  }
}

type Token = { kind: "word" | "ident" | "str" | "punct"; value: string };
const bad = (): never => {
  throw new GrantsUnreadable();
};

/** Words, backtick identifiers, quoted strings and the punctuation `, ( ) . * @`; anything else (and any unterminated quote) is unreadable. */
function tokenize(line: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < line.length) {
    const c = line[i]!;
    if (/\s/.test(c)) {
      i++;
    } else if (c === "`") {
      let j = i + 1;
      let value = "";
      for (;;) {
        if (j >= line.length) return bad();
        if (line[j] === "`") {
          if (line[j + 1] === "`") {
            value += "`";
            j += 2;
          } else break;
        } else value += line[j++];
      }
      out.push({ kind: "ident", value });
      i = j + 1;
    } else if (c === "'" || c === '"') {
      let j = i + 1;
      for (;;) {
        if (j >= line.length) return bad();
        if (line[j] === "\\") j += 2;
        else if (line[j] === c) {
          if (line[j + 1] === c) j += 2;
          else break;
        } else j++;
      }
      out.push({ kind: "str", value: "" }); // the content (a password hash, a name) is not kept
      i = j + 1;
    } else if (/[A-Za-z0-9_$]/.test(c)) {
      let j = i;
      while (j < line.length && /[A-Za-z0-9_$]/.test(line[j]!)) j++;
      out.push({ kind: "word", value: line.slice(i, j).toUpperCase() });
      i = j;
    } else if (",().*@".includes(c)) {
      out.push({ kind: "punct", value: c });
      i++;
    } else return bad();
  }
  return out;
}

export type Scope = { kind: "global" } | { kind: "proxy" } | { kind: "database" | "object"; db: string };
export type Grant = { privilege: string; scope: Scope };

const isPunct = (t: Token | undefined, v: string) => t?.kind === "punct" && t.value === v;
const isWord = (t: Token | undefined, v: string) => t?.kind === "word" && t.value === v;

/**
 * One line of `SHOW GRANTS`. `GRANT <privileges> ON <object> TO <account> ...` gives the privileges at the scope of the object; `WITH GRANT OPTION`
 * gives `GRANT OPTION` at the same scope; `GRANT <role> TO <account>` gives the role names; `REVOKE` lines (partial revokes) give nothing,
 * which is the cautious reading: a global privilege is assumed to apply to every database.
 */
export function parseGrantLine(line: string): { grants: Grant[]; roles: string[] } {
  if (/^\s*REVOKE\b/i.test(line)) return { grants: [], roles: [] };
  const t = tokenize(line);
  if (!isWord(t[0], "GRANT")) return bad();
  if (t[1]?.kind === "ident") {
    // GRANT `role`[@`host`] [, ...] TO account
    const roles: string[] = [];
    let i = 1;
    for (;;) {
      const r = t[i];
      if (r?.kind !== "ident") return bad();
      roles.push(r.value);
      i++;
      if (isPunct(t[i], "@")) {
        if (t[i + 1]?.kind !== "ident" && t[i + 1]?.kind !== "str") return bad();
        i += 2;
      }
      if (isPunct(t[i], ",")) i++;
      else break;
    }
    if (!isWord(t[i], "TO") || t[i + 1] === undefined) return bad();
    return { grants: [], roles };
  }

  const privileges: string[] = [];
  let words: string[] = [];
  let depth = 0;
  let i = 1;
  const flush = () => {
    if (words.length === 0) return bad();
    privileges.push(words.join(" "));
    words = [];
  };
  for (;; i++) {
    const x = t[i];
    if (x === undefined) return bad();
    if (depth === 0 && isWord(x, "ON")) {
      flush();
      i++;
      break;
    }
    if (isPunct(x, "(")) {
      if (words.length === 0) return bad();
      depth++;
    } else if (isPunct(x, ")")) {
      if (depth === 0) return bad();
      depth--;
    } else if (depth > 0) {
      // a column list: its names are not read
      continue;
    } else if (isPunct(x, ",")) flush();
    else if (x.kind === "word") words.push(x.value);
    else return bad();
  }
  if (depth !== 0) return bad();

  if (t[i]?.kind === "word" && ["TABLE", "FUNCTION", "PROCEDURE"].includes(t[i]!.value)) i++;
  let scope: Scope;
  const a = t[i];
  if (isPunct(a, "*") && isPunct(t[i + 1], ".") && isPunct(t[i + 2], "*")) {
    scope = { kind: "global" };
    i += 3;
  } else if ((a?.kind === "ident" || a?.kind === "word") && isPunct(t[i + 1], ".") && isPunct(t[i + 2], "*")) {
    scope = { kind: "database", db: a.value };
    i += 3;
  } else if ((a?.kind === "ident" || a?.kind === "word") && isPunct(t[i + 1], ".") && (t[i + 2]?.kind === "ident" || t[i + 2]?.kind === "word")) {
    scope = { kind: "object", db: a.value };
    i += 3;
  } else if ((a?.kind === "ident" || a?.kind === "str") && isPunct(t[i + 1], "@") && (t[i + 2]?.kind === "ident" || t[i + 2]?.kind === "str")) {
    scope = { kind: "proxy" }; // `GRANT PROXY ON ''@'' TO ...`
    i += 3;
  } else return bad();
  if (!isWord(t[i], "TO")) return bad();
  i++;
  const account = t[i];
  if (account?.kind !== "ident" && account?.kind !== "str") return bad();
  i++;
  if (isPunct(t[i], "@")) {
    if (t[i + 1]?.kind !== "ident" && t[i + 1]?.kind !== "str") return bad();
    i += 2;
  }
  // what follows (IDENTIFIED BY PASSWORD '<hash>', REQUIRE ..., WITH ...) is only searched for WITH GRANT OPTION; strings are already dropped
  for (let k = i; k < t.length; k++) if (isWord(t[k], "WITH") && isWord(t[k + 1], "GRANT") && isWord(t[k + 2], "OPTION")) privileges.push("GRANT OPTION");
  return { grants: privileges.map((privilege) => ({ privilege, scope })), roles: [] };
}

const HARMLESS = new Set(["SELECT", "USAGE", "SHOW VIEW", "SHOW DATABASES", "REFERENCES", "EXECUTE", "PROCESS", "REPLICATION CLIENT", "SHOW_ROUTINE"]);
const CREATES = new Set(["CREATE", "CREATE VIEW", "CREATE TEMPORARY TABLES", "CREATE ROUTINE", "INDEX", "LOCK TABLES"]);

/** A database name of a grant as the server reads it: an unescaped `_` is any one character, an unescaped `%` any run, `\_`, `\%` and `\\` are literal. */
export function databaseMatches(pattern: string, database: string): boolean {
  let re = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]!;
    if (c === "\\" && i + 1 < pattern.length) re += pattern[++i]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    else if (c === "_") re += "[\\s\\S]";
    else if (c === "%") re += "[\\s\\S]*";
    else re += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  // case-insensitive: a server with lower_case_table_names reads names that way, and a wider match only refuses more
  return new RegExp(`^${re}$`, "i").test(database);
}

/** What the grants of one account (and its active roles) allow on `database`. The third class is every privilege name that is in no list. */
export function classifyGrants(grants: readonly Grant[], database: string): { canChangeData: boolean; canCreate: boolean } {
  let canChangeData = false;
  let canCreate = false;
  for (const g of grants) {
    const counts = g.scope.kind === "global" || g.scope.kind === "proxy" || databaseMatches(g.scope.db, database);
    if (!counts || HARMLESS.has(g.privilege)) continue;
    if (CREATES.has(g.privilege)) canCreate = true;
    else canChangeData = true;
  }
  return { canChangeData, canCreate };
}

/** Every line of `SHOW GRANTS` of the account and its roles: the privileges that count on `database`, and the roles that are granted (MariaDB lists them as lines). */
export function readGrants(lines: readonly string[], database: string): { canChangeData: boolean; canCreate: boolean; roles: string[] } {
  const grants: Grant[] = [];
  const roles: string[] = [];
  for (const line of lines) {
    const r = parseGrantLine(line);
    grants.push(...r.grants);
    roles.push(...r.roles);
  }
  return { ...classifyGrants(grants, database), roles };
}

const CLEAN = /^[^`\u0000-\u001F\u007F]{1,255}$/; // eslint-disable-line no-control-regex

/** The roles of MySQL's `CURRENT_ROLE()` (`NONE`, or `` `name`@`host`,... ``), each with no backtick, NUL or control character in it; otherwise unreadable. */
export function mysqlRoles(text: string): { name: string; host: string }[] {
  if (text.toUpperCase() === "NONE") return [];
  const t = tokenize(text);
  const out: { name: string; host: string }[] = [];
  let i = 0;
  for (;;) {
    const n = t[i];
    const h = t[i + 2];
    if (n?.kind !== "ident" || !isPunct(t[i + 1], "@") || h?.kind !== "ident" || !CLEAN.test(n.value) || !CLEAN.test(h.value)) return bad();
    out.push({ name: n.value, host: h.value });
    i += 3;
    if (i >= t.length) return out;
    if (!isPunct(t[i], ",")) return bad();
    i++;
  }
}

/** MariaDB's `CURRENT_ROLE()` is one plain name, or NULL. */
export function mariadbRole(text: string | null): string | undefined {
  if (text === null || text === "") return undefined;
  if (!CLEAN.test(text)) return bad();
  return text;
}

export const quoteIdent = (s: string) => `\`${s}\``; // only for a name that passed `CLEAN`: it has no backtick
