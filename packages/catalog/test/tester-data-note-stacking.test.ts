import { describe, expect, it } from "vitest";
import * as catalog from "../src/index.js";
import { humanField, queryDetails } from "../src/index.js";

/*
 * Black-box tests of openspec/changes/data-note-stacking (#1106), from its specs only (readable-names, query-details).
 * it.fails until data-note-stacking is merged: humanColumn is new.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const col = (k: string): string => (catalog as Any).humanColumn(k);
const readable = (w: Any): Any => (catalog as Any).readableQueryDetails(w);
const Q = (o: Record<string, unknown> = {}): Any => ({ source: "crm", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10, ...o });
const W = (query: Any, component = "BarChart", props: Any = { title: "T" }): Any => ({ id: "w1", component, props, query, layout: { col: 0, row: 0, w: 6, h: 3 }, confidence: 0.9 });

describe("humanColumn (readable-names: A currency suffix in a column name is the format)", () => {
  it("a currency suffix: mrr_usd, price_eur, cost_gbp, revenue_uah, net_revenue_USD", () => {
    expect(["mrr_usd", "price_eur", "cost_gbp", "revenue_uah", "net_revenue_USD"].map(col)).toEqual(["MRR, $", "Price, €", "Cost, £", "Revenue, UAH", "Net revenue, $"]);
  });
  it("camel case and other separators: mrrUsd, MRR-USD, amount.eur", () => {
    expect(["mrrUsd", "MRR-USD", "amount.eur"].map(col)).toEqual(["MRR, $", "MRR, $", "Amount, €"]);
  });
  it("the suffix is any case: mrr_Usd, mrr_usd, MRR_UAH", () => {
    expect(["mrr_Usd", "mrr_usd", "MRR_UAH"].map(col)).toEqual(["MRR, $", "MRR, $", "MRR, UAH"]);
  });
  it("camel case keeps the case of every letter (readable-names 'Camel case'): netRevenueEur", () => {
    expect(col("netRevenueEur")).toBe("Net Revenue, €");
  });
  it("it is a function exported from the catalog", () => {
    expect(typeof (catalog as Any).humanColumn).toBe("function");
  });
  it("not a suffix: usd, usd_rate, mrr_usd_2024, status (as humanField reads them)", () => {
    expect(["usd", "usd_rate", "mrr_usd_2024", "status"].map(col)).toEqual(["Usd", "Usd rate", "MRR usd 2024", "Status"]);
  });
  it("humanField reads the same keys without the format (amount_pln included)", () => {
    expect(["usd", "usd_rate", "amount_pln", "mrr_usd_2024", "status"].map(humanField)).toEqual(["Usd", "Usd rate", "Amount pln", "MRR usd 2024", "Status"]);
  });
  it("keys without a currency are humanField's: amount, lead_source, customer_id, kpi_name", () => {
    for (const k of ["amount", "lead_source", "customer_id", "kpi_name", "total_all", "top"]) expect(col(k), k).toBe(humanField(k));
  });
  it("humanField('mrr_usd') is still 'MRR usd'; humanField of the other currencies has no comma", () => {
    expect(humanField("mrr_usd")).toBe("MRR usd");
    expect(["price_eur", "cost_gbp", "revenue_uah"].map(humanField)).toEqual(["Price eur", "Cost gbp", "Revenue uah"]);
  });
});

describe("Query details names a column with humanColumn (query-details)", () => {
  it("a KPI titled 'MRR, $' reads 'Sum of MRR, $'", () => {
    const w = W(Q({ measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }], limit: 1 }), "KpiCard", { title: "MRR, $" });
    expect(readable(w).aggregation).toBe("Sum of MRR, $");
  });
  it("a LineChart on mrr_usd with no label reads 'Sum of MRR, $'", () => {
    const w = W(Q({ measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }] }), "LineChart");
    expect(readable(w).aggregation).toBe("Sum of MRR, $");
  });
  it("a BarChart on price_eur with no label reads 'Sum of Price, €'", () => {
    const w = W(Q({ measures: [{ agg: "sum", field: "price_eur", alias: "p" }] }));
    expect(readable(w).aggregation).toBe("Sum of Price, €");
  });
  // it.fails until column-names-follow-up implementation merges
  it.fails("a KPI titled 'Leads' over amount reads 'Sum of Amount' (column-names-follow-up)", () => {
    const w = W(Q({ measures: [{ agg: "sum", field: "amount", alias: "n" }], limit: 1 }), "KpiCard", { title: "Leads" });
    expect(readable(w).aggregation).toBe("Sum of Amount");
  });
  it("a BarChart on amount keeps 'Sum of Amount'; queryDetails and describeQuery keep the keys", () => {
    const q = Q({ measures: [{ agg: "sum", field: "amount", alias: "total" }] });
    expect(readable(W(q)).aggregation).toBe("Sum of Amount");
    expect(queryDetails(q).aggregation).toBe("sum of amount as total");
  });
  it("queryDetails of mrr_usd keeps the raw key", () => {
    const q = Q({ measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }] });
    expect(queryDetails(q).aggregation).toBe("sum of mrr_usd as mrr");
  });
  it("a stored label wins: a DataTable column { mrr_usd, 'Monthly revenue' } on its alias", () => {
    const w = W(Q({ measures: [{ agg: "sum", field: "mrr_usd", alias: "total" }] }), "DataTable", {
      title: "T", columns: [{ field: "total", label: "Monthly revenue", type: "number", priority: 1 }],
    });
    expect(readable(w).aggregation).toBe("Sum of Monthly revenue");
  });
});
