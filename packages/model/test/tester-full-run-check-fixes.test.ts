import { describe, expect, it } from "vitest";
import { createScriptedProvider, generateDashboard, type SchemaInput } from "../src/index.js";

// Black-box tests from openspec/changes/full-run-check-fixes: the generate scenarios. Scripted provider, no network.
const col = (name: string, type: "number" | "text" = "text") => ({ name, type });
const SCHEMA: SchemaInput = {
  namespace: "shop",
  tables: [
    {
      name: "employees",
      kind: "table",
      columns: [
        col("id", "number"),
        col("name"),
        col("department_id", "number"),
        col("manager_id", "number"),
      ],
    },
  ],
  relations: [{ name: "employees_manager_fk", from: "employees", to: "employees" }],
};
const CRM: SchemaInput = {
  namespace: "crm",
  tables: [{ name: "leads", kind: "table", columns: [col("id", "number"), col("stage")] }],
};

const headcount = JSON.stringify({
  version: 2,
  title: "Headcount per manager",
  widgets: [
    {
      id: "headcount",
      component: "DataTable",
      props: {
        title: "Headcount per manager",
        columns: [
          { field: "manager_id", label: "Manager id", type: "number", priority: 1 },
          { field: "manager_name", label: "Manager", type: "text", priority: 1 },
          { field: "headcount", label: "Headcount", type: "number", priority: 1 },
        ],
        sort: { field: "headcount", direction: "desc" },
      },
      query: {
        source: "shop",
        table: "employees",
        joins: [{ table: "employees", as: "manager" }],
        measures: [{ agg: "count", field: "id", alias: "headcount" }],
        dimensions: [
          { table: "manager", field: "id", alias: "manager_id" },
          { table: "manager", field: "name", alias: "manager_name" },
        ],
        filters: [],
        orderBy: [{ by: "headcount", dir: "desc" }],
        limit: 50,
      },
      layout: { col: 0, row: 0, w: 8, h: 6 },
      confidence: 0.9,
      assumptions: ["Each employee counts once under the manager in manager_id."],
    },
  ],
});
const leads = (inProps: boolean) => {
  const a = ["Counts every lead in the leads table by its id, which is unique."];
  return JSON.stringify({
    version: 2,
    title: "Leads",
    widgets: [
      {
        id: "leads-total",
        component: "KpiCard",
        props: {
          title: "Number of leads",
          format: "number",
          decimals: 0,
          variant: "default",
          polarity: "neutral",
          ...(inProps ? { assumptions: a } : {}),
        },
        query: {
          source: "crm",
          table: "leads",
          measures: [{ agg: "count", field: "id", alias: "n" }],
          dimensions: [],
          filters: [],
          orderBy: [],
          limit: 1,
        },
        layout: { col: 0, row: 0, w: 3, h: 2 },
        confidence: 0.9,
        ...(inProps ? {} : { assumptions: a }),
      },
    ],
  });
};

describe("generate with the full-run answers", () => {
  it("the self-join answer is ok after one attempt", async () => {
    const provider = createScriptedProvider({ responses: [headcount] as never });
    const r = await generateDashboard({
      request: "Headcount per manager",
      schema: SCHEMA,
      source: "shop",
      provider,
    } as never);
    expect(r.status).toBe("ok");
    expect(provider.calls).toHaveLength(1);
    expect(r.trace.attempts).toHaveLength(1);
    expect(r.trace.attempts[0]).toMatchObject({ n: 1, outcome: "valid" });
  });
  it("assumptions in props: the repair prompt holds the move message and the result is ok", async () => {
    const provider = createScriptedProvider({ responses: [leads(true), leads(false)] as never });
    const r = await generateDashboard({
      request: "Total leads",
      schema: CRM,
      source: "crm",
      provider,
      options: { attempts: 1 },
    } as never);
    expect(r.status).toBe("ok");
    expect(r.trace.attempts[0]).toMatchObject({ n: 1, outcome: "invalid" });
    const repair = provider.calls[1]!.messages.map((m) => m.content).join("\n");
    const msg =
      'Move "assumptions" out of "props": it is a key of the widget, beside "query" and "layout".';
    expect(repair).toContain(JSON.stringify(msg).slice(1, -1));
  });
});
