import { describe, expect, it } from "vitest";
import { catalog, validateDashboard, validateWidget, type ValidationIssue } from "../src/index.js";
import { EXAMPLE, SCHEMA, clone, mutate } from "./helpers.js";

const kpi = (pinned: unknown) => mutate(["/widgets/0/pinned", pinned]);
const found = (doc: unknown): [string, string][] => {
  const r = validateDashboard(doc, { schema: SCHEMA });
  return r.ok ? [] : r.errors.map((e: ValidationIssue) => [e.code, e.path]);
};

describe("pinned", () => {
  it("a valid pin", () => {
    expect(validateDashboard(kpi(["/props/polarity", "/props/title"]), { schema: SCHEMA }).ok).toBe(true);
    const w = clone(EXAMPLE.widgets[0]!) as unknown as Record<string, unknown>;
    w["pinned"] = ["/props/polarity"];
    expect(validateWidget(w, { schema: SCHEMA }).ok).toBe(true);
  });
  it("an empty list is valid; a dashboard without pinned stays valid at version 1", () => {
    expect(validateDashboard(kpi([]), { schema: SCHEMA }).ok).toBe(true);
    const r = validateDashboard(EXAMPLE, { schema: SCHEMA });
    expect(r.ok && r.value.version).toBe(1);
    expect(r.ok && "pinned" in r.value.widgets[0]!).toBe(false);
  });
  it("the sort order can be pinned", () => {
    expect(validateDashboard(kpi(["/query/orderBy"]), { schema: SCHEMA }).ok).toBe(true);
  });
  it("a pin the component cannot have names /pinned/<index>", () => {
    const line = EXAMPLE.widgets.findIndex((w) => w.component === "LineChart");
    const doc = mutate([`/widgets/${line}/pinned`, ["/props/title", "/props/polarity"]]);
    expect(found(doc)).toEqual([["invalid_value", `/widgets/${line}/pinned/1`]]);
    const w = clone(EXAMPLE.widgets[line]!) as unknown as Record<string, unknown>;
    w["pinned"] = ["/props/polarity"];
    const r = validateWidget(w);
    expect(!r.ok && r.errors.map((e) => e.path)).toEqual(["/pinned/0"]);
  });
  it("every prop of a component can be pinned, derived from its props", () => {
    const doc = kpi(Object.keys(catalog.KpiCard.props.shape).map((k) => `/props/${k}`));
    expect(validateDashboard(doc, { schema: SCHEMA }).ok).toBe(true);
  });
  it("outside the closed set", () => {
    for (const p of ["/layout", "/query/measures", "/query/orderBy/0", "/id", "/component", "props/title", "/props/", "/props/a/b", "/pinned"])
      expect(found(kpi([p])), p).toEqual([["invalid_value", "/widgets/0/pinned/0"]]);
  });
  it("duplicates and a ninth entry", () => {
    expect(found(kpi(["/props/title", "/props/title"]))).toEqual([["duplicate_value", "/widgets/0/pinned/1"]]);
    const nine = ["title", "format", "unit", "decimals", "variant", "polarity", "a", "b", "c"].map((k) => `/props/${k}`);
    expect(found(kpi(nine))).toContainEqual(["too_big", "/widgets/0/pinned"]);
  });
  it("not a list", () => {
    expect(found(kpi({ a: 1 }))).toEqual([["invalid_type", "/widgets/0/pinned"]]);
    expect(found(kpi([3]))).toEqual([["invalid_type", "/widgets/0/pinned/0"]]);
  });
});
