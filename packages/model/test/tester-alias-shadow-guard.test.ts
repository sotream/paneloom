import { describe, expect, it } from "vitest";
import { createScriptedProvider, generateDashboard, type SchemaInput } from "../src/index.js";

// Black-box tests from openspec/changes/alias-shadow-guard, scenario "The repair gets the message". Scripted provider, no network.
const SHOP: SchemaInput = {
  namespace: "shop",
  tables: [
    {
      name: "orders",
      kind: "table",
      columns: [
        { name: "id", type: "number" },
        { name: "customer_id", type: "number" },
        { name: "card_id", type: "number", redacted: true },
        { name: "amount", type: "number" },
        { name: "created_at", type: "timestamp" },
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
const widget = (dimension: Record<string, unknown>) => ({
  id: "w1",
  component: "BarChart",
  props: { title: "Orders per customer" },
  query: {
    source: "shop",
    table: "orders",
    joins: [{ table: "customers" }],
    measures: [{ agg: "count", alias: "n" }],
    dimensions: [dimension],
    filters: [],
    orderBy: [],
    limit: 10,
  },
  layout: { col: 0, row: 0, w: 6, h: 4 },
  confidence: 0.9,
  assumptions: ["Counts orders per customer."],
});
const answer = (dimension: Record<string, unknown>) =>
  JSON.stringify({ version: 2, title: "Orders", widgets: [widget(dimension)] });
const BAD = answer({ field: "id", alias: "customer_id" });
const GOOD = answer({ table: "customers", field: "id", alias: "customer_id" });
const run = (...responses: string[]) => {
  const provider = createScriptedProvider({ responses: responses as never });
  return {
    provider,
    done: generateDashboard({
      request: "Orders per customer",
      schema: SHOP,
      source: "shop",
      provider,
    } as never),
  };
};

describe("alias-shadow-guard in the model flow", () => {
  it("attempt 1 is invalid with alias_shadows_column, the repair prompt holds the message, the result is ok", async () => {
    const { provider, done } = run(BAD, GOOD);
    const r = await done;
    expect(r.status).toBe("ok");
    expect(provider.calls).toHaveLength(2);
    expect(r.trace.attempts[0]).toMatchObject({ n: 1, outcome: "invalid" });
    expect(r.trace.attempts[1]).toMatchObject({ n: 2, outcome: "valid" });
    const repair = provider.calls[1]!.messages.map((m) => m.content).join("\n");
    expect(repair).toContain("alias_shadows_column");
    expect(repair).toContain("/widgets/0/query/dimensions/0/alias");
    expect(repair).toContain("orders.id");
    expect(repair).toContain("customer_id");
    expect(repair).not.toContain("card_id");
  });

  it("the first call is not a repair and holds no such message", async () => {
    const { provider, done } = run(BAD, GOOD);
    await done;
    expect(provider.calls[0]!.messages.map((m) => m.content).join("\n")).not.toContain(
      "alias_shadows_column",
    );
  });

  it("when the repair repeats the shadowing alias the result is not ok", async () => {
    const r = await run(BAD, BAD).done;
    expect(r.status).not.toBe("ok");
  });

  it("a hidden column as alias is no issue: the answer is accepted at once", async () => {
    const { provider, done } = run(answer({ field: "id", alias: "card_id" }));
    expect((await done).status).toBe("ok");
    expect(provider.calls).toHaveLength(1);
  });
});
