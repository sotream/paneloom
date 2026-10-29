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
    expect(DASHBOARD_VERSION).toBe(1);
    expect(EXAMPLE.version).toBe(DASHBOARD_VERSION);
  });
  it("already current", () => {
    expect(migrateDashboard(EXAMPLE)).toEqual({ ok: true, value: EXAMPLE, from: 1, to: 1, steps: 0 });
  });
  it("newer than known", () => {
    expect(failure(migrateDashboard({ ...base(), version: 2 }))).toMatchObject({ code: "unsupported_version", version: 2 });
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
    expect(dashboardMigrations).toEqual([]);
    expect(Object.isFrozen(dashboardMigrations)).toBe(true);
  });
});

describe("frozen fixtures", () => {
  const dir = new URL("../fixtures/v1/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
  it("has the required files", () => {
    expect(files).toEqual(expect.arrayContaining(["crm-overview.json", "empty.json", "all-components.json"]));
  });
  it.each(files)("%s validates and survives migration", (f) => {
    const doc = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
    expect(validateDashboard(doc).ok).toBe(true);
    expect(migrateDashboard(doc)).toMatchObject({ ok: true, steps: 0 });
  });
  it("crm-overview passes with the schema", () => {
    expect(validateDashboard(read("fixtures/v1/crm-overview.json"), { schema: SCHEMA }).ok).toBe(true);
  });
  it("all-components covers the five components once", () => {
    const doc = read("fixtures/v1/all-components.json") as typeof EXAMPLE;
    expect(doc.widgets.map((w) => w.component).sort()).toEqual(["BarChart", "DataTable", "Filter", "KpiCard", "LineChart"]);
    expect(doc.widgets.find((w) => w.component === "Filter")?.layout.row).toBe(0);
  });
  it("empty is the specified document", () => {
    expect(read("fixtures/v1/empty.json")).toEqual({ version: 1, title: "Empty", widgets: [] });
    expect(clone(EXAMPLE).widgets).toHaveLength(4);
  });
});
