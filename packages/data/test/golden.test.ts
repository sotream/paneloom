// The compiler's Postgres output is frozen: `golden/postgres-compile.json` holds specs with the `sql`, `params` and `columns`
// (or the error code and path) that the compiler wrote before the dialect refactor. A change of the compiler that changes
// any of them fails here. To record it again on purpose: `GOLDEN_WRITE=1 pnpm --filter @paneloom/data exec vitest run test/golden.test.ts`.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compileQuery } from "../src/compile.js";
import { assertSingleSelect, DataError, createPostgresAdapter, postgresCapabilities, postgresDialect, type CompileOptions, type Dialect, type Schema } from "../src/index.js";
import { injectionCorpus } from "../src/conformance/index.js";
import { FX_SCHEMA, Q_COUNT, Q_RAW } from "./fixtures.js";
import { specCorpus } from "./spec-corpus.js";

const FILE = fileURLToPath(new URL("./golden/postgres-compile.json", import.meta.url));
const EVALS = fileURLToPath(new URL("../../evals/scripted/", import.meta.url));

type Outcome = { sql: string; params: unknown; columns: unknown } | { error: { code: string; path: string | undefined } };
/** `expect` holds the outcome for each of the four `VARIANTS`, in order. */
type Entry = { id: string; schema: string; spec: unknown; expect: Outcome[] };
type Golden = { schemas: Record<string, Schema>; entries: Entry[] };

const adapter = createPostgresAdapter();
const col = (name: string, type: Schema["tables"][number]["columns"][number]["type"], extra: object = {}) => ({ name, type, nativeType: type, nullable: true, ...extra });
const GRID: Schema = {
  ...FX_SCHEMA,
  tables: [
    ...FX_SCHEMA.tables,
    { name: "people", kind: "table", columns: [col("born", "date"), col("kind", "text", { enumValues: ["b", "a"] }), col("secret", "text", { redacted: true }), col("n", "number")] },
  ],
};
const WEIRD: Schema = {
  namespace: 'na"me', truncated: false,
  tables: [{ name: 'we"ird; name', kind: "table", columns: [col('col"; DROP TABLE x; --', "text")] }],
};

const run = (spec: unknown, schema: Schema, options: CompileOptions): Outcome => {
  try {
    const c = adapter.compile(spec, schema, options);
    return { sql: c.sql, params: c.params, columns: c.columns };
  } catch (e) {
    if (!(e instanceof DataError)) throw e;
    return { error: { code: e.code, path: e.path } };
  }
};

const VARIANTS: CompileOptions[] = [{}, { distinct: true }, { extraRow: true }, { distinct: true, extraRow: true }];
const base = (over: object) => ({ source: "x", table: "events", measures: [], dimensions: [], filters: [], orderBy: [], limit: 100, ...over });

function specs(): [string, string, unknown][] {
  const out: [string, string, unknown][] = [["count", "fx", Q_COUNT], ["raw", "fx", Q_RAW]];
  for (const [id, [spec]] of specCorpus()) out.push([`spec-corpus/${id}`, "fx", spec]);
  for (const e of injectionCorpus) out.push([`injection/${e.id}`, "fx", e.spec]);
  const m = (agg: string, field?: string) => ({ agg, ...(field && { field }), alias: "m" });
  for (const b of ["hour", "day", "week", "month", "quarter", "year", "decade"])
    for (const dir of ["asc", "desc"])
      for (const [field, table] of [["happened_at", "events"], ["born", "people"], ["kind", "events"]] as const) {
        out.push([`bucket/${b}/${dir}/${field}/count`, "grid", base({ table, dimensions: [{ field, alias: "d", bucket: b }], measures: [m("count")], orderBy: [{ by: "d", dir }] })]);
        out.push([`bucket/${b}/${dir}/${field}/only`, "grid", base({ table, dimensions: [{ field, alias: "d", bucket: b }], orderBy: [{ by: "d", dir }] })]);
      }
  for (const agg of ["count", "count_distinct", "sum", "avg", "min", "max", "median"])
    for (const field of [undefined, "id", "kind", "amount", "happened_at", "ok", "nope"])
      out.push([`agg/${agg}/${field}`, "grid", base({ measures: [m(agg, field)], dimensions: [{ field: "kind", alias: "k" }] })]);
  const values: Record<string, unknown[]> = {
    number: [1, 2.5, -3], text: ["a", "O'Brien", "50%_\\", "", "$1", 'q"q'], boolean: [true, false],
    date: ["2026-02-01", "2026-02-01T10:00:00Z", "nope"], timestamp: ["2026-02-28", "2026-02-28T23:59:59Z", "2026-02-01T10:30", "9999-12-31", "2026-02-01T10:00:00.250+02:00"],
  };
  const fields: Record<string, [string, string]> = { number: ["events", "amount"], text: ["events", "kind"], boolean: ["events", "ok"], date: ["people", "born"], timestamp: ["events", "happened_at"] };
  for (const op of ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "starts_with", "in", "not_in", "between", "is_null", "is_not_null"])
    for (const [type, vs] of Object.entries(values)) {
      const [table, field] = fields[type]!;
      const f = (value?: unknown) => base({ table, dimensions: [{ field, alias: "d" }], filters: [value === undefined ? { field, op } : { field, op, value }] });
      if (op === "is_null" || op === "is_not_null") out.push([`op/${op}/${type}`, "grid", f()]);
      else if (op === "in" || op === "not_in") { out.push([`op/${op}/${type}/many`, "grid", f(vs)]); out.push([`op/${op}/${type}/one`, "grid", f(vs.slice(0, 1))]); }
      else if (op === "between") for (const [i, a] of vs.entries()) out.push([`op/between/${type}/${show(a)}`, "grid", f([a, vs[(i + 1) % vs.length]])]);
      else for (const v of vs) out.push([`op/${op}/${type}/${show(v)}`, "grid", f(v)]);
    }
  out.push(["ops/mixed", "grid", base({ dimensions: [{ field: "id", alias: "id" }], filters: [
    { field: "kind", op: "in", value: ["signup", "refund"] }, { field: "happened_at", op: "between", value: ["2026-02-01", "2026-02-28"] },
    { field: "note", op: "contains", value: "x" }, { field: "id", op: "neq", value: 3 }], orderBy: [{ by: "id", dir: "desc" }] })]);
  out.push(["multi-order", "grid", base({ dimensions: [{ field: "kind", alias: "k" }, { field: "ok", alias: "o" }], measures: [m("sum", "amount")], orderBy: [{ by: "m", dir: "desc" }, { by: "k", dir: "asc" }, { by: "o", dir: "desc" }] })]);
  out.push(["enum", "grid", base({ table: "people", dimensions: [{ field: "kind", alias: "k" }], measures: [m("count")] })]);
  out.push(["hidden", "grid", base({ table: "people", dimensions: [{ field: "secret", alias: "s" }] })]);
  out.push(["weird", "weird", base({ table: 'we"ird; name', dimensions: [{ field: 'col"; DROP TABLE x; --', alias: "c" }], limit: 5 })]);
  out.push(["keyword-aliases", "grid", base({ measures: [{ agg: "count", alias: "select" }], dimensions: [{ field: "kind", alias: "from" }], orderBy: [{ by: "from", dir: "asc" }] })]);
  for (const limit of [1, 10000, 10001, 0]) out.push([`limit/${limit}`, "grid", base({ dimensions: [{ field: "id", alias: "id" }], limit })]);
  out.push(["empty", "grid", base({})]);
  out.push(["no-table", "grid", base({ table: "nope" })]);
  return out;
}
const show = (v: unknown) => JSON.stringify(v);

/** The widget queries of the eval cases (scripted answers), each case with a schema read off its own queries. */
function evalSpecs(schemas: Record<string, Schema>): [string, string, unknown][] {
  const out: [string, string, unknown][] = [];
  for (const f of readdirSync(EVALS).sort()) {
    const { responses } = JSON.parse(readFileSync(EVALS + f, "utf8")) as { responses: string[] };
    const queries: { table: string; dimensions?: { field: string; bucket?: string }[]; measures?: { agg: string; field?: string }[]; filters?: { field: string; op: string; value?: unknown }[]; [k: string]: unknown }[] = [];
    for (const text of responses) {
      try {
        for (const w of (JSON.parse(text) as { widgets?: { query: never }[] }).widgets ?? []) queries.push(w.query);
      } catch {
        // not a dashboard answer
      }
    }
    const tables = new Map<string, Map<string, "number" | "text" | "boolean" | "timestamp">>();
    const use = (t: string, c: string | undefined, type: "number" | "text" | "boolean" | "timestamp") => {
      if (c === undefined) return;
      const cols = tables.get(t) ?? new Map();
      tables.set(t, cols);
      if (!cols.has(c) || type !== "text") cols.set(c, type);
    };
    for (const q of queries) {
      for (const d of q.dimensions ?? []) use(q.table, d.field, d.bucket ? "timestamp" : "text");
      for (const x of q.measures ?? []) use(q.table, x.field, ["sum", "avg"].includes(x.agg) ? "number" : "text");
      for (const x of q.filters ?? []) {
        const v = Array.isArray(x.value) ? x.value[0] : x.value;
        use(q.table, x.field, typeof v === "number" ? "number" : typeof v === "boolean" ? "boolean" : typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? "timestamp" : "text");
      }
    }
    const key = `evals/${f.replace(/\.json$/, "")}`;
    schemas[key] = { namespace: "eval", truncated: false, tables: [...tables].map(([name, cols]) => ({ name, kind: "table", columns: [...cols].map(([n, t]) => col(n, t)) })) };
    queries.forEach((q, i) => out.push([`${key}/${i}`, key, q]));
  }
  return out;
}

function generate(): Golden {
  const schemas: Record<string, Schema> = { fx: FX_SCHEMA, grid: GRID, weird: WEIRD };
  const all = [...specs(), ...evalSpecs(schemas)];
  const entries: Entry[] = [];
  for (const [id, schema, spec] of all) entries.push({ id, schema, spec, expect: VARIANTS.map((o) => run(spec, schemas[schema]!, o)) });
  return { schemas, entries };
}

describe("the Postgres compile output is frozen", () => {
  if (process.env["GOLDEN_WRITE"] === "1") it("writes the golden file", () => writeFileSync(FILE, JSON.stringify(generate()) + "\n"));
  else if (!existsSync(FILE)) it("has a golden file", () => expect(existsSync(FILE)).toBe(true));
  else {
    const golden = JSON.parse(readFileSync(FILE, "utf8")) as Golden;
    it("has entries of every kind", () => {
      expect(golden.entries.length).toBeGreaterThan(500);
      expect(golden.entries.some((e) => "sql" in e.expect[0]!)).toBe(true);
      expect(golden.entries.some((e) => "error" in e.expect[0]!)).toBe(true);
    });
    it("compiles every recorded query to the same sql, params, columns or error", () => {
      const bad = golden.entries.filter((e) => JSON.stringify(VARIANTS.map((o) => run(e.spec, golden.schemas[e.schema]!, o))) !== JSON.stringify(e.expect));
      expect(bad.map((e) => e.id)).toEqual([]);
    });
  }
});

describe("the dialect is the only thing that changes the text", () => {
  // a dialect with other quotes, `?` placeholders, a literal LIMIT and GROUP BY for distinct: enough to see that every seam is used
  const other: Dialect = {
    ...postgresDialect,
    quote: (n) => `\`${n.replace(/`/g, "``")}\``,
    placeholder: () => "?",
    limit: (n) => `LIMIT ${n}`,
    groupDistinct: true,
    inList: (c, vs, not, param) => `${c} ${not ? "NOT IN" : "IN"} (${vs.map((v) => param(v)).join(", ")})`,
    dateValue: (iso) => iso.replace("T", " ").replace("Z", ""),
  };
  const spec = base({ dimensions: [{ field: "kind", alias: "kind" }], filters: [{ field: "kind", op: "in", value: ["a", "b"] }, { field: "happened_at", op: "gte", value: "2026-02-01T10:00:00Z" }], orderBy: [{ by: "kind", dir: "asc" }], limit: 10 });
  it("writes the SQL of the dialect it is given", () => {
    const c = compileQuery(spec, FX_SCHEMA, postgresCapabilities, { distinct: true, extraRow: true }, other);
    expect(c.sql).toBe("SELECT `kind` AS `kind` FROM `fx`.`events` WHERE `kind` IN (?, ?) AND `happened_at` >= ? GROUP BY 1 ORDER BY `kind` ASC NULLS LAST LIMIT 11");
    expect(c.params).toEqual(["a", "b", "2026-02-01 10:00:00"]);
  });
  it("the default dialect is Postgres", () => {
    expect(compileQuery(spec, FX_SCHEMA, postgresCapabilities)).toEqual(compileQuery(spec, FX_SCHEMA, postgresCapabilities, {}, postgresDialect));
  });
  it("changes no error code or path", () => {
    const golden = JSON.parse(readFileSync(FILE, "utf8")) as Golden;
    const errors = golden.entries.filter((e) => "error" in e.expect[0]!);
    expect(errors.length).toBeGreaterThan(100);
    for (const e of errors) {
      const code = () => compileQuery(e.spec, golden.schemas[e.schema]!, postgresCapabilities, {}, other);
      expect(code, e.id).toThrowError(expect.objectContaining((e.expect[0] as { error: object }).error));
    }
  });
  it("assertSingleSelect takes the dialect; Postgres is the default", () => {
    expect(() => assertSingleSelect('SELECT "a" AS "a" FROM "s"."t" LIMIT $1')).not.toThrow();
    expect(() => assertSingleSelect('SELECT "a" AS "a" FROM "s"."t" LIMIT $1', "postgres")).not.toThrow();
    expect(() => assertSingleSelect("SELECT `a` AS `a` FROM `s`.`t` LIMIT 1", "mysql")).toThrowError(expect.objectContaining({ code: "not_a_select" })); // the MySQL grammar comes with the MySQL adapter
  });
});
