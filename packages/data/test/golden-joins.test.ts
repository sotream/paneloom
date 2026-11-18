// The compile output of joined queries is frozen too: `golden/compile-joins.json` holds joined specs with the `sql`, `params` and `columns` (or the
// error code and path) for Postgres and MySQL, in the four option variants. The golden file of specs without joins is `golden.test.ts`'s and is not touched.
// To record again on purpose: `GOLDEN_WRITE=1 pnpm --filter @paneloom/data exec vitest run test/golden-joins.test.ts`.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DataError, assertSingleSelect, createMysqlAdapter, createPostgresAdapter, type CompileOptions, type DataSourceAdapter, type Schema } from "../src/index.js";
import { JOIN_SCHEMA, jq } from "./join-fixtures.js";

const FILE = fileURLToPath(new URL("./golden/compile-joins.json", import.meta.url));
type Outcome = { sql: string; params: unknown; columns: unknown } | { error: { code: string; path: string | undefined } };
type Entry = { id: string; schema: string; spec: unknown; expect: Record<"postgres" | "mysql", Outcome[]> };
type Golden = { schemas: Record<string, Schema>; entries: Entry[] };
const adapters = { postgres: createPostgresAdapter(), mysql: createMysqlAdapter() } as unknown as Record<"postgres" | "mysql", DataSourceAdapter<never>>;
const VARIANTS: CompileOptions[] = [{}, { distinct: true }, { extraRow: true }, { distinct: true, extraRow: true }];

const run = (d: "postgres" | "mysql", spec: unknown, schema: Schema, o: CompileOptions): Outcome => {
  try {
    const c = adapters[d].compile(spec, schema, o);
    assertSingleSelect(c.sql, d);
    return { sql: c.sql, params: c.params, columns: c.columns };
  } catch (e) {
    if (!(e instanceof DataError)) throw e;
    return { error: { code: e.code, path: e.path } };
  }
};

const hide = (schema: Schema, table: string, column: string): Schema => ({
  ...schema,
  tables: schema.tables.map((t) => (t.name !== table ? t : { ...t, columns: t.columns.map((c) => (c.name === column ? { ...c, redacted: true as const } : c)) })),
});
const hostile: Schema = {
  namespace: 'n"s`', truncated: false,
  tables: [
    { name: 'a"; JOIN', kind: "table", columns: [{ name: "k`", type: "number", nativeType: "int", nullable: false }, { name: 'v"', type: "number", nativeType: "int", nullable: false }] },
    { name: "b`; --", kind: "table", columns: [{ name: "id", type: "number", nativeType: "int", nullable: false }, { name: "x y", type: "text", nativeType: "text", nullable: false }] },
  ],
  relations: [{ name: "r\"`; DROP", from: 'a"; JOIN', to: "b`; --", columns: [{ from: "k`", to: "id" }], childIndexed: false }],
};
const schemas: Record<string, Schema> = {
  shop: JOIN_SCHEMA,
  "hidden-child-key": hide(JOIN_SCHEMA, "orders", "customer_id"),
  "hidden-parent-key": hide(JOIN_SCHEMA, "customers", "id"),
  "hidden-composite": hide(JOIN_SCHEMA, "docs", "rev"),
  "hidden-region": hide(JOIN_SCHEMA, "regions", "name"),
  hostile,
};

type Use = [string, object]; // [id, the parts of the spec that use the joined column]
function specs(): [string, string, unknown][] {
  const out: [string, string, unknown][] = [];
  const shapes: Record<string, { base: string; joins: object[]; refs: [string, string, "number" | "text" | "date" | "timestamp"][] }> = {
    customers: { base: "orders", joins: [{ table: "customers" }], refs: [["orders", "amount", "number"], ["customers", "region", "text"], ["customers", "born", "date"], ["customers", "id", "number"]] },
    chain: { base: "orders", joins: [{ table: "customers" }, { table: "regions" }], refs: [["regions", "name", "text"], ["regions", "kind", "text"], ["customers", "name", "text"]] },
    "chain-reversed": { base: "orders", joins: [{ table: "regions" }, { table: "customers" }], refs: [["regions", "name", "text"], ["orders", "amount", "number"]] },
    twice: {
      base: "orders",
      joins: [{ table: "addresses", as: "billing", via: "orders_billing_fk" }, { table: "addresses", as: "shipping", via: "orders_shipping_fk" }],
      refs: [["billing", "city", "text"], ["shipping", "city", "text"], ["orders", "amount", "number"]],
    },
    composite: { base: "comments", joins: [{ table: "docs" }], refs: [["docs", "title", "text"], ["comments", "body", "text"], ["docs", "doc", "number"]] },
    self: { base: "customers", joins: [{ table: "customers", as: "referrer" }], refs: [["referrer", "name", "text"], ["customers", "name", "text"], ["referrer", "born", "date"]] },
    four: {
      base: "orders",
      joins: [{ table: "customers" }, { table: "regions" }, { table: "addresses", as: "b", via: "orders_billing_fk" }, { table: "addresses", as: "s", via: "orders_shipping_fk" }],
      refs: [["regions", "name", "text"], ["b", "city", "text"], ["s", "city", "text"]],
    },
  };
  const values = { number: 5, text: "a'b", date: "2026-02-01", timestamp: "2026-02-01T10:00:00Z" } as const;
  for (const [shape, { base, joins, refs }] of Object.entries(shapes)) {
    const mk = (over: object) => jq({ table: base, joins, ...over });
    for (const [table, field, type] of refs) {
      const ref = { field, ...(table === base ? {} : { table }) };
      const id = `${shape}/${table}.${field}`;
      const uses: Use[] = [
        ["dimension", { dimensions: [{ ...ref, alias: "d" }], measures: [{ agg: "count", alias: "n" }], orderBy: [{ by: "n", dir: "desc" }] }],
        ["only-dimension", { dimensions: [{ ...ref, alias: "d" }], orderBy: [{ by: "d", dir: "asc" }] }],
        ["count-distinct", { measures: [{ agg: "count_distinct", ...ref, alias: "m" }] }],
        ["eq", { measures: [{ agg: "count", alias: "n" }], filters: [{ ...ref, op: "eq", value: values[type] }] }],
        ["in", { measures: [{ agg: "count", alias: "n" }], filters: [{ ...ref, op: "in", value: [values[type], values[type]] }] }],
        ["is-null", { measures: [{ agg: "count", alias: "n" }], filters: [{ ...ref, op: "is_null" }] }],
      ];
      if (type === "number") uses.push(["sum", { measures: [{ agg: "sum", ...ref, alias: "m" }, { agg: "max", ...ref, alias: "x" }] }]);
      if (type === "date") uses.push(["bucket", { dimensions: [{ ...ref, alias: "d", bucket: "month" }], measures: [{ agg: "count", alias: "n" }] }]);
      if (type === "text") uses.push(["contains", { measures: [{ agg: "count", alias: "n" }], filters: [{ ...ref, op: "contains", value: "%x_" }] }]);
      for (const [use, over] of uses) out.push([`${id}/${use}`, "shop", mk(over)]);
    }
    out.push([`${shape}/mixed`, "shop", mk({ measures: [{ agg: "count", alias: "n" }], filters: refs.map(([table, field, type]) => ({ field, ...(table === base ? {} : { table }), op: "neq", value: values[type] })) })]);
  }
  const n = { measures: [{ agg: "count", alias: "n" }] };
  const err: [string, string, object][] = [
    ["no-relation", "shop", { table: "orders", joins: [{ table: "docs" }], ...n }],
    ["ambiguous", "shop", { table: "orders", joins: [{ table: "addresses" }], ...n }],
    ["ambiguous-via-unknown", "shop", { table: "orders", joins: [{ table: "addresses", via: "nope" }], ...n }],
    ["fan-out", "shop", { table: "customers", joins: [{ table: "orders" }], ...n }],
    ["alias-twice", "shop", { table: "orders", joins: [{ table: "customers" }, { table: "customers" }], ...n }],
    ["alias-base", "shop", { table: "orders", joins: [{ table: "customers", as: "orders" }], ...n }],
    ["unknown-join-table", "shop", { table: "orders", joins: [{ table: "nope" }], ...n }],
    ["ref-not-joined", "shop", { table: "orders", dimensions: [{ field: "name", table: "customers", alias: "d" }] }],
    ["ref-wrong-column", "shop", { table: "orders", joins: [{ table: "customers" }], dimensions: [{ field: "amount", table: "customers", alias: "d" }] }],
    ["hidden-column", "shop", { table: "orders", joins: [{ table: "customers" }], dimensions: [{ field: "card_id", table: "customers", alias: "d" }] }],
    ["hidden-column-in-filter", "shop", { table: "orders", joins: [{ table: "customers" }], ...n, filters: [{ field: "card_id", table: "customers", op: "is_null" }] }],
    ["as-bad", "shop", { table: "orders", joins: [{ table: "customers", as: "C d" }], ...n }],
    ["on-key", "shop", { table: "orders", joins: [{ table: "customers", on: "1=1" }], ...n }],
    ["five", "shop", { table: "orders", joins: Array.from({ length: 5 }, (_, i) => ({ table: "customers", as: `c${i}` })), ...n }],
    ["hidden-child-key", "hidden-child-key", { table: "orders", joins: [{ table: "customers" }], ...n }],
    ["hidden-parent-key", "hidden-parent-key", { table: "orders", joins: [{ table: "customers" }], ...n }],
    ["hidden-composite", "hidden-composite", { table: "comments", joins: [{ table: "docs" }], ...n }],
    ["hidden-joined-column", "hidden-region", { table: "orders", joins: [{ table: "customers" }, { table: "regions" }], dimensions: [{ field: "name", table: "regions", alias: "d" }] }],
    ["hidden-other-column-ok", "hidden-region", { table: "orders", joins: [{ table: "customers" }, { table: "regions" }], dimensions: [{ field: "kind", table: "regions", alias: "d" }] }],
    ["hostile", "hostile", { table: 'a"; JOIN', joins: [{ table: "b`; --", via: "r\"`; DROP" }], dimensions: [{ field: "x y", table: "b`; --", alias: "d" }], measures: [{ agg: "sum", field: 'v"', alias: "s" }] }],
    ["hostile-via", "hostile", { table: 'a"; JOIN', joins: [{ table: "b`; --", via: "x" }], ...n }],
  ];
  for (const [id, schema, spec] of err) out.push([`error/${id}`, schema, jq(spec)]);
  // an order by an alias that is also a column name of a table in the query: MySQL writes the qualified select expression (error 1052 otherwise)
  const j = [{ table: "customers" }];
  const ordering: [string, object][] = [
    ["dimension-id", { dimensions: [{ field: "id", alias: "id" }, { field: "region", table: "customers", alias: "region" }], orderBy: [{ by: "id", dir: "asc" }] }],
    ["dimension-id-desc", { dimensions: [{ field: "id", alias: "id" }, { field: "region", table: "customers", alias: "region" }], orderBy: [{ by: "id", dir: "desc" }] }],
    ["joined-dimension-id", { dimensions: [{ field: "id", table: "customers", alias: "id" }], measures: [{ agg: "count", alias: "n" }], orderBy: [{ by: "id", dir: "asc" }] }],
    ["bucket-born", { dimensions: [{ field: "born", table: "customers", alias: "born", bucket: "month" }], measures: [{ agg: "count", alias: "n" }], orderBy: [{ by: "born", dir: "asc" }] }],
    ["measure-id", { measures: [{ agg: "max", field: "id", alias: "id" }], dimensions: [{ field: "region", table: "customers", alias: "r" }], orderBy: [{ by: "id", dir: "asc" }] }],
  ];
  for (const [id, over] of ordering) out.push([`ordering/${id}`, "shop", jq({ table: "orders", joins: j, ...over })]);
  return out;
}

function generate(): Golden {
  const entries: Entry[] = specs().map(([id, schema, spec]) => ({
    id, schema, spec,
    expect: { postgres: VARIANTS.map((o) => run("postgres", spec, schemas[schema]!, o)), mysql: VARIANTS.map((o) => run("mysql", spec, schemas[schema]!, o)) },
  }));
  return { schemas, entries };
}

describe("the joined compile output is frozen", () => {
  if (process.env["GOLDEN_WRITE"] === "1") it("writes the golden file", () => writeFileSync(FILE, JSON.stringify(generate()) + "\n"));
  else if (!existsSync(FILE)) it("has a golden file", () => expect(existsSync(FILE)).toBe(true));
  else {
    const golden = JSON.parse(readFileSync(FILE, "utf8")) as Golden;
    it("has entries of every kind", () => {
      expect(golden.entries.length).toBeGreaterThan(150);
      expect(golden.entries.some((e) => "sql" in e.expect.postgres[0]! && e.expect.postgres[0].sql.includes("LEFT JOIN"))).toBe(true);
      expect(golden.entries.some((e) => "error" in e.expect.mysql[0]!)).toBe(true);
      expect(new Set(golden.entries.flatMap((e) => ["error" in e.expect.postgres[0]! ? e.expect.postgres[0].error.code : "ok"])).size).toBeGreaterThan(8);
    });
    it("compiles every recorded joined query to the same sql, params, columns or error, and the SQL check accepts each text", () => {
      const bad = golden.entries.filter((e) =>
        (["postgres", "mysql"] as const).some((d) => JSON.stringify(VARIANTS.map((o) => run(d, e.spec, golden.schemas[e.schema]!, o))) !== JSON.stringify(e.expect[d])));
      expect(bad.map((e) => e.id)).toEqual([]);
    });
    it("the recorded schemas are the ones in the code", () => {
      expect(JSON.parse(JSON.stringify(schemas))).toEqual(golden.schemas);
    });
  }
});
