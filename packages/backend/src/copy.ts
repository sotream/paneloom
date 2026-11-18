import { choiceGroups, queryDetails, type Widget } from "@paneloom/catalog";
import { displaySql, postgresDialect, type Compiled, type Dialect, type Schema } from "@paneloom/data";

type CompiledParam = Compiled["params"][number];

/** The headings of the two groups of choices in `forAi`: what the user set, and what the AI decided. */
export const USER_CHOICES = "Set by the user (keep):";
export const AI_CHOICES = "AI assumptions (check):";

/** One line in `forAi` before the SQL: the copied `sql` itself is SQL only. */
export const SQL_NOTE = "The SQL below is for reading, not for running as is.";

/** One parameter as a SQL literal, for reading: nothing here is ever sent to a database. */
export const literal = postgresDialect.literal;

const ANY = /^= ANY\(\$(\d+)\)/;
const ALL = /^<> ALL\(\$(\d+)\)/;
const REF = /^\$(\d+)/;

/**
 * The compiled SQL with each `$n` replaced by its literal. A `$n` inside a quoted identifier is left alone.
 * `= ANY($n)` and `<> ALL($n)` read as `IN (...)` and `NOT IN (...)`.
 */
export function fillParams(sql: string, params: readonly CompiledParam[], dialect: Dialect = postgresDialect): string {
  const mysql = dialect.name === "mysql";
  const q = mysql ? "`" : '"';
  let next = 0; // the `?` of MySQL are filled in order
  const value = (n: string): { ok: true; text: string } | { ok: false } => {
    const i = Number(n) - 1;
    return i >= 0 && i < params.length ? { ok: true, text: dialect.literal(params[i]) } : { ok: false };
  };
  let out = "";
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i]!;
    if (ch === q) {
      let j = i + 1;
      while (j < sql.length && !(sql[j] === q && sql[j + 1] !== q)) j += sql[j] === q ? 2 : 1;
      out += sql.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (mysql) {
      const v = ch === "?" ? value(String(++next)) : { ok: false as const };
      out += v.ok ? v.text : ch;
      i += 1;
      continue;
    }
    const rest = sql.slice(i);
    const list = ANY.exec(rest) ?? ALL.exec(rest);
    if (list) {
      const v = value(list[1]!);
      if (v.ok) {
        out += `${rest.startsWith("=") ? "IN" : "NOT IN"} ${Array.isArray(params[Number(list[1]) - 1]) ? v.text : `(${v.text})`}`;
        i += list[0].length;
        continue;
      }
    }
    const ref = ch === "$" ? REF.exec(rest) : null;
    if (ref) {
      const v = value(ref[1]!);
      if (v.ok) {
        out += v.text;
        i += ref[0].length;
        continue;
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}

/**
 * The SQL of a widget for a person or another AI tool: the display form (one clause per line), parameters filled in, SQL only.
 * `hideNamespace` drops the technical schema qualifier of the table (a CSV source's `csv_<hex>`).
 */
export function sqlForReading(compiled: { sql: string; params: readonly CompiledParam[] }, hideNamespace?: string, dialect: Dialect = postgresDialect): string {
  let sql = compiled.sql;
  if (hideNamespace !== undefined) {
    const qualifier = `FROM ${dialect.quote(hideNamespace)}.`;
    const at = sql.lastIndexOf(qualifier);
    if (at >= 0) sql = `${sql.slice(0, at)}FROM ${sql.slice(at + qualifier.length)}`;
  }
  return fillParams(displaySql(sql), compiled.params, dialect);
}

const oneLine = (s: string) => s.replace(/\s*[\r\n]+\s*/g, " ").trim();

/** The widget's title: its `title`, else its `label` (a filter), else its id. */
export function widgetTitle(w: Pick<Widget, "id" | "props">): string {
  const p = w.props as { title?: unknown; label?: unknown };
  return typeof p.title === "string" ? p.title : typeof p.label === "string" ? p.label : w.id;
}

/** `redactColumns` as the settings store them: a bare `column` hides it in every table, `table.column` in one. */
export function isRedacted(redact: readonly string[], table: string, column: string): boolean {
  return redact.includes(column) || redact.includes(`${table}.${column}`);
}

export type RequestLine = { kind: "request" | "edit"; text: string };

export type CopyInput = {
  widget: Pick<Widget, "id" | "component" | "props" | "query"> & { assumptions?: string[] | undefined; pinned?: string[] | undefined };
  /** The widget's SQL as `sqlForReading` made it. */
  sql: string;
  /** The source's human name, as stored. */
  sourceName: string;
  schema: Schema;
  redactColumns: readonly string[];
  /** The generation request, then the instructions of AI edits of this widget, oldest first. */
  requests: readonly RequestLine[];
  /** Dashboard filters applied to this widget, as sentences ("Plan is Pro"); chosen by the person viewing, not part of the widget. */
  dashboardFilters?: readonly string[];
};

/** Schema lines: tables and columns with logical types, without redacted columns. Never a sample value. */
export function schemaLines(schema: Schema, redact: readonly string[]): string[] {
  const lines: string[] = [];
  for (const t of schema.tables) {
    const cols = t.columns.filter((c) => !isRedacted(redact, t.name, c.name));
    lines.push(`table ${t.name}`);
    for (const c of cols) lines.push(`  ${c.name}: ${c.type}`);
  }
  return lines;
}

/** The one line that tells another AI tool what it is being given. Fixed text; the designer may reword it. */
export const FOR_AI_OPENING = "Help me understand and check this dashboard widget. Its query and schema are below; no data is included.";

/** `- <Part>: <text>` for each non-empty part of the query's details; built from the stored query, no model. The period line loses its `period: ` lead. */
export function whatItShows(query: Widget["query"]): string[] {
  const d = queryDetails(query);
  const parts: [string, string | null][] = [
    ["Joins", d.joins === null ? null : d.joins.replace(/^joined: /, "")],
    ["Period", d.period === null ? null : d.period.split("; ").map((x) => x.replace(/^period: /, "")).join("; ")],
    ["Filters", d.filters.length > 0 ? d.filters.join("; ") : null],
    ["Aggregation", d.aggregation === "" ? null : d.aggregation],
    ["Grouping", d.grouping],
    ["Sort", d.sort],
    ["Limit", d.limit],
  ];
  return parts.flatMap(([k, v]) => (v === null ? [] : [`- ${k}: ${v}`]));
}

/** The pieces of the text, for a caller that puts several widgets in one text: the opening, the generation requests and the filters once, `widget` once for each. */
export type ForAiParts = {
  opening: string;
  /** The `Request: <text>` lines (the generation requests); the instructions of AI edits stay in `widget`. */
  requests: string[];
  /** The dashboard filters applied to this widget, as sentences ("Plan is Pro"). */
  filters: string[];
  /** The text from the edit instructions on, without the opening, the request lines and the filter lines. */
  widget: string;
  /** The source's name, as in the `Source:` line at the end of `widget`. */
  source: string;
  /** The schema lines (as after `Schema:` at the end of `widget`), joined by newlines; no hidden column. */
  schema: string;
};

/** The text for another AI tool: the opening line, request lines (every role), title, what it shows, assumptions, a note that the SQL is for reading, SQL, source name, schema. No data. `parts` is the same text in pieces. */
export function buildForAiParts(i: CopyInput): { forAi: string; parts: ForAiParts } {
  const line = (r: RequestLine) => (r.kind === "request" ? `Request: ${oneLine(r.text)}` : `Edit instruction: ${oneLine(r.text)}`);
  const requests = i.requests.map(line);
  const generated = i.requests.filter((r) => r.kind === "request").map(line);
  const edits = i.requests.filter((r) => r.kind === "edit").map(line);
  const head = [`Widget: ${widgetTitle(i.widget)}`];
  const shows = whatItShows(i.widget.query);
  if (shows.length > 0) head.push("What it shows:", ...shows);
  const filters = (i.dashboardFilters ?? []).map(oneLine);
  // every choice grouped by who made it, never a name: this text leaves the app
  const tail: string[] = [];
  const groups = choiceGroups(i.widget);
  if (groups.user.length > 0) tail.push(USER_CHOICES, ...groups.user.map((r) => `- ${r.text}`));
  if (groups.ai.length > 0) tail.push(AI_CHOICES, ...groups.ai.map((r) => `- ${r.text}`));
  const schema = schemaLines(i.schema, i.redactColumns);
  tail.push("", SQL_NOTE, "SQL:", i.sql, "", `Source: ${i.sourceName}`, "", "Schema:", ...schema);
  const filterLines = filters.map((f) => `Dashboard filter (chosen by the person viewing the dashboard, not part of the widget): ${f}`);
  const forAi = [FOR_AI_OPENING, "", ...requests, ...(requests.length > 0 ? [""] : []), ...head, ...filterLines, ...tail].join("\n");
  return {
    forAi,
    parts: { opening: FOR_AI_OPENING, requests: generated, filters, widget: [...edits, ...head, ...tail].join("\n"), source: i.sourceName, schema: schema.join("\n") },
  };
}

export const buildForAi = (i: CopyInput): string => buildForAiParts(i).forAi;
