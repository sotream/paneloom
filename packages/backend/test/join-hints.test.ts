import type { QuerySpec } from "@paneloom/catalog";
import type { PlanNode, Schema } from "@paneloom/data";
import { describe, expect, it } from "vitest";
import { MAX_HINT_SQL, joinHints } from "../src/api/join-hints.js";
import { guardLimits, refusal } from "../src/api/cost-guard.js";
import { DataError } from "@paneloom/data";

const col = (name: string, type: "number" | "text" = "number", extra: object = {}) => ({ name, type, nativeType: type, nullable: false, ...extra });
const schema = (childIndexed = false, over: Partial<Schema> = {}): Schema => ({
  namespace: "shop", truncated: false,
  tables: [
    { name: "orders", kind: "table", columns: [col("id"), col("customer_id"), col("amount")] },
    { name: "customers", kind: "table", columns: [col("id"), col("region", "text"), col("tax_id", "text", { redacted: true })] },
  ],
  relations: [{ name: "orders_customer_fk", from: "orders", to: "customers", columns: [{ from: "customer_id", to: "id" }], childIndexed }],
  ...over,
});
const query = (over: object = {}) => ({ source: "s", table: "orders", joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }], filters: [], orderBy: [], limit: 10, ...over }) as unknown as QuerySpec;
const scan = (relation: string, rows: number): PlanNode => ({ type: "Seq Scan", relation, rows, cost: 1, depth: 1, fullScan: true });
const deps = (hintRows = 1000) => {
  const counted: string[] = [];
  return { d: { config: { queryJoins: { maxJoins: 4, indexHintRows: hintRows } }, metrics: { joinHint: (k: string) => counted.push(k) } } as never, counted };
};
const input = (over: object = {}) => ({ sourceType: "postgres", schema: schema(), query: query(), nodes: [scan("orders", 200_000)], withView: false, ...over });

describe("joinHints", () => {
  it("an index hint with the text, counted once; no view on a run", () => {
    const { d, counted } = deps();
    const h = joinHints(d, input())!;
    expect(h.indexes).toEqual([{ table: "orders", columns: ["customer_id"], rows: 200_000, sql: expect.stringContaining('CREATE INDEX CONCURRENTLY IF NOT EXISTS "orders_customer_id_idx" ON "shop"."orders" ("customer_id");') }]);
    expect(h.view).toBeUndefined();
    expect(counted).toEqual(["index"]);
  });
  it("a refusal adds the view, and each kind is counted once", () => {
    const { d, counted } = deps();
    const h = joinHints(d, input({ withView: true }))!;
    expect(h.view!.sql).toContain('CREATE VIEW "shop"."orders_with_customers" AS SELECT "orders"."amount", "customers"."region" AS "customers_region" FROM');
    expect(counted).toEqual(["index", "view"]);
  });
  it("nothing to say, or off, gives no key and counts nothing", () => {
    for (const [i, hintRows] of [[input({ schema: schema(true) }), 1000], [input({ nodes: [scan("orders", 500)] }), 1000], [input({ nodes: undefined }), 1000], [input(), 0], [input({ query: query({ joins: [] }) }), 1000]] as const) {
      const { d, counted } = deps(hintRows);
      expect(joinHints(d, i), JSON.stringify(i).slice(0, 40)).toBeUndefined();
      expect(counted).toEqual([]);
    }
  });
  it("an indexed key still gives the view on a refusal, and a view text over the limit is left out", () => {
    const { d } = deps();
    expect(joinHints(d, input({ schema: schema(true), withView: true }))).toEqual({ view: { sql: expect.stringContaining("CREATE VIEW") } });
    const wide = schema(false, { tables: [{ name: "orders", kind: "table", columns: [col("id"), col("customer_id"), ...Array.from({ length: 60 }, (_, i) => col(`measure_${String(i).padStart(2, "0")}_${"x".repeat(40)}`))] }, schema().tables[1]!] });
    const q = query({ measures: wide.tables[0]!.columns.slice(2).map((c, i) => ({ agg: "sum", field: c.name, alias: `m${i}` })) });
    const h = joinHints(d, input({ schema: wide, query: q, withView: true }))!;
    expect(h.view).toBeUndefined();
    expect(h.indexes).toHaveLength(1);
    expect(MAX_HINT_SQL).toBe(4000);
  });
  // Security: no plan detail, no hidden column, no unrelated table in the result
  it("nothing of the plan is in the result, and a hidden column is not in it", () => {
    const { d } = deps();
    const nodes = [{ ...scan("orders", 200_000), type: "CANARY-NODE", index: "CANARY-INDEX" }, scan("CANARY-TABLE", 9_999_999), { type: "Hash Join", rows: 1, cost: 1, depth: 0 }];
    const h = joinHints(d, input({ nodes, withView: true }));
    const text = JSON.stringify(h);
    expect(text).not.toMatch(/CANARY|Hash Join|Seq Scan|tax_id/);
    expect(Object.keys(h!.indexes![0]!).sort()).toEqual(["columns", "rows", "sql", "table"]);
  });
  it("a hostile table name gives no hint", () => {
    const { d } = deps();
    const s = schema();
    s.tables[0]!.name = 'o"; DROP TABLE x; --';
    s.relations![0]!.from = 'o"; DROP TABLE x; --';
    expect(joinHints(d, input({ schema: s, query: query({ table: 'o"; DROP TABLE x; --' }), nodes: [scan('o"; DROP TABLE x; --', 200_000)], withView: true }))).toBeUndefined();
  });
});

describe("the guard with nodes", () => {
  const dd = (maxCost = 100) => ({ config: { queryGuard: { maxCost, maxEstimatedRows: 0, explainTimeoutMs: 1000 } }, metrics: { queryGuard: () => undefined }, log: { warn: () => undefined } }) as never;
  it("asks for nodes only when a receiver is given, and hands them over on a passed estimate", () => {
    expect(guardLimits(dd(), "s").guard).toEqual({ maxCost: 100, maxRows: 0, explainTimeoutMs: 1000 });
    const got: PlanNode[][] = [];
    const l = guardLimits(dd(), "s", (n) => got.push(n));
    expect(l.guard).toEqual({ maxCost: 100, maxRows: 0, explainTimeoutMs: 1000, nodes: true });
    l.onGuard!({ result: "passed", nodes: [scan("orders", 1)] });
    l.onGuard!({ result: "passed" });
    l.onGuard!({ result: "unavailable", reason: "x" });
    expect(got).toEqual([[scan("orders", 1)]]);
    expect(guardLimits(dd(0), "s", () => undefined)).toEqual({}); // both limits off: no EXPLAIN, so no nodes and no hint
  });
  it("a refusal keeps its fixed body and adds hints only when given; the nodes of the error are not in it", () => {
    const err = new DataError("too_expensive", "x", { details: { reason: "cost", estimated: 5, limit: 1, estimatedCost: 5, estimatedRows: 1, nodes: [scan("CANARY-TABLE", 1)] } });
    const plain = refusal(dd(), err);
    expect(plain.error.extra).toEqual({ reason: "cost", estimated: 5, limit: 1 });
    const hinted = refusal(dd(), err, { indexes: [{ table: "orders", columns: ["c"], rows: 1, sql: "S" }] });
    expect(hinted.error.extra).toEqual({ reason: "cost", estimated: 5, limit: 1, hints: { indexes: [{ table: "orders", columns: ["c"], rows: 1, sql: "S" }] } });
    expect(JSON.stringify(hinted) + hinted.text).not.toContain("CANARY");
  });
});

describe("a MySQL or MariaDB source", () => {
  it("InnoDB indexes every foreign key, so a full scan of the child gives no index hint, and a refusal still gets the view with backticks", () => {
    const { d, counted } = deps();
    const my = input({ sourceType: "mysql", schema: schema(true), withView: false });
    expect(joinHints(d, my)).toBeUndefined();
    const refused = joinHints(d, { ...my, withView: true })!;
    expect(refused.indexes).toBeUndefined();
    expect(refused.view!.sql).toContain("CREATE VIEW `shop`.`orders_with_customers` AS SELECT `orders`.`amount`, `customers`.`region` AS `customers_region` FROM `shop`.`orders` LEFT JOIN");
    expect(counted).toEqual(["view"]);
  });
  it("an index text for MySQL is backtick-quoted when the schema does say a key has no index", () => {
    const { d } = deps();
    const h = joinHints(d, input({ sourceType: "mysql", schema: schema(false) }))!;
    expect(h.indexes![0]!.sql).toBe("-- Suggested by Paneloom. Review it before you run it. Paneloom never runs it.\nCREATE INDEX `orders_customer_id_idx` ON `shop`.`orders` (`customer_id`);");
  });
});
