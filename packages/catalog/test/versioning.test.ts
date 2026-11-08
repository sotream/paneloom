import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DASHBOARD_VERSION, dashboardMigrations, migrateDashboard, validateDashboard, type Migration } from "../src/index.js";
import { EXAMPLE, SCHEMA, clone, read } from "./helpers.js";

const base = () => ({ version: 1, title: "t", widgets: [] });
const failure = (r: ReturnType<typeof migrateDashboard>) => {
  if (r.ok) throw new Error("expected failure");
  return r.error;
};

describe("version and migration", () => {
  it("current version", () => {
    expect(DASHBOARD_VERSION).toBe(2);
    expect(EXAMPLE.version).toBe(DASHBOARD_VERSION);
  });
  it("already current", () => {
    expect(migrateDashboard(EXAMPLE)).toEqual({ ok: true, value: EXAMPLE, from: 2, to: 2, steps: 0 });
  });
  it("newer than known", () => {
    expect(failure(migrateDashboard({ ...base(), version: 3 }))).toMatchObject({ code: "unsupported_version", version: 3 });
  });
  it("chain of two steps", () => {
    const migrations: Migration[] = [
      { from: 1, to: 2, up: (d) => ({ ...d, subtitle: "" }) },
      { from: 2, to: 3, up: (d) => ({ ...d, extra: true }) },
    ];
    expect(migrateDashboard(base(), { migrations, target: 3 })).toEqual({
      ok: true, value: { version: 3, title: "t", widgets: [], subtitle: "", extra: true }, from: 1, to: 3, steps: 2,
    });
  });
  it("version is set by the migrator", () => {
    const migrations: Migration[] = [{ from: 1, to: 2, up: (d) => ({ ...d, version: 99 }) }];
    const r = migrateDashboard(base(), { migrations, target: 2 });
    expect(r.ok && r.value["version"]).toBe(2);
  });
  it("input untouched, steps isolated", () => {
    const migrations: Migration[] = [{ from: 1, to: 2, up: (d) => { d["title"] = "changed"; return d; } }];
    const input = Object.freeze({ ...base(), widgets: Object.freeze([]) });
    const r = migrateDashboard(input, { migrations, target: 2 });
    expect(r.ok && r.value["title"]).toBe("changed");
    expect(input.title).toBe("t");
  });
  it("gap in the chain", () => {
    expect(failure(migrateDashboard(base(), { migrations: [{ from: 2, to: 3, up: (d) => d }], target: 3 }))).toMatchObject({ code: "no_migration_path", version: 1 });
    expect(failure(migrateDashboard(base(), { migrations: [], target: 2 })).code).toBe("no_migration_path");
  });
  it("failing step", () => {
    const boom: Migration = { from: 1, to: 2, up: () => { throw new Error("boom at /secret/stack"); } };
    const five = { from: 1, to: 2, up: () => 5 } as unknown as Migration;
    for (const m of [boom, five]) {
      const e = failure(migrateDashboard(base(), { migrations: [m], target: 2 }));
      expect(e).toMatchObject({ code: "migration_failed", version: 1 });
      expect(e.message).not.toMatch(/boom|stack|\n/);
    }
  });
  it("bad inputs", () => {
    const codes = [null, [], "x", {}, { version: 0 }, { version: -1 }, { version: 1.5 }, { version: "1" }, { version: null }].map((i) => failure(migrateDashboard(i)).code);
    expect(codes).toEqual(["not_an_object", "not_an_object", "not_an_object", "missing_version", ...Array(5).fill("invalid_version")]);
  });
  it("never throws for hostile inputs", () => {
    const cyclic: Record<string, unknown> = { version: 1, title: "t", widgets: [] };
    cyclic["self"] = cyclic;
    const getter = Object.defineProperty({}, "version", { enumerable: true, get: () => { throw new Error("getter boom"); } });
    let deep: unknown[] = [];
    for (let i = 0; i < 100_000; i++) deep = [deep];
    for (const i of [undefined, Symbol("x"), () => 1, 10n, 0, cyclic, getter, deep, { version: 1, deep }])
      expect(typeof (migrateDashboard(i) as { ok: unknown }).ok).toBe("boolean");
  });
  it("programming errors throw", () => {
    expect(() => migrateDashboard(EXAMPLE, { migrations: [{ from: 1, to: 3, up: (d) => d }] })).toThrow(TypeError);
    const m = { from: 1, to: 2, up: (d: Record<string, unknown>) => d };
    expect(() => migrateDashboard(EXAMPLE, { migrations: [m, { ...m }] })).toThrow(TypeError);
  });
  it("shipped list", () => {
    expect(dashboardMigrations.map((m) => [m.from, m.to])).toEqual([[1, 2]]);
    expect(Object.isFrozen(dashboardMigrations)).toBe(true);
  });
});

describe("frozen fixtures", () => {
  const v1 = new URL("../fixtures/v1/", import.meta.url);
  const v2 = new URL("../fixtures/v2/", import.meta.url);
  const names = ["crm-overview.json", "empty.json", "all-components.json"];
  it("has the required files", () => {
    for (const dir of [v1, v2]) expect(readdirSync(dir).filter((f) => f.endsWith(".json"))).toEqual(expect.arrayContaining(names));
  });
  it.each(names)("%s of version 2 validates and needs no migration", (f) => {
    const doc = JSON.parse(readFileSync(new URL(f, v2), "utf8"));
    expect(validateDashboard(doc).ok).toBe(true);
    expect(migrateDashboard(doc)).toMatchObject({ ok: true, steps: 0 });
  });
  it.each(names)("%s of version 1 still reads: it migrates to a valid version 2", (f) => {
    const doc = JSON.parse(readFileSync(new URL(f, v1), "utf8"));
    const before = structuredClone(doc);
    const r = migrateDashboard(doc);
    expect(r).toMatchObject({ ok: true, from: 1, to: 2, steps: 1 });
    expect(doc).toEqual(before);
    if (r.ok) expect(validateDashboard(r.value).ok).toBe(true);
  });
  it("the migrated version 1 fixtures are the version 2 fixtures (except the props added by hand)", () => {
    const r = migrateDashboard(read("fixtures/v1/crm-overview.json"));
    expect(r.ok && r.value).toEqual(read("fixtures/v2/crm-overview.json"));
  });
  it("crm-overview passes with the schema", () => {
    expect(validateDashboard(read("fixtures/v2/crm-overview.json"), { schema: SCHEMA }).ok).toBe(true);
  });
  it("all-components covers the five components once", () => {
    const doc = read("fixtures/v2/all-components.json") as typeof EXAMPLE;
    expect(doc.widgets.map((w) => w.component).sort()).toEqual(["BarChart", "DataTable", "Filter", "KpiCard", "LineChart"]);
    expect(doc.widgets.find((w) => w.component === "Filter")?.layout.row).toBe(0);
  });
  it("empty is the specified document", () => {
    expect(read("fixtures/v2/empty.json")).toEqual({ version: 2, title: "Empty", widgets: [] });
    expect(read("fixtures/v1/empty.json")).toEqual({ version: 1, title: "Empty", widgets: [] });
    expect(clone(EXAMPLE).widgets).toHaveLength(4);
  });
});

type W = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const q = (measures: unknown[], dimensions: unknown[], extra: Record<string, unknown> = {}) => ({
  source: "crm", table: "leads", measures, dimensions, filters: [], orderBy: [], limit: 20, ...extra,
});
const widget = (component: string, props: unknown, query: unknown, extra: Record<string, unknown> = {}): W => ({
  id: "w1", component, props, query, layout: { col: 0, row: 0, w: 6, h: 4 }, confidence: 0.5, ...extra,
});
const migrated = (...widgets: W[]): W[] => {
  const r = migrateDashboard({ version: 1, title: "t", widgets });
  if (!r.ok) throw new Error(r.error.code);
  expect(validateDashboard(r.value).ok, JSON.stringify(validateDashboard(r.value))).toBe(true);
  return r.value["widgets"] as W[];
};
const n = (alias: string) => ({ agg: "count", alias });

describe("migration 1 to 2: bar charts", () => {
  it("a bar chart over a time dimension becomes a line chart with the same query", () => {
    const query = q([n("a")], [{ field: "created_at", bucket: "month", alias: "month" }], { orderBy: [{ by: "month", dir: "asc" }] });
    const [w] = migrated(widget("BarChart", { title: "T", yFormat: "number", showLegend: true, variant: "stacked" }, query));
    expect(w).toMatchObject({ component: "LineChart", props: { title: "T", yFormat: "number" }, query });
    expect(Object.keys(w!["props"])).toEqual(["title", "yFormat"]);
  });
  it("several measures keep the first and drop the orderBy of the others", () => {
    const query = q([n("a"), n("b")], [{ field: "stage", alias: "stage" }], { orderBy: [{ by: "b", dir: "desc" }, { by: "stage", dir: "asc" }] });
    const [w] = migrated(widget("BarChart", { title: "T", variant: "horizontal" }, query));
    expect(w).toMatchObject({ component: "BarChart", props: { title: "T" } });
    expect(w!["query"].measures).toEqual([n("a")]);
    expect(w!["query"].orderBy).toEqual([{ by: "stage", dir: "asc" }]);
  });
  it("variant and showLegend are dropped; a bar chart that fits is unchanged otherwise", () => {
    const query = q([n("a")], [{ field: "stage", alias: "stage" }]);
    const [w] = migrated(widget("BarChart", { yFormat: "percent", showLegend: false, variant: "default" }, query));
    expect(w).toMatchObject({ component: "BarChart", props: { yFormat: "percent" }, query });
    expect(w!["props"]).toEqual({ yFormat: "percent" });
  });
  it("a limit above 50 is cut to 50", () => {
    const [w] = migrated(widget("BarChart", {}, q([n("a")], [{ field: "stage", alias: "stage" }], { limit: 500 })));
    expect(w!["query"].limit).toBe(50);
  });
  it("a pinned path of a dropped prop is dropped, other pins stay", () => {
    const query = q([n("a")], [{ field: "stage", alias: "stage" }], { orderBy: [{ by: "a", dir: "desc" }] });
    const [w] = migrated(widget("BarChart", { title: "T", variant: "stacked" }, query, { pinned: ["/props/variant", "/props/title", "/query/orderBy"] }));
    expect(w!["pinned"]).toEqual(["/props/title", "/query/orderBy"]);
    const [only] = migrated(widget("BarChart", { variant: "stacked" }, query, { pinned: ["/props/variant"] }));
    expect(only).not.toHaveProperty("pinned");
  });
});

describe("migration 1 to 2: data tables", () => {
  const dims = [{ field: "name", alias: "name" }, { field: "created_at", bucket: "day", alias: "created" }];
  it("aliases become columns with a type, a label and a priority", () => {
    const [w] = migrated(widget("DataTable", { columns: ["country", "total_mrr"], pageSize: 25 }, q([{ agg: "sum", field: "mrr", alias: "total_mrr" }], [{ field: "country", alias: "country" }])));
    expect(w!["props"]).toEqual({
      columns: [
        { field: "country", label: "Country", type: "text", priority: 1 },
        { field: "total_mrr", label: "Total mrr", type: "number", priority: 1 },
      ],
    });
  });
  it("without columns every measure then every dimension is a column; a bucket is a date", () => {
    const [w] = migrated(widget("DataTable", { title: "T", variant: "compact" }, q([n("cnt")], dims)));
    expect(w!["props"]).toMatchObject({ title: "T", variant: "compact" });
    expect(w!["props"].columns.map((c: W) => [c["field"], c["type"]])).toEqual([["cnt", "number"], ["name", "text"], ["created", "date"]]);
  });
  it("ten columns leave eight with priorities 1, 1, 1, 2, 2, 3, 3, 3", () => {
    const aliases = Array.from({ length: 10 }, (_, i) => `m${i}`);
    const [w] = migrated(widget("DataTable", { columns: aliases }, q(aliases.map(n), [])));
    expect(w!["props"].columns).toHaveLength(8);
    expect(w!["props"].columns.map((c: W) => c["priority"])).toEqual([1, 1, 1, 2, 2, 3, 3, 3]);
  });
  it("a label is cut to 24 characters", () => {
    const alias = "a_very_long_alias_that_goes_on_and_on";
    const [w] = migrated(widget("DataTable", { columns: [alias] }, q([n(alias)], [])));
    expect(w!["props"].columns[0].label).toBe("A very long alias that g");
  });
  it("sort is the first orderBy entry on a kept column; pageSize is dropped", () => {
    const query = q([n("cnt")], dims, { orderBy: [{ by: "created", dir: "desc" }, { by: "cnt", dir: "asc" }] });
    const [w] = migrated(widget("DataTable", { columns: ["name", "cnt"], pageSize: 10 }, query));
    expect(w!["props"].sort).toEqual({ field: "cnt", direction: "asc" });
    expect(w!["props"]).not.toHaveProperty("pageSize");
  });
  it("never invents a delta, a threshold or a polarity", () => {
    const [w] = migrated(widget("DataTable", {}, q([n("a"), n("b")], dims)));
    expect(JSON.stringify(w)).not.toMatch(/delta|threshold|polarity|previous/);
  });
  it("other components and the title are untouched", () => {
    const kpi = widget("KpiCard", { title: "K" }, q([n("a")], []), { id: "k", layout: { col: 0, row: 0, w: 3, h: 2 } });
    const out = migrated(kpi);
    expect(out[0]).toEqual(kpi);
  });
});
