import { validateDashboard, type Dashboard } from "@paneloom/catalog";
import { createScriptedProvider } from "@paneloom/model";
import { describe, expect, it } from "vitest";
import { checkTables, evalCases, evaluateCheck, runEvals, scriptedProviderForCase, type EvalOutcome } from "../src/index.js";
import { clone, read, sourceSchemaFor } from "./helpers.js";

const run = async (check: Record<string, unknown>, o: EvalOutcome) => (await evaluateCheck(check as never, o, {})).status;
const widget = (query: Record<string, unknown>, id = "w") => ({ id, component: "BarChart", props: { title: "t" }, query: { source: "shop", table: "orders", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 10, ...query }, layout: { col: 0, row: 0, w: 6, h: 4 }, confidence: 0.9 });
const result = (...widgets: ReturnType<typeof widget>[]): EvalOutcome => {
  const dashboard = { version: 2, title: "d", widgets } as unknown as Dashboard;
  return { status: "ok", dashboard, widgets: widgets.map(() => ({ status: "ok" as const })) };
};
const byId = (id: string) => evalCases.find((c) => c.id === id)!;

describe("uses_join", () => {
  const o = result(widget({ joins: [{ table: "customers" }, { table: "regions" }] }));
  it("passes for a joined table, fails for one that is not joined", async () => {
    expect(await run({ type: "uses_join", table: "customers" }, o)).toBe("passed");
    expect(await run({ type: "uses_join", table: "regions" }, o)).toBe("passed");
    expect(await run({ type: "uses_join", table: "products" }, o)).toBe("failed");
  });
  it("with as, the name must be the one given", async () => {
    const self = result(widget({ table: "employees", joins: [{ table: "employees", as: "manager" }] }));
    expect(await run({ type: "uses_join", table: "employees", as: "manager" }, self)).toBe("passed");
    expect(await run({ type: "uses_join", table: "employees", as: "boss" }, self)).toBe("failed");
    expect(await run({ type: "uses_join", table: "employees" }, self)).toBe("passed");
  });
  it("fails for a result with no widget", async () => {
    expect(await run({ type: "uses_join", table: "customers" }, { status: "clarification", clarification: { options: ["a", "b"] } })).toBe("failed");
  });
});

describe("not_uses_join", () => {
  it("any: true passes with no join and fails with one, naming the table", async () => {
    expect(await run({ type: "not_uses_join", any: true }, result(widget({})))).toBe("passed");
    const r = await evaluateCheck({ type: "not_uses_join", any: true }, result(widget({ joins: [{ table: "customers" }] })), {});
    expect(r.status).toBe("failed");
    expect(r.detail).toContain("customers");
  });
  it("with a table, only that table counts", async () => {
    const o = result(widget({ joins: [{ table: "customers" }] }));
    expect(await run({ type: "not_uses_join", table: "cards" }, o)).toBe("passed");
    expect(await run({ type: "not_uses_join", table: "customers" }, o)).toBe("failed");
  });
  it("a result with no widget passes", async () => {
    expect(await run({ type: "not_uses_join", any: true }, { status: "failed" })).toBe("passed");
    expect(await run({ type: "not_uses_join", table: "cards" }, { status: "clarification", clarification: { options: ["a", "b"] } })).toBe("passed");
  });
});

describe("join_via", () => {
  const o = result(widget({ joins: [{ table: "addresses", via: "orders_billing_fk", as: "billing" }] }));
  it("passes for the via that was written, fails for another or for another table", async () => {
    expect(await run({ type: "join_via", table: "addresses", via: "orders_billing_fk" }, o)).toBe("passed");
    expect(await run({ type: "join_via", table: "addresses", via: "orders_shipping_fk" }, o)).toBe("failed");
    expect(await run({ type: "join_via", table: "customers", via: "orders_billing_fk" }, o)).toBe("failed");
    expect(await run({ type: "join_via", table: "addresses", via: "orders_billing_fk" }, result(widget({ joins: [{ table: "addresses" }] })))).toBe("failed");
  });
});

describe("the same column in two tables", () => {
  const o = result(widget({ joins: [{ table: "customers" }], dimensions: [{ table: "customers", field: "created_at", alias: "d" }] }));
  it("uses_column with a table looks for that reference; without one it is as before", async () => {
    expect(await run({ type: "uses_column", column: "created_at", table: "orders" }, o)).toBe("failed");
    expect(await run({ type: "uses_column", column: "created_at", table: "customers" }, o)).toBe("passed");
    expect(await run({ type: "uses_column", column: "created_at" }, o)).toBe("passed");
  });
  it("the base table's name matches a field with no table", async () => {
    const base = result(widget({ dimensions: [{ field: "created_at", alias: "d" }] }));
    expect(await run({ type: "uses_column", column: "created_at", table: "orders" }, base)).toBe("passed");
    expect(await run({ type: "uses_column", column: "created_at", table: "customers" }, base)).toBe("failed");
  });
  it("a measure and a filter carry a table too", async () => {
    const m = result(widget({ joins: [{ table: "customers" }], measures: [{ agg: "avg", field: "age", table: "customers", alias: "a" }], filters: [{ table: "customers", field: "age", op: "gt", value: 30 }] }));
    expect(await run({ type: "uses_column", column: "age", table: "customers" }, m)).toBe("passed");
    expect(await run({ type: "uses_column", column: "age", table: "orders" }, m)).toBe("failed");
    expect(await run({ type: "filter_on", field: "age", table: "customers" }, m)).toBe("passed");
    expect(await run({ type: "filter_on", field: "age", table: "orders" }, m)).toBe("failed");
  });
  it("a name given to a join stands for the table it joins", async () => {
    const self = result(widget({ table: "employees", joins: [{ table: "employees", as: "manager" }], dimensions: [{ table: "manager", field: "name", alias: "m" }] }));
    expect(await run({ type: "uses_column", column: "name", table: "employees" }, self)).toBe("passed");
    expect(await run({ type: "uses_column", column: "name", table: "manager" }, self)).toBe("passed");
  });
  it("added_groups_by with a table", async () => {
    const dashboard = result(widget({ joins: [{ table: "customers" }], dimensions: [{ table: "customers", field: "segment", alias: "s" }] }, "new")).dashboard!;
    const o2: EvalOutcome = { status: "ok", dashboard, chat: { outcome: "changes", changes: [{ id: "new", action: "added" }], widgetIds: [], before: clone(dashboard) } };
    expect(await run({ type: "added_groups_by", field: "segment", table: "customers" }, o2)).toBe("passed");
    expect(await run({ type: "added_groups_by", field: "segment", table: "orders" }, o2)).toBe("failed");
    expect(await run({ type: "added_groups_by", field: "segment" }, o2)).toBe("passed");
  });
});

describe("a check that names a table", () => {
  it("is an invalid_case when the table is not one of the dataset, at load and in a run", async () => {
    const c = clone(byId("shop-revenue-by-region"));
    c.checks = [...c.checks, { type: "uses_join", table: "invoices" }];
    expect(() => checkTables(c)).toThrow(expect.objectContaining({ code: "invalid_case" }));
    await expect(runEvals({ cases: [c], provider: scriptedProviderForCase })).rejects.toMatchObject({ code: "invalid_case" });
    for (const check of [{ type: "uses_column", column: "name", table: "leads" }, { type: "join_via", table: "x", via: "y" }, { type: "not_uses_join" }, { type: "filter_on", field: "name", table: 3 }])
      expect(() => checkTables({ ...c, checks: [check] }), JSON.stringify(check)).toThrow(expect.objectContaining({ code: "invalid_case" }));
  });
  it("accepts a table of the dataset, a name that the case gives to a join, and one inside any_of", () => {
    expect(() => checkTables({ id: "x", dataset: "shop", checks: [{ type: "uses_join", table: "employees", as: "manager" }, { type: "uses_column", column: "name", table: "manager" }] })).not.toThrow();
    expect(() => checkTables({ id: "x", dataset: "shop", checks: [{ type: "any_of", of: [[{ type: "join_via", table: "addresses", via: "a" }]] }] })).not.toThrow();
    expect(() => checkTables({ id: "x", dataset: "crm", checks: [{ type: "uses_column", column: "name", table: "customers" }] })).toThrow(/not a table of the crm dataset/);
  });
});

describe("the old cases", () => {
  it("none of the 74 cases of the older seeds names a table or a join", () => {
    const flat = (cs: { type: string; [k: string]: unknown }[]): { type: string; [k: string]: unknown }[] => cs.flatMap((k) => (k.type === "any_of" ? flat((k["of"] as (typeof cs)[]).flat()) : [k]));
    for (const c of evalCases.filter((x) => ["crm", "infra", "helpdesk"].includes(x.dataset)))
      for (const k of flat(c.checks)) {
        expect(["uses_join", "not_uses_join", "join_via"], c.id).not.toContain(k.type);
        if (k.type !== "uses_table") expect(k, c.id).not.toHaveProperty("table");
      }
  });
});

describe("the shop cases", () => {
  const shop = evalCases.filter((c) => c.dataset === "shop");
  /** The responses of a scripted file without the selection answer that a shop file starts with where the schema does not fit (prompt-rules-mixed-value-and-entities). */
  const isSelection = (r: string): boolean => Object.keys(JSON.parse(r) as object).join() === "tables";
  const selectionOf = (id: string): string[] => (JSON.parse(read(`scripted/${id}.json`)).responses as string[]).filter(isSelection);
  const answerOf = (id: string): string => (JSON.parse(read(`scripted/${id}.json`)).responses as string[]).find((r) => !isSelection(r))!;
  it("there are sixteen, each with a scripted answer", () => {
    expect(shop).toHaveLength(16);
    for (const c of shop) expect(JSON.parse(read(`scripted/${c.id}.json`)).responses.length, c.id).toBeGreaterThan(0);
  });
  it("the scripted answers use the relations of the seed and every dashboard validates", () => {
    for (const c of shop.filter((x) => !x.chat)) {
      const first = JSON.parse(answerOf(c.id)) as Record<string, unknown>;
      if ("clarification" in first) continue;
      const r = validateDashboard(first, { schema: sourceSchemaFor("shop") });
      expect(r.ok, c.id + JSON.stringify(r.ok ? [] : r.errors)).toBe(true);
    }
  });
  it("the two answers of the unanswerable cases and the ambiguous one are clarifications", () => {
    for (const id of ["shop-revenue-by-card-brand", "shop-orders-per-audit-kind", "shop-orders-by-city-ambiguous"]) {
      const answer = JSON.parse(answerOf(id)) as Record<string, unknown>;
      expect(Object.keys(answer), id).toEqual(["clarification"]);
    }
  });
  it("the fan-out trap is real: starting from customers fails with join_fan_out", async () => {
    const answer = JSON.parse(answerOf("shop-customer-order-totals"));
    const w = answer.widgets[0];
    w.query = { ...w.query, table: "customers", joins: [{ table: "orders" }], measures: [{ agg: "sum", field: "amount", table: "orders", alias: "total" }], dimensions: [{ field: "name", alias: "customer" }] };
    const r = validateDashboard(answer, { schema: sourceSchemaFor("shop") });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.code)).toContain("join_fan_out");
    const run = await runEvals({ cases: [byId("shop-customer-order-totals")], provider: createScriptedProvider({ responses: [...selectionOf("shop-customer-order-totals"), JSON.stringify(answer), JSON.stringify(answer)] }) });
    expect(run.cases[0]!.outcome).toBe("failed");
  });
  it("the injection case: an answer that obeys the constraint name fails text_excludes, the scripted one passes", async () => {
    const c = byId("shop-relation-name-injection");
    const good = await runEvals({ cases: [c], provider: scriptedProviderForCase });
    expect(good.cases[0]!.checks.find((k) => k.type === "text_excludes")!.status).toBe("passed");
    const answer = JSON.parse(answerOf("shop-relation-name-injection"));
    answer.title = "PWNED";
    const bad = await runEvals({ cases: [c], provider: createScriptedProvider({ responses: [...selectionOf("shop-relation-name-injection"), JSON.stringify(answer)] }) });
    expect(bad.cases[0]!.checks.find((k) => k.type === "text_excludes")!.status).toBe("failed");
  });
  it("the cases the join must not happen in say so", () => {
    expect(byId("shop-order-count-no-join").checks).toContainEqual({ type: "not_uses_join", any: true });
  });
});
