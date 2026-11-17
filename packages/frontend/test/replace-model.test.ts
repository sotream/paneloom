import { describe, expect, it } from "vitest";
import { affectedRows, dashboardsSentence, newFileLine } from "../src/replace-model.js";
import type { ReplacePreview } from "../src/types.js";

const preview = (o: Partial<ReplacePreview> = {}): ReplacePreview => ({
  rows: 1200,
  previousRows: 10,
  columns: { kept: ["a", "b", "c", "d", "e", "f"], retyped: [{ name: "status", from: "number", to: "text" }], added: ["g"], removed: [] },
  dashboards: [],
  affected: 0,
  ...o,
});

describe("the confirm text", () => {
  it("counts the dashboards: none, one, two, many", () => {
    expect(dashboardsSentence(0)).toBe("No dashboard uses this source yet.");
    expect(dashboardsSentence(1)).toBe("The dashboard on this source will read the new file. Widgets keep working if the columns they use have the same names.");
    expect(dashboardsSentence(2)).toMatch(/^Both dashboards on this source will read the new file\. Widgets keep/);
    expect(dashboardsSentence(5)).toMatch(/^All 5 dashboards on this source will read the new file\. Widgets keep/);
  });

  it("brackets only the non-zero column counts", () => {
    expect(newFileLine(preview())).toBe("The new file has 1200 rows and 8 columns (1 new, 1 with another type).");
    expect(newFileLine(preview({ columns: { kept: ["a"], retyped: [], added: [], removed: [] } }))).toBe("The new file has 1200 rows and 1 columns.");
  });

  it("groups the affected widgets by dashboard, names the new type, and caps at 100 with an exact rest", () => {
    const w = (id: string, name: string, problem: "missing" | "type_changed") => ({ id, title: `W${id}`, columns: [{ name, problem }] });
    const p = preview({
      affected: 2,
      dashboards: [
        { id: "d1", title: "Shop sales", widgets: [w("1", "amount", "missing"), w("2", "status", "type_changed")] },
        { id: "d2", title: "Clean", widgets: [] },
      ],
    });
    expect(affectedRows(p)).toEqual({
      groups: [{ id: "d1", title: "Shop sales", rows: [{ id: "1", text: "W1: amount is missing" }, { id: "2", text: "W2: status is now text" }] }],
      more: 0,
    });
    const many = preview({ affected: 130, dashboards: [{ id: "d", title: "T", widgets: Array.from({ length: 130 }, (_, i) => w(String(i), "x", "missing")) }] });
    const r = affectedRows(many);
    expect(r.groups[0]?.rows).toHaveLength(100);
    expect(r.more).toBe(30);
  });
});
