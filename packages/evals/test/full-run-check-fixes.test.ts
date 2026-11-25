import { describe, expect, it } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { checkShape, evalCases, evaluateCheck, type EvalOutcome } from "../src/index.js";
import { EXAMPLE_DASHBOARD, clone } from "./helpers.js";

const table = { ...EXAMPLE_DASHBOARD.widgets[0]!, component: "DataTable", props: { columns: [] } } as unknown as Dashboard["widgets"][number];
const rowsRun = async (check: Record<string, unknown>, rows: unknown[][]) => {
  const outcome: EvalOutcome = { status: "ok", dashboard: { ...EXAMPLE_DASHBOARD, widgets: [table] } };
  const columns = (rows[0] ?? []).map((_, i) => ({ alias: `c${i}` }));
  const execute = async () => ({ columns, rows: rows.map((r) => Object.fromEntries(r.map((v, i) => [`c${i}`, v]))) });
  return (await evaluateCheck({ type: "result_values", component: "DataTable", ...check } as never, outcome, { execute })).status;
};
const vendor = [[1576, "Superior Bicycles", 4555897.5]];

describe("result_values extraColumns", () => {
  const c = { values: vendor, anyColumnOrder: true, tolerance: 0.01 };
  it("an extra cell passes with it, fails without", async () => {
    expect(await rowsRun({ ...c, extraColumns: true }, [[1576, "Superior Bicycles", 4555897.5, 51]])).toBe("passed");
    expect(await rowsRun(c, [[1576, "Superior Bicycles", 4555897.5, 51]])).toBe("failed");
  });
  it("a wrong cell, an extra row or a missing cell fails", async () => {
    expect(await rowsRun({ ...c, extraColumns: true, tolerance: 1e-6 }, [[1576, "Superior Bicycles", 4555897]])).toBe("failed");
    expect(await rowsRun({ ...c, extraColumns: true }, [[1576, "Superior Bicycles", 4555897.5, 51], [1, "x", 2, 3]])).toBe("failed");
    expect(await rowsRun({ ...c, extraColumns: true }, [[1576, "Superior Bicycles", 51]])).toBe("failed");
  });
  it("the lint rejects it without anyColumnOrder", () => {
    const bad = (k: Record<string, unknown>) => () => checkShape({ id: "x", checks: [{ type: "result_values", values: [], ...k }] });
    expect(bad({ extraColumns: true })).toThrow(/case x .*extraColumns/);
    expect(bad({ extraColumns: true, anyColumnOrder: true })).not.toThrow();
  });
  it("the committed cases that set it are the two of the run", () => {
    const set = evalCases.filter((k) => JSON.stringify(k.checks).includes("extraColumns")).map((k) => k.id).sort();
    expect(set).toEqual(["aw-top-vendors-by-spend", "shop-customer-order-totals"]);
  });
});

describe("uses_table leaves Filters out", () => {
  const filter = (t: string) => ({ ...clone(table), id: "f", component: "Filter", props: { control: "select" }, query: { ...table.query, table: t } }) as Dashboard["widgets"][number];
  const data = (t: string, id: string) => ({ ...clone(table), id, query: { ...table.query, table: t } }) as Dashboard["widgets"][number];
  const run = async (widgets: Dashboard["widgets"]) =>
    (await evaluateCheck({ type: "uses_table", table: "order_items" } as never, { status: "ok", dashboard: { ...EXAMPLE_DASHBOARD, widgets } }, {})).status;
  it("a Filter on another table is not judged", async () => {
    expect(await run([filter("customers"), data("order_items", "a")])).toBe("passed");
  });
  it("another data table, or only Filters, fails", async () => {
    expect(await run([data("order_items", "a"), data("orders", "b")])).toBe("failed");
    expect(await run([filter("order_items")])).toBe("failed");
  });
});

describe("cases after the full run", () => {
  const get = (id: string) => JSON.stringify(evalCases.find((k) => k.id === id)!.checks);
  it("options_among adds both", () => expect(get("shop-orders-by-city-ambiguous")).toContain('"values":["billing","shipping","both"]'));
  it("chat alternative 1 keeps only added_groups_by", () => {
    const any = evalCases.find((k) => k.id === "ent-chat-add-tickets-by-priority")!.checks.find((k) => k.type === "any_of")!["of"] as { type: string }[][];
    expect(any[0]!.map((k) => k.type)).toEqual(["added_groups_by"]);
    expect(any[1]!.map((k) => k.type)).toEqual(["added_groups_by", "selection_includes", "selection_chosen_includes"]);
  });
});
