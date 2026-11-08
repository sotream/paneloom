import { describe, expect, it } from "vitest";
import { catalog, componentNames, dashboardSchema, querySpecSchema, validateDashboard, widgetSchema } from "../src/index.js";
import { EXAMPLE, SCHEMA, clone, mutate, read } from "./helpers.js";

const okQuery = (over: Record<string, unknown>) => ({ ...clone(EXAMPLE.widgets[0]!.query), ...over });
const widgetWith = (component: string, props: unknown) => ({ ...clone(EXAMPLE.widgets[0]!), component, props });

describe("dashboard-description", () => {
  it("the reference dashboard is valid and nothing is defaulted", () => {
    const r = dashboardSchema.safeParse(EXAMPLE);
    expect(r.success).toBe(true);
    expect(r.data).toEqual(EXAMPLE);
  });
  it("rejects an unknown key", () => {
    expect(dashboardSchema.safeParse(mutate(["/widgets/0/colour", "red"])).success).toBe(false);
  });
  it("measure field is required except for count", () => {
    expect(querySpecSchema.safeParse(okQuery({ measures: [{ agg: "sum", alias: "total" }] })).success).toBe(false);
    expect(querySpecSchema.safeParse(okQuery({ measures: [{ agg: "count", alias: "total" }] })).success).toBe(true);
  });
  it.each([
    [{ field: "stage", op: "in", value: ["new", "won"] }, true],
    [{ field: "amount", op: "between", value: [1, 10] }, true],
    [{ field: "closed", op: "is_null" }, true],
    [{ field: "amount", op: "between", value: [1, 2, 3] }, false],
    [{ field: "closed", op: "is_null", value: true }, false],
    [{ field: "stage", op: "in", value: [] }, false],
    [{ field: "stage", op: "eq", value: null }, false],
    [{ field: "stage", op: "like", value: "a%" }, false],
  ])("filter condition %j -> %s", (cond, ok) => {
    expect(querySpecSchema.safeParse(okQuery({ filters: [cond] })).success).toBe(ok);
  });
  it.each([
    ["limit", 1, true], ["limit", 10000, true], ["limit", 0, false], ["limit", 10001, false], ["limit", 1.5, false],
  ])("query %s %j -> %s", (k, v, ok) => {
    expect(querySpecSchema.safeParse(okQuery({ [k]: v })).success).toBe(ok);
  });
  it.each([
    ["confidence", 0, true], ["confidence", 1, true], ["confidence", -0.01, false], ["confidence", 1.01, false],
  ])("widget %s %j -> %s", (k, v, ok) => {
    expect(widgetSchema.safeParse({ ...clone(EXAMPLE.widgets[0]!), [k]: v }).success).toBe(ok);
  });
  it.each([[0, true], [11, true], [12, false], [-1, false], [0.5, false]])("layout.col %j -> %s", (col, ok) => {
    const w = clone(EXAMPLE.widgets[0]!);
    w.layout.col = col;
    expect(widgetSchema.safeParse(w).success).toBe(ok);
  });
  it("limits the widget count to 24", () => {
    const w = (i: number) => ({ ...clone(EXAMPLE.widgets[0]!), id: `w${i}` });
    const many = (n: number) => ({ ...clone(EXAMPLE), widgets: Array.from({ length: n }, (_, i) => w(i)) });
    expect(dashboardSchema.safeParse(many(24)).success).toBe(true);
    expect(dashboardSchema.safeParse(many(25)).success).toBe(false);
  });
});

describe("text safety", () => {
  it.each(["A\nB", "A\u0000B", "A‮B", "A​B", "﻿A", "A B", "A\u007FB", "A⁦B"])("rejects %j", (title) => {
    expect(dashboardSchema.safeParse(mutate(["/title", title])).success).toBe(false);
  });
  it("accepts ordinary text unchanged", () => {
    const title = "Sales <Q1> \"net\" 売上 ñ";
    expect(dashboardSchema.parse(mutate(["/title", title])).title).toBe(title);
  });
  it("filter values are data", () => {
    const f = (value: string) => okQuery({ filters: [{ field: "name", op: "eq", value }] });
    expect(querySpecSchema.safeParse(f("O'Brien; DROP TABLE x")).success).toBe(true);
    expect(querySpecSchema.safeParse(f("a\tb")).success).toBe(false);
  });
});

describe("fixtures", () => {
  it("validate fully", () => {
    const r = validateDashboard(EXAMPLE, { schema: SCHEMA });
    expect(r).toEqual({ ok: true, value: EXAMPLE });
  });
});

describe("component-catalog", () => {
  it("names", () => {
    expect(componentNames).toEqual(["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"]);
    expect(Object.keys(catalog)).toEqual([...componentNames]);
  });
  it("values", () => {
    const rows = {
      KpiCard: [["default", "compact"], [2, 2], [4, 3], [1, 1], [0, 1, "time"], 2],
      LineChart: [["default", "area"], [4, 3], [12, 8], [1, 4], [1, 1, "time"], 5],
      BarChart: [["default"], [4, 3], [12, 8], [1, 1], [1, 1, "plain"], 2],
      DataTable: [["default", "compact"], [4, 3], [12, 12], [0, 12], [0, 12, "any"], 12],
      Filter: [["default"], [2, 1], [6, 2], [0, 0], [1, 1, "plain"], 1],
    } as const;
    for (const name of componentNames) {
      const [variants, min, max, m, d, total] = rows[name];
      const e = catalog[name];
      expect(e.name).toBe(name);
      expect(e.variants).toEqual(variants);
      expect(e.size).toEqual({ min: { w: min[0], h: min[1] }, max: { w: max[0], h: max[1] } });
      expect(e.data).toEqual({ measures: { min: m[0], max: m[1] }, dimensions: { min: d[0], max: d[1], kind: d[2] }, maxTotal: total });
      expect(e.usage.length).toBeGreaterThanOrEqual(20);
      expect(e.usage.length).toBeLessThanOrEqual(1200);
      expect(e.usage).not.toContain("\n");
    }
  });
  it("is deeply frozen and rejects mutation", () => {
    expect(Object.isFrozen(catalog)).toBe(true);
    for (const e of Object.values(catalog))
      for (const o of [e, e.variants, e.size, e.size.min, e.size.max, e.data]) expect(Object.isFrozen(o)).toBe(true);
    expect(() => {
      (catalog.KpiCard.size.min as { w: number }).w = 9;
    }).toThrow(TypeError);
    expect(catalog.KpiCard.size.min.w).toBe(2);
  });
  const props = (c: string, p: unknown) => widgetSchema.safeParse(widgetWith(c, p)).success;
  it.each([
    ["KpiCard", { title: "Leads" }], ["LineChart", {}], ["BarChart", {}], ["DataTable", { columns: [{ field: "a", label: "A", type: "text", priority: 1 }] }],
    ["Filter", { label: "Stage", control: "select" }],
  ])("minimal props of %s", (c, p) => expect(props(c, p)).toBe(true));
  it.each([
    ["KpiCard", {}], ["Filter", { label: "Stage" }], ["KpiCard", { title: "x", colour: "red" }],
    ["KpiCard", { title: "x", format: "euro" }], ["KpiCard", { title: "x", decimals: 7 }],
    ["KpiCard", { title: "x", variant: "area" }], ["KpiCard", { title: "" }],
    ["LineChart", { variant: "stacked" }], ["Filter", { label: "x", control: "select", variant: "compact" }],
    ["DataTable", {}], ["DataTable", { pageSize: 10 }], ["BarChart", { variant: "horizontal" }], ["BarChart", { showLegend: true }],
  ])("rejects props of %s: %j", (c, p) => expect(props(c, p)).toBe(false));
  it.each([
    ["LineChart", { variant: "area" }], ["BarChart", { top: 5, summable: true }],
    ["DataTable", { variant: "compact", columns: [{ field: "a", label: "A", type: "text", priority: 1 }] }],
  ])("accepts props of %s: %j", (c, p) => expect(props(c, p)).toBe(true));
  it("package boundary", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(Object.keys(pkg.dependencies)).toEqual(["zod"]);
    expect(pkg.dependencies.zod).toMatch(/^\d+\.\d+\.\d+$/);
    const src = new URL("../src/", import.meta.url);
    for (const f of readdirSync(src).filter((n) => !["tokens-cli.ts", "schema-cli.ts"].includes(n))) {
      const text = readFileSync(new URL(f, src), "utf8");
      expect(text, f).not.toMatch(/from "(node:[^"]+|fs|path|child_process)"/);
    }
  });
  it("exports", async () => {
    const m = await import("../src/index.js");
    for (const n of ["DASHBOARD_VERSION", "layoutRules", "catalog", "componentNames", "issueCodes", "dashboardMigrations", "dashboardSchema", "widgetSchema", "querySpecSchema", "validateDashboard", "validateWidget", "migrateDashboard", "tokensToCss", "TokenError"])
      expect(m, n).toHaveProperty(n);
    expect(m.DASHBOARD_VERSION).toBe(2);
    expect(read("tokens/export/dimension.json")).toBeTruthy();
  });
  it("is pure", () => {
    expect(validateDashboard(EXAMPLE)).toEqual(validateDashboard(EXAMPLE));
  });
});
