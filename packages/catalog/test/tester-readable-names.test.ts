import { describe, expect, it } from "vitest";
import * as catalog from "../src/index.js";
import { aliasName, emptyTitle, humanField, queryDetails, describeQuery } from "../src/index.js";

/*
 * Black-box cases written by the tester from openspec/changes/readable-names-ui (readable-names, query-details, widget-states) only.
 * `inSentence` and `readableQueryDetails` are reached through the package index by name, so a missing export fails the case, not the file.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const inSentence = (s: string): string => (catalog as Any).inSentence(s);
const readable = (w: Any): Any => (catalog as Any).readableQueryDetails(w);
const rows = (d: Any): string => [d.period, ...d.filters, d.joins, d.aggregation, d.grouping, d.sort].filter(Boolean).join(" | ");

const Q = (o: Record<string, unknown> = {}): Any => ({ source: "crm", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10, ...o });
const W = (query: Any, component = "BarChart", props: Any = { title: "T" }): Any => ({ id: "w1", component, props, query, layout: { col: 0, row: 0, w: 6, h: 3 }, confidence: 0.9 });

describe("humanField: the rule's table", () => {
  it.each([
    ["ordered_at", "Ordered at"], ["shop-orders", "Shop orders"], ["ariel_product_metrics", "Ariel product metrics"], ["lead_source", "Lead source"],
    ["row_count", "Row count"], ["orders.v2", "Orders v2"], ["data", "Data"],
  ])("separators: %s -> %s", (k, want) => expect(humanField(k)).toBe(want));
  it.each([["OrderDate", "Order Date"], ["SalesOrderID", "Sales Order ID"], ["HTTPStatus", "HTTP Status"]])("camel case: %s -> %s", (k, want) => expect(humanField(k)).toBe(want));
  it.each([["customer_id", "Customer ID"], ["video_url", "Video URL"], ["id", "ID"], ["user_ids", "User ids"]])("acronyms: %s -> %s", (k, want) => expect(humanField(k)).toBe(want));
  it.each([["q3_2024", "Q3 2024"], ["address2", "Address2"]])("digits: %s -> %s", (k, want) => expect(humanField(k)).toBe(want));
  it.each([["Order date", "Order date"], ["order date", "order date"], ["Q3-Sales Report", "Q3 Sales Report"], ["__", "__"], ["продажі_2024", "Продажі 2024"], ["", ""]])("names and edges: %j -> %j", (k, want) => expect(humanField(k)).toBe(want));
  it("all six acronyms in any case, whole words only", () => {
    for (const a of ["id", "url", "ip", "sku", "uuid", "api"]) {
      expect(humanField(`user_${a}`), a).toBe(`User ${a.toUpperCase()}`);
      expect(humanField(`user_${a.toUpperCase()}`), a).toBe(`User ${a.toUpperCase()}`);
      expect(humanField(`${a}s_x`), a).toBe(`${a[0]!.toUpperCase()}${a.slice(1)}s x`);
    }
    expect(humanField("api_logs")).toBe("API logs");
    expect(humanField("OrderLines")).toBe("Order Lines");
  });
  it("a name with a space and no separator is returned as it is; with a separator it goes through the rule", () => {
    expect(humanField("Q3 Sales Report")).toBe("Q3 Sales Report");
    expect(humanField("sales  report")).toBe("sales  report");
    expect(humanField("a_b c")).toBe("A b c");
  });
  it("runs of separators and white space become one space, ends are trimmed", () => {
    expect(humanField("_ordered__at_")).toBe("Ordered at");
    expect(humanField("a-.-b")).toBe("A b");
  });
  it("is pure: the same key gives the same name", () => expect(humanField("lead_source")).toBe(humanField("lead_source")));
});

describe("inSentence", () => {
  it("lower-cases a name whose first character is its only capital, leaves any other as it is", () => {
    expect(["lead_source", "stage", "customer_id", "SalesOrderID"].map((k) => inSentence(humanField(k)))).toEqual(["lead source", "stage", "Customer ID", "Sales Order ID"]);
  });
  it("an already lower-case name and the empty string stay", () => {
    expect(inSentence("order date")).toBe("order date");
    expect(inSentence("")).toBe("");
  });
});

describe("aliasName", () => {
  it("is humanField of the alias, as nameFromFile is humanField of the file name", () => {
    expect(aliasName(W(Q({ measures: [{ agg: "count", alias: "lead_count" }] }), "LineChart"), "lead_count")).toBe(humanField("lead_count"));
    expect(aliasName(W(Q({ measures: [{ agg: "count", alias: "lead_count" }] }), "LineChart"), "lead_count")).toBe("Lead count");
  });
  it("a stored label wins", () => {
    const w = W(Q({ dimensions: [{ field: "ordered_at", alias: "ordered_at" }] }), "DataTable", { title: "T", columns: [{ field: "ordered_at", label: "Order date", type: "text", priority: 1 }] });
    expect(aliasName(w, "ordered_at")).toBe("Order date");
    expect(aliasName(w, "other_col")).toBe("Other col");
  });
});

describe("readableQueryDetails", () => {
  it("is exported", () => expect(typeof (catalog as Any).readableQueryDetails).toBe("function"));

  it("count by month: Count of rows, Month of Date, no alias, no key, no 'as', no 'by'", () => {
    const d = readable(W(Q({ measures: [{ agg: "count", alias: "row_count" }], dimensions: [{ field: "date", bucket: "month", alias: "month" }] })));
    expect(d.aggregation).toBe("Count of rows");
    expect(d.grouping).toBe("Month of Date");
    for (const part of [d.aggregation, d.grouping]) for (const bad of [" as ", "row_count", "by "]) expect(part).not.toContain(bad);
  });

  it("measures: Sum, Average, Smallest, Largest, Count of Order ID, Distinct count, joined by '; '", () => {
    const d = readable(W(Q({ measures: [
      { agg: "sum", field: "amount", alias: "a" }, { agg: "avg", field: "amount", alias: "b" }, { agg: "min", field: "amount", alias: "c" },
      { agg: "max", field: "amount", alias: "d" }, { agg: "count", field: "order_id", alias: "e" }, { agg: "count_distinct", field: "customer_id", alias: "f" },
    ] })));
    expect(d.aggregation).toBe("Sum of Amount; Average of Amount; Smallest of Amount; Largest of Amount; Count of Order ID; Distinct count of Customer ID");
  });

  it("a sum with a filter and a sort", () => {
    const d = readable(W(Q({
      measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field: "lead_source", alias: "lead_source" }],
      filters: [{ field: "lead_source", op: "neq", value: "Partner" }], orderBy: [{ by: "total", dir: "desc" }],
    })));
    expect(d.aggregation).toBe("Sum of Amount");
    expect(d.grouping).toBe("Lead source");
    expect(d.filters).toEqual(["Lead source is not Partner"]);
    expect(d.sort).toBe("Total, highest first");
  });

  it("conditions keep the operator words of queryDetails and the stored values; a joined field is Field (Join)", () => {
    const query = Q({ joins: [{ table: "customers" }], filters: [{ field: "stage", op: "in", value: ["won", "lost"] }, { field: "region", table: "customers", op: "is_null" }] });
    const d = readable(W(query));
    expect(d.filters).toEqual(["Stage is one of won, lost", "Region (Customers) is empty or has no match"]);
    // the operator words are those of the keyed form
    expect(queryDetails(query).filters).toEqual(["stage is one of won, lost", "customers.region is empty or has no match"]);
  });

  it("joins: names and 'as' alias; a grouping by a joined field", () => {
    const d = readable(W(Q({ joins: [{ table: "customers" }, { table: "addresses", as: "billing" }], dimensions: [{ field: "city", table: "billing", alias: "city" }], measures: [{ agg: "count", alias: "n" }] })));
    expect(d.joins).toContain("Customers, Addresses (as Billing)");
    expect(d.joins).not.toContain("addresses");
    expect(d.grouping).toBe("City (Billing)");
  });

  it("a period: the range without the column, Month of Created at", () => {
    const d = readable(W(Q({
      measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "created_at", bucket: "month", alias: "month" }],
      filters: [{ field: "created_at", op: "between", value: ["2026-01-01", "2026-11-30"] }],
    })));
    expect(d.period).toBe("1 Jan – 30 Nov 2026");
    expect(d.period).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(d.period).not.toContain("created_at");
    expect(d.grouping).toBe("Month of Created at");
    expect(d.filters).toEqual([]);
  });

  it("a stored label wins in a sort", () => {
    const w = W(Q({ dimensions: [{ field: "ordered_at", alias: "ordered_at" }], orderBy: [{ by: "ordered_at", dir: "desc" }] }), "DataTable", { title: "T", columns: [{ field: "ordered_at", label: "Order date", type: "text", priority: 1 }] });
    const d = readable(w);
    expect(d.sort).toBe("Order date, descending");
    expect(d.sort).not.toContain("Ordered at");
  });

  it("no keys: no snake_case token and no dotted table.field in any row", () => {
    const d = readable(W(Q({
      joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "order_total", alias: "total_sales" }], dimensions: [{ field: "created_at", bucket: "week", alias: "week_start" }, { field: "region", table: "customers", alias: "customer_region" }],
      filters: [{ field: "lead_source", op: "eq", value: "Web" }, { field: "created_at", op: "between", value: ["2026-01-01", "2026-02-01"] }], orderBy: [{ by: "total_sales", dir: "desc" }],
    })));
    const all = rows(d);
    expect(all).not.toMatch(/[a-z]_[a-z]/);
    expect(all).not.toMatch(/customers\.region/);
  });

  it("does not change its input", () => {
    const w = W(Q({ measures: [{ agg: "count", alias: "row_count" }], dimensions: [{ field: "date", bucket: "month", alias: "month" }] }));
    const before = JSON.stringify(w);
    readable(w);
    expect(JSON.stringify(w)).toBe(before);
  });

  it("the keyed details are unchanged", () => {
    const query = Q({ measures: [{ agg: "count", alias: "row_count" }], dimensions: [{ field: "created_at", bucket: "month", alias: "month" }] });
    expect(queryDetails(query).aggregation).toBe("count of rows as row_count");
    expect(queryDetails(query).grouping).toBe("by month of created_at as month");
    expect(describeQuery(query)).toContain("count of rows as row_count");
    expect(describeQuery(query)).toContain("by month of created_at as month");
  });
});

describe("emptyTitle in readable words", () => {
  const f = (field: string, value: string, table?: string): Any => ({ field, op: "eq", value, ...(table ? { table } : {}) });
  it("a key with underscores reads as words; one-word keys read as before; an acronym keeps its capitals", () => {
    expect(emptyTitle(Q({ table: "leads", filters: [f("lead_source", "Web")] }))).toBe("No leads where lead source is Web");
    expect(emptyTitle(Q({ table: "leads", filters: [f("customer_id", "42")] }))).toBe("No leads where Customer ID is 42");
    expect(emptyTitle(Q({ table: "leads", filters: [f("stage", "won")] }))).toBe("No leads where stage is won");
  });
  it("a joined field is 'region (customers)', never customers.region", () => {
    const t = emptyTitle(Q({ table: "orders", joins: [{ table: "customers" }], filters: [f("region", "EU", "customers")] }));
    expect(t).toBe("No orders where region (customers) is EU");
    expect(t).not.toContain("customers.region");
  });
  it("two conditions and 'and more' keep their shape", () => {
    expect(emptyTitle(Q({ table: "leads", filters: [f("lead_source", "Web"), f("stage", "won"), f("owner", "ann")] }))).toBe("No leads where lead source is Web and stage is won and more");
  });
});
