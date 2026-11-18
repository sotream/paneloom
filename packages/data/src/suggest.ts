import { createHash } from "node:crypto";
import type { QuerySpec, ResolvedJoin } from "@paneloom/catalog";
import { fromClause, type JoinStep } from "./compile.js";
import type { Dialect } from "./dialect.js";
import type { IndexAdvice, Schema, SchemaTable } from "./types.js";

// Suggested SQL: text for a person to read and run. This module takes no connection, pool or adapter and sends nothing: the text is returned, never executed.
// It is built from introspected identifiers and counts only (never from a model answer, a request, a `via`, a constraint name or a plan name), and an identifier
// outside a conservative character set gives no text at all.

/** The first line of every suggestion. */
export const SUGGESTION_NOTE = "-- Suggested by Paneloom. Review it before you run it. Paneloom never runs it.";
/** Unicode letters and digits, `_`, `$`, space and hyphen; no leading space or hyphen; at most 63 characters. No quote, backtick, semicolon, backslash, comment marker, control, line break, bidirectional or zero-width character gets in. */
export const SAFE_IDENTIFIER = /^[\p{L}\p{N}_$][\p{L}\p{N}_$ -]{0,62}$/u;
const MAX_NAME = 63;

const safe = (...names: string[]): boolean => names.every((n) => typeof n === "string" && SAFE_IDENTIFIER.test(n));

/** A generated name: spaces become `_`; one over 63 characters is cut to 55 and gets the first 8 hexadecimal characters of the SHA-256 of the whole name. */
export function generatedName(full: string): string {
  const s = full.replace(/ /g, "_");
  const chars = [...s];
  if (chars.length <= MAX_NAME) return s;
  return chars.slice(0, MAX_NAME - 8).join("") + createHash("sha256").update(s).digest("hex").slice(0, 8);
}

/** The text of `Dialect.createIndex` for the advice, or `undefined` when the dialect has none or an identifier is not safe. */
export function suggestIndexSql(dialect: Dialect, namespace: string, advice: IndexAdvice): string | undefined {
  if (dialect.createIndex === undefined || advice.columns.length === 0) return undefined;
  const name = generatedName(`${advice.table}_${advice.columns.join("_")}_idx`);
  if (!safe(namespace, advice.table, name, ...advice.columns)) return undefined;
  return `${SUGGESTION_NOTE}\n${dialect.createIndex({ schema: namespace, table: advice.table, columns: advice.columns, name })}`;
}

type Ref = { field: string; table?: string | undefined };

/**
 * The text of `Dialect.createView` over the compiler's own `FROM` and joins (no `WHERE`, no aggregate, no `LIMIT`): the columns are the non-hidden columns the
 * spec uses (measures, dimensions, conditions, in that order), a joined one written `<join name>.<column> AS <join name>_<column>`. `undefined` when the dialect has
 * no view, a used column is missing or hidden, a relation is not in the schema, two columns of the view would have one name, or an identifier is not safe.
 */
export function suggestViewSql(dialect: Dialect, namespace: string, schema: Schema, spec: QuerySpec, joins: readonly ResolvedJoin[]): string | undefined {
  if (dialect.createView === undefined || joins.length === 0) return undefined;
  const q = dialect.quote;
  const tableOf = (name: string): SchemaTable | undefined => schema.tables.find((t) => t.name === name);
  const instances = new Map<string, SchemaTable>();
  const base = tableOf(spec.table);
  if (base === undefined) return undefined;
  instances.set(spec.table, base);
  const steps: JoinStep[] = [];
  for (const j of joins) {
    const t = tableOf(j.table);
    const rel = (schema.relations ?? []).find((r) => r.name === j.relation.name && r.from === j.relation.from && r.to === j.relation.to);
    if (t === undefined || rel === undefined) return undefined;
    instances.set(j.name, t);
    steps.push({ table: j.table, name: j.name, parent: j.parent, keys: rel.columns });
  }

  const refs: Ref[] = [];
  for (const r of [...spec.measures, ...spec.dimensions, ...spec.filters] as { field?: string | undefined; table?: string | undefined }[]) {
    if (r.field === undefined) continue;
    const table = r.table === undefined || r.table === spec.table ? undefined : r.table;
    if (!refs.some((x) => x.field === r.field && x.table === table)) refs.push({ field: r.field, table });
  }
  if (refs.length === 0) return undefined;

  const columns: string[] = [];
  const names = new Set<string>();
  for (const r of refs) {
    const instance = r.table ?? spec.table;
    const col = instances.get(instance)?.columns.find((c) => c.name === r.field);
    if (col === undefined || col.redacted === true) return undefined;
    const as = r.table === undefined ? r.field : `${instance}_${r.field}`;
    if (!safe(instance, r.field, as) || names.has(as)) return undefined;
    names.add(as);
    columns.push(r.table === undefined ? `${q(instance)}.${q(r.field)}` : `${q(instance)}.${q(r.field)} AS ${q(as)}`);
  }
  const name = generatedName(`${spec.table}_with_${joins.map((j) => j.name).join("_")}`);
  const identifiers = [namespace, spec.table, name, ...steps.flatMap((s) => [s.table, s.name, s.parent, ...s.keys.flatMap((k) => [k.from, k.to])])];
  if (!safe(...identifiers)) return undefined;
  const select = `SELECT ${columns.join(", ")} FROM ${fromClause(dialect, namespace, spec.table, steps)}`;
  return `${SUGGESTION_NOTE}\n${dialect.createView({ schema: namespace, name, select })}`;
}
