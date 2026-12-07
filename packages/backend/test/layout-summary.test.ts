import { describe, expect, it } from "vitest";
import { readDocument, layoutSummary } from "../src/api/store.js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const D = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../catalog/fixtures/v2/crm-overview.json"), "utf8")) as unknown;

describe("the layout the dashboards list carries", () => {
  it("has the position, size and component of each widget and the count, and the widget's own title, and nothing else", () => {
    const doc = readDocument(D);
    const s = layoutSummary(doc);
    expect(s.widgetCount).toBe(doc.widgets.length);
    expect(s.layout).toHaveLength(doc.widgets.length);
    const p0 = doc.widgets[0]!.props as { title?: string; label?: string };
    const own = p0.title || p0.label;
    expect(s.layout[0]).toEqual({ x: doc.widgets[0]!.layout.col, y: doc.widgets[0]!.layout.row, w: doc.widgets[0]!.layout.w, h: doc.widgets[0]!.layout.h, type: doc.widgets[0]!.component, ...(own ? { title: own } : {}) });
    for (const e of s.layout) expect(Object.keys(e).sort()).toEqual(e.title === undefined ? ["h", "type", "w", "x", "y"] : ["h", "title", "type", "w", "x", "y"]);
    // the dashboard title, query and data do not leave with it
    expect(JSON.stringify(s)).not.toContain(doc.title);
    expect(JSON.stringify(s)).not.toContain("measures");
  });

  it("takes a Filter's label, and leaves the key out with no title or label", () => {
    const w = (component: string, props: object, i: number) => ({ id: `w${i}`, component, props, layout: { col: 0, row: i, w: 3, h: 2 } });
    const doc = { ...readDocument(D), widgets: [w("KpiCard", { title: "Revenue" }, 0), w("Filter", { label: "Region" }, 1), w("DataTable", {}, 2), w("KpiCard", { title: "" }, 3)] } as never;
    expect(layoutSummary(doc).layout.map((e) => e.title)).toEqual(["Revenue", "Region", undefined, undefined]);
    expect("title" in layoutSummary(doc).layout[2]!).toBe(false);
  });
});
