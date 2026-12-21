import { describe, expect, it } from "vitest";
import { describeQuery, humanColumn, humanField, queryDetails } from "../src/index.js";
import * as catalog from "../src/index.js";

/*
 * Black-box tests of openspec/changes/column-names-follow-up (#1106), from its specs only (readable-names, query-details).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const readable = (w: Any): Any => (catalog as Any).readableQueryDetails(w);
const Q = (o: Record<string, unknown> = {}): Any => ({ source: "crm", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10, ...o });
const W = (query: Any, component = "BarChart", props: Any = { title: "T" }): Any => ({ id: "w1", component, props, query, layout: { col: 0, row: 0, w: 6, h: 3 }, confidence: 0.9 });
const kpi = (title: string, field: string): Any => W(Q({ measures: [{ agg: "sum", field, alias: "n" }], limit: 1 }), "KpiCard", { title });

describe("humanColumn: nine currency codes (readable-names)", () => {
  // it.fails until column-names-follow-up implementation merges
  it.fails("the five new codes are written as capitals", () => {
    expect(["amount_pln", "fee_chf", "tax_cad", "sales_aud", "price_jpy", "mrr_PLN"].map(humanColumn)).toEqual(["Amount, PLN", "Fee, CHF", "Tax, CAD", "Sales, AUD", "Price, JPY", "MRR, PLN"]);
  });
  // it.fails until column-names-follow-up implementation merges
  it.fails("camel case: priceJpy", () => {
    expect(humanColumn("priceJpy")).toBe("Price, JPY");
  });
  it("the older codes are unchanged", () => {
    expect(["mrr_usd", "price_eur", "cost_gbp", "revenue_uah", "net_revenue_USD", "mrrUsd", "MRR-USD", "amount.eur"].map(humanColumn)).toEqual(["MRR, $", "Price, €", "Cost, £", "Revenue, UAH", "Net revenue, $", "MRR, $", "MRR, $", "Amount, €"]);
  });
  it("not a suffix: usd, pln, usd_rate, jpy_rate, amount_try, total_all, mrr_usd_2024, status", () => {
    expect(["usd", "pln", "usd_rate", "jpy_rate", "amount_try", "total_all", "mrr_usd_2024", "status"].map(humanColumn)).toEqual(["Usd", "Pln", "Usd rate", "Jpy rate", "Amount try", "Total all", "MRR usd 2024", "Status"]);
  });
  it("humanField does not change", () => {
    expect([humanField("mrr_usd"), humanField("amount_pln")]).toEqual(["MRR usd", "Amount pln"]);
  });
});

describe("Query details of a KPI names the column (query-details)", () => {
  // it.fails until column-names-follow-up implementation merges
  it.fails("a KPI titled 'Leads' over amount reads 'Sum of Amount'", () => {
    expect(readable(kpi("Leads", "amount")).aggregation).toBe("Sum of Amount");
  });
  // it.fails until column-names-follow-up implementation merges
  it.fails("a KPI titled 'Monthly revenue' over mrr_pln reads 'Sum of MRR, PLN'", () => {
    expect(readable(kpi("Monthly revenue", "mrr_pln")).aggregation).toBe("Sum of MRR, PLN");
  });
  // it.fails until column-names-follow-up implementation merges
  it.fails("a KPI titled 'Monthly revenue' over mrr_usd reads 'Sum of MRR, $'", () => {
    expect(readable(kpi("Monthly revenue", "mrr_usd")).aggregation).toBe("Sum of MRR, $");
  });
  it("a DataTable column labelled 'Amount, $' reads 'Sum of Amount, $'", () => {
    const w = W(Q({ measures: [{ agg: "sum", field: "amount", alias: "total" }] }), "DataTable", { title: "T", columns: [{ field: "total", label: "Amount, $", type: "number", priority: 1 }] });
    expect(readable(w).aggregation).toBe("Sum of Amount, $");
  });
  it("a BarChart over amount: 'Sum of Amount'; queryDetails keeps the keys", () => {
    const q = Q({ measures: [{ agg: "sum", field: "amount", alias: "total" }] });
    expect(readable(W(q)).aggregation).toBe("Sum of Amount");
    expect(queryDetails(q).aggregation).toBe("sum of amount as total");
  });
  it("a LineChart over mrr_usd: 'Sum of MRR, $'", () => {
    expect(readable(W(Q({ measures: [{ agg: "sum", field: "mrr_usd", alias: "m" }] }), "LineChart")).aggregation).toBe("Sum of MRR, $");
  });
  it("queryDetails and describeQuery of a titled KPI keep the raw keys", () => {
    const w = kpi("Leads", "mrr_pln");
    expect(queryDetails(w.query).aggregation).toBe("sum of mrr_pln as n");
    const d = describeQuery(w.query).join(" ");
    expect(d).toContain("mrr_pln");
    expect(d).not.toContain("PLN");
  });
});
