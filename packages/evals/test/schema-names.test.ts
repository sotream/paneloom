import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { evalCases, seedSchemas, type Check, type EvalCase } from "../src/index.js";

// A case may never assert a schema fact that is false: every table, column and relation that a check, a chat setup or a scripted
// answer names exists in the static schema of the case's dataset. A check that names a missing name on purpose says so with `"absent": true`;
// the scripted answers of an `offlineOnly` case are not read, because such a case scripts a failure a real model does not make.

type Q = { table?: unknown; joins?: { table?: unknown; as?: unknown; via?: unknown }[]; measures?: { table?: unknown; field?: unknown }[]; dimensions?: { table?: unknown; field?: unknown }[]; filters?: { table?: unknown; field?: unknown }[] };
/** The checks whose `table` is a table, whose `column` or `field` is a column (of `table` when the check names one), and whose `tables` are tables. */
const TABLE = ["uses_table", "uses_column", "not_uses_column", "filter_on", "added_groups_by", "uses_join", "not_uses_join", "join_via"];
const COLUMN = ["uses_column", "not_uses_column"];
const FIELD = ["filter_on", "filter_on_any", "added_groups_by", "uses_aggregation", "uses_bucket", "ordered_by", "has_filter_widget_on", "no_filter_widget_on"];
const TABLES = ["selection_includes", "selection_chosen_includes"];

const flat = (checks: Check[]): Check[] => checks.flatMap((k) => (k.type === "any_of" && Array.isArray(k["of"]) ? [k, ...flat((k["of"] as Check[][]).flat())] : [k]));

/** Every name of a case that is not in its dataset's static schema, as "<case> <where>: <name>". */
export function missingNames(c: EvalCase): string[] {
  const schema = seedSchemas[c.dataset];
  const columns = new Map(schema.tables.map((t) => [t.name, new Set(t.columns.map((col) => col.name))]));
  const relations = new Set((schema.relations ?? []).map((r) => r.name));
  const anyColumn = (name: string) => [...columns.values()].some((s) => s.has(name));
  const out: string[] = [];
  const miss = (where: string, name: unknown) => out.push(`${c.id} ${where}: ${String(name)}`);

  const checks = flat(c.checks);
  const aliases = new Map<string, string>();
  for (const k of checks) if (k.type === "uses_join" && typeof k["as"] === "string" && typeof k["table"] === "string") aliases.set(k["as"], k["table"]);
  const real = (t: string) => aliases.get(t) ?? t;
  for (const k of checks) {
    if (k["absent"] === true) continue;
    const where = `check ${k.type}`;
    const table = typeof k["table"] === "string" ? real(k["table"]) : undefined;
    if (TABLE.includes(k.type) && k["table"] !== undefined && !columns.has(table!)) miss(where, k["table"]);
    if (TABLES.includes(k.type)) for (const t of k["tables"] as string[]) if (!columns.has(t)) miss(where, t);
    if (k.type === "join_via" && !relations.has(String(k["via"]))) miss(where, k["via"]);
    const col = COLUMN.includes(k.type) ? k["column"] : FIELD.includes(k.type) ? k["field"] : undefined;
    if (col === undefined) continue;
    if (table !== undefined ? !columns.get(table)?.has(String(col)) : !anyColumn(String(col))) miss(where, table === undefined ? col : `${table}.${String(col)}`);
  }

  // a query of a scripted answer or of the chat setup: the base table, the joins (and their relation), and every column a measure, dimension or filter reads
  const query = (where: string, q: Q) => {
    const base = String(q.table);
    if (!columns.has(base)) return miss(where, base);
    const names = new Map<string, string>([[base, base]]);
    for (const j of q.joins ?? []) {
      if (!columns.has(String(j.table))) miss(`${where} join`, j.table);
      if (j.via !== undefined && !relations.has(String(j.via))) miss(`${where} join via`, j.via);
      names.set(String(j.as ?? j.table), String(j.table));
    }
    for (const r of [...(q.measures ?? []), ...(q.dimensions ?? []), ...(q.filters ?? [])]) {
      if (r.field === undefined) continue; // count(*)
      const t = names.get(String(r.table ?? base));
      if (t === undefined) miss(`${where} reference`, r.table);
      else if (columns.has(t) && !columns.get(t)!.has(String(r.field))) miss(where, `${t}.${String(r.field)}`);
    }
  };
  const walk = (where: string, v: unknown): void => {
    if (Array.isArray(v)) return v.forEach((x) => walk(where, x));
    if (typeof v !== "object" || v === null) return;
    const o = v as Record<string, unknown>;
    if (typeof o["query"] === "object" && o["query"] !== null && "table" in (o["query"] as object)) query(where, o["query"] as Q);
    for (const [k, x] of Object.entries(o)) if (k !== "query") walk(where, x);
  };
  if (c.chat) walk("chat setup", c.chat.dashboard);
  if (!c.offlineOnly) {
    const file = JSON.parse(readFileSync(new URL(`../scripted/${c.id}.json`, import.meta.url), "utf8")) as { responses: unknown[] };
    // the known alternatives are answers that pass, so they name real things too; the known wrong answers (`.wrong.json`) are not read: they may name a missing column on purpose (eval-case-fairness)
    const altFile = new URL(`../scripted/${c.id}.alternatives.json`, import.meta.url);
    const alternatives = existsSync(altFile) ? (JSON.parse(readFileSync(altFile, "utf8")) as { what: string; responses: unknown[] }[]) : [];
    const lists = [{ name: "scripted answer", responses: file.responses }, ...alternatives.map((a) => ({ name: `alternative "${a.what}"`, responses: a.responses }))];
    for (const { name, responses } of lists)
      responses.forEach((r, i) => {
        if (typeof r !== "string") return;
        let parsed: unknown;
        try {
          parsed = JSON.parse(r);
        } catch {
          return; // a scripted answer that is not JSON names nothing
        }
        const p = parsed as { tables?: unknown };
        if (Array.isArray(p.tables)) for (const t of p.tables) if (!columns.has(String(t))) miss(`${name} ${i} selection`, t);
        walk(`${name} ${i}`, parsed);
      });
  }
  return out;
}

describe("every name a case uses is in its dataset's static schema", () => {
  it(`all ${evalCases.length} cases: checks, chat setups and scripted answers`, () => {
    expect(evalCases.flatMap(missingNames)).toEqual([]);
  });
  it("the guard finds a misspelt table, column and relation", () => {
    const c = structuredClone(evalCases.find((x) => x.id === "aw-inventory-by-location")!);
    c.checks = [...c.checks, { type: "uses_column", table: "workorder", column: "status" }, { type: "selection_includes", tables: ["no_table"] }, { type: "join_via", table: "location", via: "no_fk" }];
    expect(missingNames(c)).toEqual(["aw-inventory-by-location check uses_column: workorder.status", "aw-inventory-by-location check selection_includes: no_table", "aw-inventory-by-location check join_via: no_fk"]);
    c.checks[c.checks.length - 3]!["absent"] = true;
    expect(missingNames(c)).toHaveLength(2);
  });
  it("lists every check that names a missing name on purpose", () => {
    const uses = evalCases.flatMap((c) => flat(c.checks).filter((k) => k["absent"] === true).map((k) => `${c.id} ${k.type}`));
    // the model is told there is no "region" column; the check makes sure it does not invent one
    expect(uses).toEqual(["chat-answers-a-question not_uses_column"]);
  });
});
