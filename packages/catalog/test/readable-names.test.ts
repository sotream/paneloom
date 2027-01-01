import { describe, expect, it } from "vitest";
import { aliasName, describeQuery, emptyTitle, humanColumn, humanField, inSentence, queryDetails, readableQueryDetails, type QuerySpec, type Widget } from "../src/index.js";

const q = (over: Record<string, unknown>): QuerySpec =>
  ({ source: "crm", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10, ...over }) as QuerySpec;
const w = (query: QuerySpec, props: Record<string, unknown> = {}, component = "BarChart") => ({ component, props, query }) as unknown as Widget;

describe("humanField, the one rule", () => {
  it.each([
    ["ordered_at", "Ordered at"], ["shop-orders", "Shop orders"], ["ariel_product_metrics", "Ariel product metrics"], ["lead_source", "Lead source"],
    ["row_count", "Row count"], ["orders.v2", "Orders v2"], ["data", "Data"],
    ["OrderDate", "Order Date"], ["SalesOrderID", "Sales Order ID"], ["HTTPStatus", "HTTP Status"],
    ["customer_id", "Customer ID"], ["video_url", "Video URL"], ["id", "ID"], ["user_ids", "User ids"], ["API_Key", "API Key"],
    ["q3_2024", "Q3 2024"], ["address2", "Address2"],
    ["mrr_usd", "MRR usd"], ["arr", "ARR"], ["kpi_name", "KPI name"], ["roi_pct", "ROI pct"],
    ["Order date", "Order date"], ["order date", "order date"], ["Q3-Sales Report", "Q3 Sales Report"], ["__", "__"], ["продажі_2024", "Продажі 2024"], ["", ""],
  ])("%s is %s", (key, name) => expect(humanField(key)).toBe(name));
  it("inSentence", () => {
    expect(["lead_source", "stage", "customer_id", "SalesOrderID"].map((k) => inSentence(humanField(k)))).toEqual(["lead source", "stage", "Customer ID", "Sales Order ID"]);
  });
  it("aliasName: a stored label wins, else the rule", () => {
    const t = w(q({}), { columns: [{ field: "ordered_at", label: "Order date", type: "date" }] }, "DataTable");
    expect(aliasName(t, "ordered_at")).toBe("Order date");
    expect(aliasName(t, "lead_count")).toBe("Lead count");
  });
});

describe("readableQueryDetails", () => {
  it("count by month, no alias or key", () => {
    const query = q({ measures: [{ agg: "count", alias: "row_count" }], dimensions: [{ field: "date", bucket: "month", alias: "month" }] });
    expect(readableQueryDetails(w(query))).toMatchObject({ aggregation: "Count of rows", grouping: "Month of Date" });
  });
  it("measures", () => {
    const query = q({
      measures: [
        { agg: "sum", field: "amount", alias: "a" }, { agg: "avg", field: "amount", alias: "b" }, { agg: "min", field: "amount", alias: "c" },
        { agg: "max", field: "amount", alias: "d" }, { agg: "count", field: "order_id", alias: "e" }, { agg: "count_distinct", field: "customer_id", alias: "f" },
      ],
    });
    expect(readableQueryDetails(w(query)).aggregation).toBe("Sum of Amount; Average of Amount; Smallest of Amount; Largest of Amount; Count of Order ID; Distinct count of Customer ID");
  });
  it("a sum with a filter and a sort", () => {
    const query = q({
      measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field: "lead_source", alias: "lead_source" }],
      filters: [{ field: "lead_source", op: "neq", value: "Partner" }], orderBy: [{ by: "total", dir: "desc" }],
    });
    expect(readableQueryDetails(w(query))).toMatchObject({ aggregation: "Sum of Amount", grouping: "Lead source", filters: ["Lead source is not Partner"], sort: "Total, highest first" });
  });
  it("a stored label names the measure: a table column label; a KPI title is not a label", () => {
    const kpi = w(q({ measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }] }), { title: "Monthly revenue" }, "KpiCard");
    expect(readableQueryDetails(kpi).aggregation).toBe("Sum of MRR, $");
    expect(readableQueryDetails(w(q({ measures: [{ agg: "sum", field: "amount", alias: "total" }] }), { title: "Leads" }, "KpiCard")).aggregation).toBe("Sum of Amount");
    const table = q({ measures: [{ agg: "sum", field: "amount", alias: "total" }, { agg: "count", alias: "row_count" }, { agg: "avg", field: "mrr_usd", alias: "avg_mrr" }] });
    const t = w(table, { columns: [{ field: "total", label: "Amount, $", type: "currency" }, { field: "avg_mrr", label: "Avg MRR, $", type: "currency" }] }, "DataTable");
    expect(readableQueryDetails(t).aggregation).toBe("Sum of Amount, $; Count of rows; Average of Avg MRR, $");
  });
  it("no stored label: the human name of the field; a line chart on mrr_usd reads MRR, $", () => {
    expect(readableQueryDetails(w(q({ measures: [{ agg: "sum", field: "amount", alias: "total" }] }))).aggregation).toBe("Sum of Amount");
    expect(readableQueryDetails(w(q({ measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }] }), {}, "LineChart")).aggregation).toBe("Sum of MRR, $");
  });
  it("queryDetails and describeQuery keep the keys", () => {
    const query = q({ measures: [{ agg: "sum", field: "amount", alias: "total" }] });
    expect(queryDetails(query).aggregation).toBe("sum of amount as total");
    expect(describeQuery(query).join("\n")).toContain("sum of amount as total");
  });
  it("a stored label wins in the sort", () => {
    const query = q({ orderBy: [{ by: "ordered_at", dir: "desc" }] });
    const t = w(query, { columns: [{ field: "ordered_at", label: "Order date", type: "date" }] }, "DataTable");
    expect(readableQueryDetails(t).sort).toBe("Order date, descending");
  });
  it("conditions and joins", () => {
    const query = q({
      joins: [{ table: "customers" }, { table: "addresses", as: "billing" }],
      dimensions: [{ field: "city", table: "billing", alias: "city" }],
      filters: [{ field: "stage", op: "in", value: ["won", "lost"] }, { field: "region", table: "customers", op: "is_null" }],
    });
    expect(readableQueryDetails(w(query))).toMatchObject({
      joins: "Customers, Addresses (as Billing)", grouping: "City (Billing)", filters: ["Stage is one of won, lost", "Region (Customers) is empty or has no match"],
    });
  });
  it("a period", () => {
    const query = q({
      dimensions: [{ field: "created_at", bucket: "month", alias: "month" }], filters: [{ field: "created_at", op: "between", value: ["2026-01-01", "2026-11-30"] }],
    });
    expect(readableQueryDetails(w(query))).toMatchObject({ period: "1 Jan – 30 Nov 2026", dateColumn: "Created at", grouping: "Month of Created at", filters: [] });
  });
  it("dates in a Filters line, no period", () => {
    // a condition on a joined table's day is not a period
    const joinedDay = { field: "created_at", table: "customers", op: "gte", value: "2026-02-01" };
    const day = q({ joins: [{ table: "customers" }], filters: [joinedDay] });
    expect(readableQueryDetails(w(day))).toMatchObject({ period: null, dateColumn: null, filters: ["Created at (Customers) is at least 1 Feb 2026"] });
    const ts = q({ joins: [{ table: "customers" }], filters: [{ ...joinedDay, value: "2026-02-01T14:30:00Z" }] });
    expect(readableQueryDetails(w(ts)).filters).toEqual(["Created at (Customers) is at least 1 Feb 2026, 14:30"]);
    const between = q({ filters: [{ field: "closed_at", op: "between", value: ["2026-01-01", "2026-11-30"] }], joins: [{ table: "customers" }] });
    expect(readableQueryDetails(w({ ...between, filters: [{ field: "closed_at", table: "customers", op: "between", value: ["2026-01-01", "2026-11-30"] }] })).filters).toEqual(["Closed at (Customers) between 1 Jan 2026 and 30 Nov 2026"]);
    // the keyed text stays ISO
    expect(queryDetails(day).filters).toEqual(["customers.created_at is at least 2026-02-01"]);
  });
  it("the keyed details are unchanged and the input is not touched", () => {
    const query = q({ measures: [{ agg: "count", alias: "row_count" }], dimensions: [{ field: "created_at", bucket: "month", alias: "month" }] });
    const before = JSON.stringify(query);
    readableQueryDetails(w(query));
    expect(JSON.stringify(query)).toBe(before);
    expect(queryDetails(query)).toMatchObject({ aggregation: "count of rows as row_count", grouping: "by month of created_at as month" });
    expect(describeQuery(query)).toContain("by month of created_at as month");
  });
});

describe("emptyTitle in readable words", () => {
  it("underscores, ids and joined fields", () => {
    expect(emptyTitle(q({ table: "leads", filters: [{ field: "lead_source", op: "eq", value: "Web" }] }))).toBe("No leads where lead source is Web");
    expect(emptyTitle(q({ table: "leads", filters: [{ field: "customer_id", op: "eq", value: 42 }] }))).toBe("No leads where Customer ID is 42");
    expect(emptyTitle(q({ joins: [{ table: "customers" }], filters: [{ field: "region", table: "customers", op: "eq", value: "EU" }] }))).toBe("No orders where region (customers) is EU");
  });
});

describe("humanColumn, a currency suffix is the format", () => {
  it.each([
    ["mrr_usd", "MRR, $"], ["price_eur", "Price, €"], ["cost_gbp", "Cost, £"], ["revenue_uah", "Revenue, UAH"], ["net_revenue_USD", "Net revenue, $"],
    ["mrrUsd", "MRR, $"], ["MRR-USD", "MRR, $"], ["amount.eur", "Amount, €"], ["amount_pln", "Amount, PLN"], ["fee_chf", "Fee, CHF"], ["tax_cad", "Tax, CAD"], ["sales_aud", "Sales, AUD"], ["price_jpy", "Price, JPY"], ["priceJpy", "Price, JPY"], ["mrr_PLN", "MRR, PLN"],
  ])("%s is %s", (key, name) => expect(humanColumn(key)).toBe(name));
  it.each([
    ["usd", "Usd"], ["pln", "Pln"], ["usd_rate", "Usd rate"], ["jpy_rate", "Jpy rate"], ["amount_try", "Amount try"], ["mrr_usd_2024", "MRR usd 2024"], ["status", "Status"], ["total_all", "Total all"],
  ])("%s is not a suffix: %s", (key, name) => expect(humanColumn(key)).toBe(name));
  it("humanField is unchanged", () => expect(humanField("mrr_usd")).toBe("MRR usd"));
});
