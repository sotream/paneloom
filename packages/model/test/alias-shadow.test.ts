import { describe, expect, it } from "vitest";
import { createScriptedProvider, generateDashboard, type SchemaInput } from "../src/index.js";
import { EXAMPLE_DASHBOARD, json } from "./helpers.js";

// the shop schema of the join-depth-and-names measurement: orders joined to customers
const SHOP: SchemaInput = {
  namespace: "shop",
  tables: [
    { name: "orders", kind: "table", columns: [{ name: "id", type: "number" }, { name: "customer_id", type: "number" }, { name: "amount", type: "number" }] },
    { name: "customers", kind: "table", columns: [{ name: "id", type: "number" }, { name: "name", type: "text" }, { name: "region", type: "text" }] },
  ],
  relations: [{ name: "orders_customer_fk", from: "orders", to: "customers" }],
};
const widget = (dimension: Record<string, unknown>) => ({
  id: "revenue-by-customer",
  component: "BarChart",
  props: { title: "Revenue per customer", yFormat: "number" },
  query: {
    source: "shop",
    table: "orders",
    joins: [{ table: "customers" }],
    measures: [{ agg: "sum", field: "amount", alias: "revenue" }],
    dimensions: [dimension],
    filters: [],
    orderBy: [{ by: "revenue", dir: "desc" }],
    limit: 10,
  },
  layout: { col: 0, row: 0, w: 12, h: 4 },
  confidence: 0.9,
});
const dashboard = (dimension: Record<string, unknown>) => ({ ...structuredClone(EXAMPLE_DASHBOARD), widgets: [widget(dimension)] });

describe("generate repairs an alias that shadows a column", () => {
  it("repair gets the message; the honest answer is ok", async () => {
    const provider = createScriptedProvider({
      responses: [
        json(dashboard({ field: "id", alias: "customer_id" })),
        json(dashboard({ table: "customers", field: "id", alias: "customer_id" })),
      ] as never,
    });
    const r = await generateDashboard({ request: "Top customers by revenue", schema: SHOP, source: "shop", provider });
    expect(provider.calls).toHaveLength(2);
    expect(provider.calls[1]!.messages.map((m) => m.content).join("\n")).toContain("alias_shadows_column");
    expect(provider.calls[1]!.messages.map((m) => m.content).join("\n")).toContain("orders.id");
    expect(r.trace.attempts.map((a) => [a.n, a.outcome])).toEqual([
      [1, "invalid"],
      [2, "valid"],
    ]);
    expect(r.status).toBe("ok");
  });
});
