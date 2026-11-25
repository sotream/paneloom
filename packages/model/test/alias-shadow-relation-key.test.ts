import { describe, expect, it } from "vitest";
import { createScriptedProvider, generateDashboard, type SchemaInput } from "../src/index.js";
import { EXAMPLE_DASHBOARD, json } from "./helpers.js";

// the shop schema of shop-customer-order-totals: orders joined to customers
const SHOP: SchemaInput = {
  namespace: "shop",
  tables: [
    { name: "orders", kind: "table", columns: [{ name: "id", type: "number" }, { name: "customer_id", type: "number" }, { name: "amount", type: "number" }] },
    { name: "customers", kind: "table", columns: [{ name: "id", type: "number" }, { name: "name", type: "text" }, { name: "region", type: "text" }] },
  ],
  relations: [{ name: "orders_customer_fk", from: "orders", to: "customers" }],
};

// attempt 1 of the qwen3.8-27b run (shop-customer-order-totals, run 1), rebuilt here; the repair of that run only renamed the alias
const attempt = (customerId: Record<string, unknown>) => ({
  ...structuredClone(EXAMPLE_DASHBOARD),
  widgets: [
    {
      id: "customer-totals",
      component: "DataTable",
      props: {
        title: "Order totals by customer",
        columns: [
          { field: "customer_id", label: "Customer", type: "number", priority: 1 },
          { field: "name", label: "Name", type: "text", priority: 1 },
          { field: "total_orders", label: "Total", type: "currency", priority: 1 },
        ],
      },
      query: {
        source: "shop",
        table: "orders",
        joins: [{ table: "customers" }],
        measures: [{ agg: "sum", field: "amount", alias: "total_orders" }],
        dimensions: [customerId, { table: "customers", field: "name", alias: "name" }],
        filters: [],
        orderBy: [{ by: "total_orders", dir: "desc" }],
        limit: 100,
      },
      layout: { col: 0, row: 0, w: 8, h: 6 },
      confidence: 0.9,
      assumptions: ["The total is the sum of the order amount per customer."],
    },
  ],
});

const RELATION_MESSAGE = 'This groups by orders.id. For the customer use "field": "customer_id", or "table": "customers", "field": "id".';

describe("the scripted replay of the qwen run gets the relation-key message", () => {
  it("attempt 1 is refused with the relation-key message; the corrected answer is ok", async () => {
    const provider = createScriptedProvider({
      responses: [
        json(attempt({ field: "id", alias: "customer_id" })),
        json(attempt({ table: "customers", field: "id", alias: "customer_id" })),
      ] as never,
    });
    const r = await generateDashboard({ request: "Order totals by customer", schema: SHOP, source: "shop", provider });
    expect(provider.calls).toHaveLength(2);
    const repair = provider.calls[1]!.messages.map((m) => m.content).join("\n");
    expect(repair).toContain("alias_shadows_column");
    // the prompt holds the issue as JSON, so the quotes are escaped
    expect(repair).toContain(JSON.stringify(RELATION_MESSAGE).slice(1, -1));
    expect(repair).not.toContain("pick an alias");
    expect(r.trace.attempts.map((a) => [a.n, a.outcome])).toEqual([
      [1, "invalid"],
      [2, "valid"],
    ]);
    expect(r.status).toBe("ok");
  });
});
