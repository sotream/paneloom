import { resolveJoins, type Relation, type ResolvedJoin } from "@paneloom/catalog";
import { describe, expect, it } from "vitest";
import { indexAdvice, type PlanNode, type SchemaRelation } from "../src/index.js";

const rel = (name: string, from: string, to: string, cols: [string, string][], childIndexed: boolean): SchemaRelation => ({ name, from, to, columns: cols.map(([f, t]) => ({ from: f, to: t })), childIndexed });
const orders = rel("orders_customer_fk", "orders", "customers", [["customer_id", "id"]], false);
const joinsOf = (table: string, joins: object[], relations: readonly SchemaRelation[]): ResolvedJoin[] => {
  const r = resolveJoins({ table, joins } as never, relations.map(({ name, from, to }): Relation => ({ name, from, to })));
  if (!r.ok) throw new Error("no join");
  return r.joins;
};
const scan = (relation: string, rows: number, extra: Partial<PlanNode> = {}): PlanNode => ({ type: "Seq Scan", relation, rows, cost: 1, depth: 1, fullScan: true, ...extra });

describe("indexAdvice", () => {
  const j = joinsOf("orders", [{ table: "customers" }], [orders]);
  it("a large unindexed child", () => {
    expect(indexAdvice(j, [orders], [scan("orders", 4_000_000)], 100_000)).toEqual([{ table: "orders", columns: ["customer_id"], rows: 4_000_000 }]);
  });
  it("an indexed key, a small table, a zero threshold, no nodes, and a scan that is not full give nothing", () => {
    expect(indexAdvice(j, [{ ...orders, childIndexed: true }], [scan("orders", 4_000_000)], 100_000)).toEqual([]);
    expect(indexAdvice(j, [orders], [scan("orders", 5000)], 100_000)).toEqual([]);
    expect(indexAdvice(j, [orders], [scan("orders", 4_000_000)], 0)).toEqual([]);
    expect(indexAdvice(j, [orders], [], 100_000)).toEqual([]);
    expect(indexAdvice(j, [orders], undefined, 100_000)).toEqual([]);
    expect(indexAdvice(j, [orders], [{ ...scan("orders", 4_000_000), fullScan: undefined }] as never, 100_000)).toEqual([]);
    expect(indexAdvice(j, [orders], [scan("customers", 4_000_000)], 100_000)).toEqual([]);
  });
  it("the largest matching scan, rounded down; the threshold is inclusive", () => {
    expect(indexAdvice(j, [orders], [scan("orders", 150_000.9), scan("orders", 300_000.7)], 100_000)[0]!.rows).toBe(300_000);
    expect(indexAdvice(j, [orders], [scan("orders", 100_000)], 100_000)).toHaveLength(1);
  });
  it("a self-join gives one entry", () => {
    const self = rel("employees_manager_fk", "employees", "employees", [["manager_id", "id"]], false);
    const sj = joinsOf("employees", [{ table: "employees", as: "manager" }], [self]);
    expect(indexAdvice(sj, [self], [scan("employees", 1_000_000), scan("employees", 1_000_000)], 1000)).toEqual([{ table: "employees", columns: ["manager_id"], rows: 1_000_000 }]);
  });
  it("two keys on one table are two entries, one per column list, in join order, at most 4", () => {
    const b = rel("orders_billing_fk", "orders", "addresses", [["billing_id", "id"]], false);
    const s = rel("orders_shipping_fk", "orders", "addresses", [["shipping_id", "id"]], false);
    const rels = [b, s];
    const two = joinsOf("orders", [{ table: "addresses", as: "billing", via: "orders_billing_fk" }, { table: "addresses", as: "shipping", via: "orders_shipping_fk" }], rels);
    expect(indexAdvice(two, rels, [scan("orders", 500_000)], 1000).map((a) => a.columns)).toEqual([["billing_id"], ["shipping_id"]]);
    const many = Array.from({ length: 6 }, (_, i) => rel(`fk${i}`, "orders", `p${i}`, [[`k${i}`, "id"]], false));
    // six resolved joins (the resolver itself allows four): the advice still keeps four
    const six = many.map((r): ResolvedJoin => ({ name: r.to, table: r.to, parent: "orders", relation: { name: r.name, from: r.from, to: r.to }, depth: 1 }));
    expect(indexAdvice(six, many, [scan("orders", 500_000)], 1000)).toHaveLength(4);
  });
  it("never returns a name from the plan: only the schema's table and columns, and ignores type, index and cost", () => {
    const out = indexAdvice(j, [orders], [scan("orders", 500_000, { type: "CANARY-TYPE", index: "CANARY-INDEX", cost: 1e12 })], 1000);
    expect(JSON.stringify(out)).not.toMatch(/CANARY/);
    expect(Object.keys(out[0]!).sort()).toEqual(["columns", "rows", "table"]);
  });
});
