import { describe, expect, it } from "vitest";
import { affectedRows, fileLine, introSentence, keepSentence, reasonOf, stopTitle } from "../src/replace-model.js";
import type { ReplacePreview } from "../src/types.js";

const preview = (o: Partial<ReplacePreview> = {}): ReplacePreview => ({
  rows: 4112,
  previousRows: 3808,
  columns: { kept: ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m"], retyped: [{ name: "status", from: "number", to: "text" }], added: [], removed: ["old"] },
  dashboards: [],
  affected: 0,
  ...o,
});

describe("the texts of the replace flow", () => {
  it("counts the dashboards: none, one, two, many", () => {
    expect(keepSentence(0)).toBe("No dashboard uses this source yet.");
    expect(keepSentence(1)).toBe("The dashboard on this source will keep working.");
    expect(keepSentence(2)).toBe("Both dashboards on this source will keep working.");
    expect(keepSentence(5)).toBe("All 5 dashboards on this source will keep working.");
    expect(introSentence(0)).toBe("Upload a newer version of this data.");
    expect(introSentence(3)).toMatch(/^Upload a newer version of this data\. The dashboards, alerts and reports stay/);
  });

  it("writes '(now …)' only for a number that changes, grouped, singular for 1", () => {
    expect(fileLine(preview())).toBe("4,112 rows (now 3,808) · 14 columns (now 15)");
    expect(fileLine(preview({ rows: 1, previousRows: 1, columns: { kept: ["a"], retyped: [], added: [], removed: [] } }))).toBe("1 row · 1 column");
    expect(stopTitle(1)).toBe("1 widget will stop working");
    expect(stopTitle(130)).toBe("130 widgets will stop working");
  });

  it("gives the reason: a missing column, a changed type in words, several joined by '; '", () => {
    const retyped = [
      { name: "amount", from: "number", to: "text" },
      { name: "paid", from: "text", to: "boolean" },
      { name: "d", from: "timestamp", to: "date" },
    ];
    expect(reasonOf([{ name: "x", problem: "missing" }], retyped)).toBe("No “x” column");
    expect(reasonOf([{ name: "amount", problem: "type_changed" }], retyped)).toBe("“amount” is text in the new file, it was a number");
    expect(reasonOf([{ name: "paid", problem: "type_changed" }], retyped)).toBe("“paid” is a yes/no value in the new file, it was text");
    expect(reasonOf([{ name: "d", problem: "type_changed" }, { name: "x", problem: "missing" }], retyped)).toBe("“d” is a date in the new file, it was a timestamp; No “x” column");
  });

  it("groups the affected widgets by dashboard with their type, and caps at 100 with an exact rest", () => {
    const w = (id: string, name: string) => ({ id, title: `W${id}`, type: "KpiCard", columns: [{ name, problem: "missing" as const }] });
    const p = preview({ affected: 2, dashboards: [{ id: "d1", title: "Shop sales", widgets: [w("1", "a"), w("2", "b")] }, { id: "d2", title: "Clean", widgets: [] }] });
    expect(affectedRows(p)).toEqual({
      groups: [{ id: "d1", title: "Shop sales", rows: [{ id: "1", type: "KpiCard", title: "W1", reason: "No “a” column" }, { id: "2", type: "KpiCard", title: "W2", reason: "No “b” column" }] }],
      more: 0,
    });
    const many = preview({ affected: 130, dashboards: [{ id: "d", title: "T", widgets: Array.from({ length: 130 }, (_, i) => w(String(i), "x")) }] });
    const r = affectedRows(many);
    expect(r.groups[0]?.rows).toHaveLength(100);
    expect(r.more).toBe(30);
  });
});
