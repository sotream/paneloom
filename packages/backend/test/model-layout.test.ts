import { describe, expect, it } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { laidOut } from "../src/api/model-layout.js";

const q = { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 50 };
const kpi = (id: string, row: number, col = 0, w = 3) => ({ id, component: "KpiCard", props: { title: id }, query: q, layout: { col, row, w, h: 2 }, confidence: 0.9 });
const doc = (widgets: unknown[]) => ({ version: 2, title: "t", widgets }) as unknown as Dashboard;
const at = (d: Dashboard) => d.widgets.map((x) => [x.id, x.layout.col, x.layout.row, x.layout.w, x.layout.h]);

describe("a version saved from a model answer is laid out in rows", () => {
  it("a first answer: a gap closes, the sizes are the defaults, the order stays", () => {
    const d = laidOut(doc([kpi("a", 0, 0, 5), kpi("b", 3)]));
    expect(at(d)).toEqual([["a", 0, 0, 12, 2], ["b", 0, 2, 12, 2]]);
    expect(d.title).toBe("t");
  });
  it("a later answer keeps the stored rows; a Filter-only dashboard counts as new", () => {
    const stored = doc([kpi("a", 0, 0, 4), kpi("b", 0, 4, 8)]);
    expect(at(laidOut(doc([kpi("a", 0, 0, 4), kpi("b", 0, 4, 8)]), stored))).toEqual(at(stored));
    expect(at(laidOut(doc([kpi("a", 0, 0, 4), kpi("b", 0, 4, 8)]), doc([])))).toEqual([["a", 0, 0, 6, 2], ["b", 6, 0, 6, 2]]);
  });
});
