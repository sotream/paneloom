import { describe, expect, it } from "vitest";
import { createScriptedProvider, generateDashboard, type SchemaInput } from "../src/index.js";

// Black-box tests from openspec/changes/alias-shadow-relation-key, scenario "The repair of the qwen run". Scripted provider, no network.
const SHOP: SchemaInput = {
  namespace: "shop",
  tables: [
    {
      name: "orders",
      kind: "table",
      columns: [
        { name: "id", type: "number" },
        { name: "customer_id", type: "number" },
        { name: "amount", type: "number" },
      ],
    },
    {
      name: "customers",
      kind: "table",
      columns: [
        { name: "id", type: "number" },
        { name: "name", type: "text" },
      ],
    },
  ],
  relations: [{ name: "orders_customer_fk", from: "orders", to: "customers" }],
};
const answer = (idDim: Record<string, unknown>, colField?: string) => {
  const a = colField ?? (idDim["alias"] as string);
  return JSON.stringify({
    version: 2,
    title: "Order totals by customer",
    widgets: [
      {
        id: "w1",
        component: "DataTable",
        props: {
          title: "Order totals by customer",
          columns: [
            { field: a, label: "Id", type: "number", priority: 1 },
            { field: "name", label: "Name", type: "text", priority: 1 },
            { field: "total_orders", label: "Total", type: "currency", priority: 1 },
          ],
          sort: { field: "total_orders", direction: "desc" },
        },
        query: {
          source: "shop",
          table: "orders",
          joins: [{ table: "customers" }],
          measures: [{ agg: "sum", field: "amount", alias: "total_orders" }],
          dimensions: [idDim, { table: "customers", field: "name", alias: "name" }],
          filters: [],
          orderBy: [{ by: "total_orders", dir: "desc" }],
          limit: 100,
        },
        layout: { col: 0, row: 0, w: 8, h: 6 },
        confidence: 0.9,
        assumptions: ["Totals per customer."],
      },
    ],
  });
};
const ATTEMPT1 = answer({ field: "id", alias: "customer_id" });
// the qwen repair changed only the alias: columns still name customer_id
const RENAMED = answer({ field: "id", alias: "cust_id" }, "customer_id");
const FIXED = answer({ table: "customers", field: "id", alias: "customer_id" });
const run = (...responses: string[]) => {
  const provider = createScriptedProvider({ responses: responses as never });
  return {
    provider,
    done: generateDashboard({
      request: "Order totals by customer",
      schema: SHOP,
      source: "shop",
      provider,
    } as never),
  };
};
const repairOf = (p: { calls: { messages: { content: string }[] }[] }) =>
  p.calls[1]!.messages.map((m) => m.content).join("\n");

describe("alias-shadow-relation-key in the model flow", () => {
  it("attempt 1 is invalid, the repair holds the relation-key message and not 'pick an alias', result ok", async () => {
    const { provider, done } = run(ATTEMPT1, FIXED);
    const r = await done;
    expect(r.status).toBe("ok");
    expect(r.trace.attempts[0]).toMatchObject({ n: 1, outcome: "invalid" });
    expect(r.trace.attempts[1]).toMatchObject({ n: 2, outcome: "valid" });
    const repair = repairOf(provider as never);
    expect(repair).toContain("alias_shadows_column");
    // the issues are JSON in the prompt, so quotes are escaped
    expect(repair).toContain(
      JSON.stringify(
        'This groups by orders.id. For the customer use "field": "customer_id", or "table": "customers", "field": "id".',
      ).slice(1, -1),
    );
    expect(repair).not.toContain("pick an alias");
  });

  it("a repair that only renames the alias (cust_id) is still refused (one repair only)", async () => {
    const { provider, done } = run(ATTEMPT1, RENAMED);
    const r = await done;
    expect(provider.calls).toHaveLength(2);
    expect(r.trace.attempts[1]).toMatchObject({ n: 2, outcome: "invalid" });
    expect(r.status).not.toBe("ok");
  });

  it("repeating the shadowing answer is not ok", async () => {
    expect((await run(ATTEMPT1, ATTEMPT1, ATTEMPT1).done).status).not.toBe("ok");
  });
});
