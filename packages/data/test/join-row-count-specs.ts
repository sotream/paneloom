import { conformanceFixture } from "../src/conformance/index.js";
import type { Schema } from "../src/index.js";

const JOINS = [
  { table: "customers" },
  { table: "addresses", as: "billing", via: "orders_billing_fk" },
  { table: "addresses", as: "shipping", via: "orders_shipping_fk" },
];
/** The fixture's own relations on an introspected schema (introspection of relations has its own task). */
export const withFixtureRelations = (schema: Schema): Schema => ({ ...schema, relations: conformanceFixture.relations.map((r) => ({ ...r, columns: r.columns.map((c) => ({ ...c })) })) });

/** A seeded generator, so a failing spec is the same on every run. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

/** Every subset of the three joins of `orders` in a seeded order, with each measure over base columns only. */
export function joinedSpecs(): { name: string; spec: Record<string, unknown> }[] {
  const next = rng(20260);
  const out: { name: string; spec: Record<string, unknown> }[] = [];
  const measures: Record<string, unknown>[][] = [
    [{ agg: "count", alias: "n" }],
    [{ agg: "sum", field: "amount", alias: "total" }],
    [{ agg: "count", alias: "n" }, { agg: "sum", field: "amount", alias: "total" }, { agg: "count_distinct", field: "id", alias: "ids" }],
  ];
  for (let mask = 1; mask < 8; mask++) {
    for (const m of measures) {
      const joins = JOINS.filter((_, i) => (mask >> i) & 1).sort(() => next() - 0.5);
      out.push({ name: `${joins.map((j) => j.as ?? j.table).join("+")}/${m.map((x) => x["agg"]).join(",")}`, spec: { source: "x", table: "orders", joins, measures: m, dimensions: [], filters: [], orderBy: [], limit: 1 } });
    }
  }
  return out;
}
