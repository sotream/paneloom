import { describe, expect, it } from "vitest";
import { readDocument, layoutSummary } from "../src/api/store.js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const D = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../catalog/fixtures/v2/crm-overview.json"), "utf8")) as unknown;

describe("the layout the dashboards list carries", () => {
  it("has the position, size and component of each widget and the count, and nothing else", () => {
    const doc = readDocument(D);
    const s = layoutSummary(doc);
    expect(s.widgetCount).toBe(doc.widgets.length);
    expect(s.layout).toHaveLength(doc.widgets.length);
    expect(s.layout[0]).toEqual({ x: doc.widgets[0]!.layout.col, y: doc.widgets[0]!.layout.row, w: doc.widgets[0]!.layout.w, h: doc.widgets[0]!.layout.h, type: doc.widgets[0]!.component });
    for (const e of s.layout) expect(Object.keys(e).sort()).toEqual(["h", "type", "w", "x", "y"]);
    // no title, query or data leaves with it
    expect(JSON.stringify(s)).not.toContain(doc.title);
    expect(JSON.stringify(s)).not.toContain("measures");
  });
});
