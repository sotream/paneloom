import type { FastifyInstance } from "fastify";
import type { Dashboard } from "@paneloom/catalog";
import type { PoolClient } from "pg";
import { variantKey, withPromptRules, type Schema, type SchemaValueRule } from "@paneloom/data";
import { insertAudit, inTransaction, introspect, withSource } from "./access.js";
import { adapterFor, type ApiDeps, type SourceRow } from "./context.js";
import { dashboardsReading } from "./findings.js";
import { leaveOutsOf, loadRowRules, utcToday } from "./row-rules.js";
import type { Route } from "./sources.js";
import { findSource, getSettings, readDocument } from "./store.js";
import { ApiError, bodyObject, invalid, isRecord, isUuid, publicLabel, type Issue } from "./util.js";
import type { Actor } from "../auth/roles.js";

/** The limits of `value-rules`: rules per column, records per source, values per rule and characters per value or name. */
export const RULE_LIMITS = { perColumn: 50, perSource: 500, values: 100, chars: 100 } as const;

export type RuleRecord = {
  id: string;
  kind: "merge" | "kept";
  table_name: string;
  column_name: string;
  name: string | null;
  values: string[];
  actor_id: string | null;
  actor_kind: string | null;
  actor_label: string | null;
  renamed_by_id: string | null;
  renamed_by_kind: string | null;
  renamed_by_label: string | null;
  dashboard_id: string | null;
  version: number | null;
  created_at: Date;
  previous?: Previous | null;
};

/** A rule as it was before its latest page merge: what `unmerge` puts back. `absorbed` are the rules the merge deleted, `raw` the strings that had no rule. */
export type Previous = { name: string; values: string[]; renamer: [string | null, string | null, string | null]; absorbed: RuleRecord[]; raw: string[]; previous: Previous | null };

type Q = Pick<PoolClient, "query">;

/** The columns of a `RuleRecord`. */
export const RECORD_COLUMNS = 'id, kind, table_name, column_name, name, "values", actor_id, actor_kind, actor_label, renamed_by_id, renamed_by_kind, renamed_by_label, dashboard_id, version, created_at, previous';

/** The renamer columns for `actor`, in the order of `RECORD_COLUMNS`; all null for a name that is one of the spellings. */
const renamer = (name: string | null | undefined, values: readonly string[], actor: Actor | null): [string | null, string | null, string | null] =>
  name != null && !values.includes(name) && actor ? [actor.id, actor.kind, publicLabel(actor.label)] : [null, null, null];

export async function loadRecords(db: Q, sourceId: string): Promise<RuleRecord[]> {
  return (await db.query<RuleRecord>(`SELECT ${RECORD_COLUMNS} FROM value_rules WHERE source_id = $1 ORDER BY created_at, id`, [sourceId])).rows;
}

// eslint-disable-next-line no-control-regex
const CONTROL = new RegExp("[\\u0000-\\u001F\\u007F]");
const len = (s: string): number => [...s].length;

/** The name of a rule: trimmed, 1 to 100 characters, no control character; any other character is allowed. Returns the trimmed name or the issue. */
export function ruleName(v: unknown, path = "/name"): { name: string } | { issue: Issue } {
  const name = typeof v === "string" ? v.trim() : "";
  if (typeof v !== "string" || len(name) < 1 || len(name) > RULE_LIMITS.chars || CONTROL.test(name))
    return { issue: { path, message: "Must be a string of 1 to 100 characters without control characters." } };
  return { name };
}

/** The values of a rule: 1 to 100 distinct strings of 1 to 100 characters, kept exactly as given. */
export const validValues = (values: readonly string[]): boolean =>
  values.length >= 1 && values.length <= RULE_LIMITS.values && new Set(values).size === values.length && values.every((v) => len(v) >= 1 && len(v) <= RULE_LIMITS.chars);

/**
 * Whether a new name of a rule would take a value the column has (`value-rules`, "A rename cannot take a value the column has"): another rule's name or a raw value
 * outside the rule, by `variantKey`. The current name and the rule's own spellings are always allowed.
 */
export function nameTaken(name: string, { currentName, own, otherNames, raw }: { currentName: string | null; own: readonly string[]; otherNames: readonly (string | null)[]; raw: readonly string[] }): boolean {
  if (name === currentName) return false;
  const key = variantKey(name);
  const same = (v: string | null): boolean => v !== null && variantKey(v) === key;
  return !own.some(same) && (otherNames.some(same) || raw.some(same));
}

export const nameTakenError = (name: string, path = "/name"): ApiError => {
  const message = `“${name}” is already a value here. Choose another name.`;
  return new ApiError(409, "name_taken", message, { issues: [{ path, message }] });
};

/** The raw values of a column for the name check, which never guesses: a `422` when they cannot be read. None for a column that is gone (an inactive rule). */
export const namedValues = async (deps: ApiDeps, source: SourceRow, table: string, column: string): Promise<string[]> => (await columnValues(deps, source, table, column)).map((g) => g.value);

/** `namedValues` with the rows of each value. */
async function columnValues(deps: ApiDeps, source: SourceRow, table: string, column: string): Promise<{ value: string; rows: number }[]> {
  const unreachable = () => new ApiError(422, "source_unreachable", "The data source could not be reached.");
  const schema = await introspect(deps, source, { redactColumns: (await getSettings(deps.pool)).redactColumns }).catch(() => {
    throw unreachable();
  });
  // a hidden column is refused before any read, so the answer says nothing about its values
  if (schema.tables.find((t) => t.name === table)?.columns.find((c) => c.name === column)?.redacted === true) throw new ApiError(422, "column_hidden", "The column is hidden, so the name cannot be checked.");
  if (!ruleActive(schema, { table_name: table, column_name: column })) return [];
  const adapter = adapterFor(deps, source);
  const read = adapter.readValues;
  if (!read) throw unreachable();
  const got = await withSource(deps, source, (conn) => read.call(adapter, conn, table, column, { timeoutMs: 5000 })).catch(() => {
    throw unreachable();
  });
  if (!got) throw new ApiError(422, "column_too_large", "The column has too many values to check the name.");
  return got;
}

export type NewRecord = { kind: "merge" | "kept"; table: string; column: string; name?: string; values: string[] };

/**
 * Stores records of one source inside the caller's transaction. A raw string that another rule of the column holds moves (a rule left with no value is deleted),
 * then the limits are checked on the result: `422 limit_reached`, and the caller's rollback leaves nothing stored. Serialised per source by a row lock.
 */
export type Move = { ruleId: string; values: string[]; deleted?: Omit<RuleRecord, "values" | "previous"> };

export async function addRecords(c: PoolClient, sourceId: string, recs: readonly NewRecord[], by: { actor: Actor | null; dashboardId: string | null; version: number | null }): Promise<{ ids: string[]; moves: Move[] }> {
  await c.query("SELECT 1 FROM sources WHERE id = $1 FOR UPDATE", [sourceId]);
  const ids: string[] = [];
  const moves: Move[] = [];
  for (const r of recs) {
    if (r.kind === "merge") {
      if (r.values.length > RULE_LIMITS.values) throw new ApiError(422, "limit_reached", "The limit of value rules is reached.");
      const held = (await c.query<RuleRecord>(`SELECT ${RECORD_COLUMNS} FROM value_rules WHERE source_id = $1 AND kind = 'merge' AND table_name = $2 AND column_name = $3`, [sourceId, r.table, r.column])).rows;
      const mine = new Set(r.values);
      for (const h of held) {
        const left = h.values.filter((v) => !mine.has(v));
        if (left.length === h.values.length) continue;
        // what moved is kept for the Undo of this version: the values, and the whole row when the rule was left empty and deleted
        const { values: _all, previous: _undo, ...row } = h; void _all; void _undo;
        moves.push({ ruleId: h.id, values: h.values.filter((v) => mine.has(v)), ...(left.length === 0 && { deleted: row }) });
        if (left.length === 0) await c.query("DELETE FROM value_rules WHERE id = $1", [h.id]);
        else await c.query('UPDATE value_rules SET "values" = $2, previous = NULL WHERE id = $1', [h.id, JSON.stringify(left)]);
      }
    }
    const { rows } = await c.query<{ id: string }>(
      `INSERT INTO value_rules (source_id, kind, table_name, column_name, name, "values", actor_id, actor_kind, actor_label, dashboard_id, version, renamed_by_id, renamed_by_kind, renamed_by_label)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
      [sourceId, r.kind, r.table, r.column, r.name ?? null, JSON.stringify(r.values), by.actor?.id ?? null, by.actor?.kind ?? null, by.actor ? publicLabel(by.actor.label) : null, by.dashboardId, by.version, ...renamer(r.name, r.values, by.actor)],
    );
    ids.push(rows[0]!.id);
  }
  const cols = new Set(recs.filter((r) => r.kind === "merge").map((r) => `${r.table}\0${r.column}`));
  await checkLimits(c, sourceId, cols);
  return { ids, moves };
}

/** `422 limit_reached` when the source, or one of the columns (`table\0column`), holds more records than the limits. */
async function checkLimits(c: PoolClient, sourceId: string, cols: ReadonlySet<string>): Promise<void> {
  const counts = (await c.query<{ table_name: string; column_name: string; n: string }>("SELECT table_name, column_name, count(*) AS n FROM value_rules WHERE source_id = $1 AND kind = 'merge' GROUP BY 1, 2", [sourceId])).rows;
  const total = (await c.query<{ n: string }>("SELECT count(*) AS n FROM value_rules WHERE source_id = $1", [sourceId])).rows[0]!.n;
  if (Number(total) > RULE_LIMITS.perSource || counts.some((x) => cols.has(`${x.table_name}\0${x.column_name}`) && Number(x.n) > RULE_LIMITS.perColumn))
    throw new ApiError(422, "limit_reached", "The limit of value rules is reached.");
}

/** Whether the schema still has the column of a rule as a text column of a table or materialized view (else the rule is inactive). */
export function ruleActive(schema: Schema, r: Pick<RuleRecord, "table_name" | "column_name">): boolean {
  const t = schema.tables.find((x) => x.name === r.table_name);
  return t !== undefined && t.kind !== "view" && t.columns.some((c) => c.name === r.column_name && c.type === "text");
}

/** The schema with the active rules of the source on it, for the compiler (`value-rules`, "Every run of the source applies its rules"): read at the time of the run. */
export async function withValueRules(deps: ApiDeps, source: Pick<SourceRow, "id">, schema: Schema): Promise<Schema> {
  const valueRules = await activeRules(deps, source, schema);
  // the excluded rows too (`row-rules`), never in a model prompt (`withPromptRulesOf`)
  const leaveOuts = leaveOutsOf(schema, await loadRowRules(deps.pool, source.id), utcToday());
  return { ...schema, ...(valueRules.length > 0 && { valueRules }), ...(leaveOuts.length > 0 && { leaveOuts }) };
}

const activeRules = async (deps: ApiDeps, source: Pick<SourceRow, "id">, schema: Schema): Promise<SchemaValueRule[]> =>
  (await loadRecords(deps.pool, source.id)).filter((r) => r.kind === "merge" && r.name !== null && ruleActive(schema, r)).map((r) => ({ table: r.table_name, column: r.column_name, name: r.name!, values: r.values }));

/** The schema of a model prompt (`value-rules-in-prompt`): the names of the active rules on columns that carry `values`, `merged: true` on any other, never a spelling. */
export async function withPromptRulesOf(deps: ApiDeps, source: Pick<SourceRow, "id">, schema: Schema): Promise<Schema> {
  return withPromptRules(schema, await activeRules(deps, source, schema));
}

const audited = (c: Q, source: SourceRow, actor: Actor | null, traceId: string | undefined, dashboardId: string | null, text: string) =>
  insertAudit(c as never, { kind: "settings", status: "ok", durationMs: 0, sourceId: source.id, dashboardId, text, ...(traceId !== undefined && { traceId }), actor });

/** The one audit row of a change of a rule: the words of `value-rules`, the column's name the only data word; no spelling, no rule name, no count of rows (a removal counts its spellings). */
export const ruleAudit = {
  added: (column: string, source: string, n: number, groups = 1, ai = false) =>
    (groups > 1 ? `Value rules added: ${groups} groups, ${n} spellings in “${column}” (${source})` : `Value rule added: ${n} spellings merged in “${column}” (${source})`) + (ai ? " (suggested by AI)" : ""),
  renamed: (column: string, source: string) => `Value rule renamed in “${column}” (${source})`,
  removed: (column: string, source: string, n: number) => `Value rule removed (${n} ${n === 1 ? "spelling" : "spellings"}) in “${column}” (${source})`,
  kept: (column: string, source: string, groups: number) => `Kept separate: ${groups} groups in “${column}” (${source})`,
  undone: (column: string, source: string) => `Value rule undone in “${column}” (${source})`,
};
export { audited as auditRule };

const person = (id: string | null, kind: string | null, label: string | null) => (id === null ? null : { id, kind, label });

/** `values` is what is listed (none for a hidden column); `renamed` and `dashboards` come from the whole rule. */
/** What the undoable merges of a rule brought together: its earlier spellings, then every rule and raw string each merge added. */
function mergedParts(p: Previous): string[][] {
  return [...(p.previous ? mergedParts(p.previous) : [p.values]), ...p.absorbed.map((a) => a.values), ...p.raw.map((s) => [s])];
}

const ruleView = (r: RuleRecord, values: readonly string[], active: boolean, counts: Map<string, number>, dashboards: number) => {
  const rowsOf = (value: string) => ({ value, rows: counts.get(`${r.table_name}\0${r.column_name}\0${value}`) ?? 0 });
  const total = (p: { values: { rows: number }[] }) => p.values.reduce((n, x) => n + x.rows, 0);
  const renamed = r.name !== null && !r.values.includes(r.name);
  return {
    id: r.id,
    table: r.table_name,
    column: r.column_name,
    name: r.name,
    values: values.map(rowsOf),
    canUndo: !!r.previous,
    // a hidden column (`values` is empty) lists no spelling here either
    ...(r.previous && { merged: mergedParts(r.previous).map((part) => ({ values: values.length === 0 ? [] : part.map(rowsOf) })).sort((a, b) => total(b) - total(a)) }),
    active,
    actor: person(r.actor_id, r.actor_kind, r.actor_label),
    renamed,
    renamedBy: renamed ? person(r.renamed_by_id, r.renamed_by_kind, r.renamed_by_label) : null,
    dashboards,
    createdAt: r.created_at.toISOString(),
  };
};

/** The columns (`table\0column`) a dashboard reads as a dimension or a filter field, of the base table or a joined one (a join is named by `as`, else its table). */
function readColumns(doc: Dashboard): Set<string> {
  const out = new Set<string>();
  for (const w of doc.widgets) {
    const q = w.query;
    const joined = new Map((q.joins ?? []).map((j) => [j.as ?? j.table, j.table]));
    const add = (ref: { table?: string | undefined; field: string }) => out.add(`${ref.table === undefined ? q.table : (joined.get(ref.table) ?? ref.table)}\0${ref.field}`);
    q.dimensions.forEach((d) => d.bucket === undefined && add(d));
    q.filters.forEach(add);
  }
  return out;
}

/** What each dashboard of a source reads, those the caller cannot see included: only the number of them leaves the server. */
async function dashboardColumns(db: Q, sourceId: string): Promise<Set<string>[]> {
  const { rows } = await db.query<{ document: unknown }>("SELECT v.document FROM dashboards d JOIN dashboard_versions v ON v.dashboard_id = d.id AND v.version = d.current_version WHERE d.source_id = $1", [sourceId]);
  return rows.flatMap((r) => {
    try {
      return [readColumns(readDocument(r.document))];
    } catch {
      return []; // a document that cannot be read is not counted
    }
  });
}

/** The rows that hold each string of each rule, by one bounded read per column (`readValues`); 0 for a string not found, a hidden column or a read that was not possible. */
async function rowCounts(deps: ApiDeps, source: SourceRow, schema: Schema | undefined, rules: RuleRecord[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const adapter = adapterFor(deps, source);
  const read = adapter.readValues;
  if (!schema || !read) return out;
  const cols = [...new Set(rules.filter((r) => ruleActive(schema, r)).map((r) => `${r.table_name}\0${r.column_name}`))];
  const hidden = (t: string, c: string) => schema.tables.find((x) => x.name === t)?.columns.find((x) => x.name === c)?.redacted === true;
  const todo = cols.map((k) => k.split("\0") as [string, string]).filter(([t, c]) => !hidden(t, c));
  if (todo.length === 0) return out;
  try {
    await withSource(deps, source, async (conn) => {
      const started = Date.now();
      for (const [t, c] of todo) {
        const left = 5000 - (Date.now() - started);
        if (left <= 0) return;
        const got = await read.call(adapter, conn, t, c, { timeoutMs: Math.min(2000, left) });
        for (const g of got ?? []) out.set(`${t}\0${c}\0${g.value}`, g.rows);
      }
    });
  } catch {
    /* a source that cannot be read leaves the counts at 0 */
  }
  return out;
}

export function valueRuleRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const { pool } = deps;
  const ruleOf = async (sourceId: string, ruleId: string): Promise<RuleRecord> => {
    const r = isUuid(ruleId) ? (await pool.query<RuleRecord>(`SELECT ${RECORD_COLUMNS} FROM value_rules WHERE id = $1 AND source_id = $2 AND kind = 'merge'`, [ruleId, sourceId])).rows[0] : undefined;
    if (!r) throw new ApiError(404, "rule_not_found", "No such rule.");
    return r;
  };
  // a source that cannot be read: every rule is shown as active with no counts
  const views = async (source: SourceRow, rules: RuleRecord[]) => {
    let schema: Schema | undefined;
    try {
      schema = await introspect(deps, source, { redactColumns: (await getSettings(pool)).redactColumns });
    } catch {
      schema = undefined;
    }
    const counts = await rowCounts(deps, source, schema, rules);
    const reads = await dashboardColumns(pool, source.id);
    // a hidden column keeps its rule but lists no spelling
    const hidden = (r: RuleRecord) => schema?.tables.find((t) => t.name === r.table_name)?.columns.find((c) => c.name === r.column_name)?.redacted === true;
    return rules.map((r) => ruleView(r, hidden(r) ? [] : r.values, schema === undefined || ruleActive(schema, r), counts, reads.filter((d) => d.has(`${r.table_name}\0${r.column_name}`)).length));
  };

  route("/api/v1/sources/:id/value-rules", {
    GET: async (req) => {
      const source = await findSource(pool, (req.params as { id: string }).id, { actor: req.actor, need: "use" });
      const rules = (await loadRecords(pool, source.id)).filter((r) => r.kind === "merge");
      if (rules.length === 0) return { rules: [] };
      return { rules: await views(source, rules) };
    },
  });

  const sameColumn = (a: RuleRecord, b: RuleRecord) => a.kind === "merge" && a.id !== b.id && a.table_name === b.table_name && a.column_name === b.column_name;
  const sourceRule = async (req: { params: unknown; actor: Actor | null }) => {
    const p = req.params as { id: string; ruleId: string };
    const source = await findSource(pool, p.id, { actor: req.actor, need: "use" });
    return { source, rule: await ruleOf(source.id, p.ruleId) };
  };

  route("/api/v1/sources/:id/value-rules/:ruleId/merge-options", {
    GET: async (req) => {
      const { source, rule } = await sourceRule(req);
      const raw = await columnValues(deps, source, rule.table_name, rule.column_name);
      const others = (await loadRecords(pool, source.id)).filter((r) => sameColumn(r, rule));
      const rows = new Map(raw.map((x) => [x.value, x.rows]));
      const held = new Set([rule, ...others].flatMap((r) => r.values));
      const total = (o: { values: { rows: number }[] }) => o.values.reduce((n, x) => n + x.rows, 0);
      const options = [
        ...others.map((r) => ({ ruleId: r.id, name: r.name!, values: r.values.map((value) => ({ value, rows: rows.get(value) ?? 0 })) })),
        // a string a rule cannot hold (empty, or too long) is no option
        ...raw.filter((x) => !held.has(x.value) && validValues([x.value])).map((x) => ({ value: x.value, name: x.value, values: [{ value: x.value, rows: x.rows }] })),
      ].sort((a, b) => total(b) - total(a));
      return { options, dashboards: await dashboardsReading(pool, source.id, rule.table_name, rule.column_name) };
    },
  });

  route("/api/v1/sources/:id/value-rules/:ruleId/merge", {
    POST: async (req) => {
      const { source, rule } = await sourceRule(req);
      const body = bodyObject(req.body, ["with", "name"], ["with", "name"]);
      const issues: Issue[] = [];
      const picks = Array.isArray(body["with"]) ? (body["with"] as unknown[]) : [];
      const ids = new Set<string>();
      const strings = new Set<string>();
      for (const [i, x] of picks.entries()) {
        const [key, v, ...more] = isRecord(x) ? Object.entries(x).flat() : [];
        if (more.length === 0 && key === "ruleId" && typeof v === "string" && isUuid(v)) ids.add(v);
        else if (more.length === 0 && key === "value" && typeof v === "string") strings.add(v);
        else issues.push({ path: `/with/${i}`, message: "Must be { ruleId } or { value }." });
      }
      if (picks.length === 0 || picks.length > RULE_LIMITS.values) issues.push({ path: "/with", message: "Must be a list of 1 to 100 values." });
      const n = ruleName(body["name"]);
      if ("issue" in n) issues.push(n.issue);
      if (issues.length > 0 || "issue" in n) throw invalid(issues);

      const raw = await namedValues(deps, source, rule.table_name, rule.column_name);
      const next = await inTransaction(pool, async (c) => {
        await c.query("SELECT 1 FROM sources WHERE id = $1 FOR UPDATE", [source.id]);
        const records = await loadRecords(c, source.id);
        const now = records.find((r) => r.id === rule.id);
        if (!now) throw new ApiError(404, "rule_not_found", "No such rule.");
        const others = records.filter((r) => sameColumn(r, now));
        const absorbed = others.filter((r) => ids.has(r.id));
        const held = new Set([now, ...others].flatMap((r) => r.values));
        if (absorbed.length !== ids.size || [...strings].some((s) => held.has(s) || !raw.includes(s))) throw new ApiError(409, "finding_decided", "These values changed. Choose again.");
        const all = [...now.values, ...absorbed.flatMap((r) => r.values), ...strings];
        if (!validValues(all)) throw new ApiError(422, "limit_reached", "The limit of value rules is reached.");
        const rest = others.filter((r) => !ids.has(r.id));
        const own = [...all, now.name!, ...absorbed.map((r) => r.name!)];
        if (nameTaken(n.name, { currentName: now.name, own, otherNames: rest.map((r) => r.name), raw: [...raw.filter((x) => !all.includes(x)), ...rest.flatMap((r) => r.values)] })) throw nameTakenError(n.name);
        const before: Previous["renamer"] = [now.renamed_by_id, now.renamed_by_kind, now.renamed_by_label];
        // a name that stays keeps who gave it
        const by = n.name === now.name && !all.includes(n.name) ? before : renamer(n.name, all, req.actor);
        const previous: Previous = { name: now.name!, values: now.values, renamer: before, absorbed, raw: [...strings], previous: now.previous ?? null };
        await c.query("DELETE FROM value_rules WHERE id = ANY($1)", [absorbed.map((r) => r.id)]);
        await c.query('UPDATE value_rules SET "values" = $2, name = $3, renamed_by_id = $4, renamed_by_kind = $5, renamed_by_label = $6, previous = $7 WHERE id = $1', [now.id, JSON.stringify(all), n.name, ...by, JSON.stringify(previous)]);
        await audited(c, source, req.actor, req.traceId, null, ruleAudit.added(now.column_name, source.name, all.length));
        return { ...now, values: all, name: n.name, renamed_by_id: by[0], renamed_by_kind: by[1], renamed_by_label: by[2], previous };
      });
      return (await views(source, [next]))[0];
    },
  });

  route("/api/v1/sources/:id/value-rules/:ruleId/unmerge", {
    POST: async (req) => {
      const { source, rule } = await sourceRule(req);
      const next = await inTransaction(pool, async (c) => {
        await c.query("SELECT 1 FROM sources WHERE id = $1 FOR UPDATE", [source.id]);
        const now = (await loadRecords(c, source.id)).find((r) => r.id === rule.id);
        if (!now?.previous) throw new ApiError(409, "nothing_to_undo", "There is no merge to undo.");
        const p = now.previous;
        await c.query('UPDATE value_rules SET "values" = $2, name = $3, renamed_by_id = $4, renamed_by_kind = $5, renamed_by_label = $6, previous = $7 WHERE id = $1', [now.id, JSON.stringify(p.values), p.name, ...p.renamer, p.previous && JSON.stringify(p.previous)]);
        for (const a of p.absorbed)
          await c.query(
            `INSERT INTO value_rules (id, source_id, kind, table_name, column_name, name, "values", actor_id, actor_kind, actor_label, dashboard_id, version, created_at, renamed_by_id, renamed_by_kind, renamed_by_label, previous)
             VALUES ($1, $2, 'merge', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
            [a.id, source.id, a.table_name, a.column_name, a.name, JSON.stringify(a.values), a.actor_id, a.actor_kind, a.actor_label, a.dashboard_id, a.version, a.created_at, a.renamed_by_id, a.renamed_by_kind, a.renamed_by_label, a.previous && JSON.stringify(a.previous)],
          );
        await checkLimits(c, source.id, new Set([`${now.table_name}\0${now.column_name}`]));
        await audited(c, source, req.actor, req.traceId, null, ruleAudit.undone(now.column_name, source.name));
        return { ...now, values: p.values, name: p.name, renamed_by_id: p.renamer[0], renamed_by_kind: p.renamer[1], renamed_by_label: p.renamer[2], previous: p.previous };
      });
      return (await views(source, [next]))[0];
    },
  });

  route("/api/v1/sources/:id/value-rules/:ruleId", {
    PATCH: async (req) => {
      const p = req.params as { id: string; ruleId: string };
      const source = await findSource(pool, p.id, { actor: req.actor, need: "use" });
      const rule = await ruleOf(source.id, p.ruleId);
      const body = bodyObject(req.body, ["name"], ["name"]);
      const n = ruleName(body["name"]);
      if ("issue" in n) throw invalid([n.issue]);
      const changed = n.name !== rule.name;
      const by = renamer(n.name, rule.values, req.actor);
      const raw = changed ? await namedValues(deps, source, rule.table_name, rule.column_name) : [];
      await inTransaction(pool, async (c) => {
        if (changed) {
          await c.query("SELECT 1 FROM sources WHERE id = $1 FOR UPDATE", [source.id]);
          const others = (await loadRecords(c, source.id)).filter((r) => r.kind === "merge" && r.id !== rule.id && r.table_name === rule.table_name && r.column_name === rule.column_name);
          // other rules' spellings are raw values too, also those past the rows that were read
          if (nameTaken(n.name, { currentName: rule.name, own: rule.values, otherNames: others.map((r) => r.name), raw: [...raw.filter((x) => !rule.values.includes(x)), ...others.flatMap((r) => r.values)] })) throw nameTakenError(n.name);
        }
        await c.query("UPDATE value_rules SET name = $2, renamed_by_id = $3, renamed_by_kind = $4, renamed_by_label = $5 WHERE id = $1", [rule.id, n.name, ...by]);
        await audited(c, source, req.actor, req.traceId, null, ruleAudit.renamed(rule.column_name, source.name));
      });
      const now = { ...rule, name: n.name, renamed_by_id: by[0], renamed_by_kind: by[1], renamed_by_label: by[2] };
      return (await views(source, [now]))[0];
    },
    DELETE: async (req, reply) => {
      const p = req.params as { id: string; ruleId: string };
      const source = await findSource(pool, p.id, { actor: req.actor, need: "use" });
      const rule = await ruleOf(source.id, p.ruleId);
      await inTransaction(pool, async (c) => {
        await c.query("DELETE FROM value_rules WHERE id = $1", [rule.id]);
        await audited(c, source, req.actor, req.traceId, null, ruleAudit.removed(rule.column_name, source.name, rule.values.length));
      });
      return reply.code(204).send();
    },
  });
}
