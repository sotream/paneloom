import { describe, expect, it } from "vitest";
import { closed } from "../src/api/close.js";

const w = (id: string, row: number, h = 1) => ({ id, layout: { col: 0, row, w: 3, h } });

describe("a version saved from a model answer has no empty row", () => {
  it("closes a gap, also beside untouched widgets, and keeps order, col, w, h", () => {
    const d = closed({ title: "t", widgets: [w("a", 0), w("b", 3, 2), w("c", 6)] });
    expect(d.widgets.map((x) => x.layout.row)).toEqual([0, 1, 3]);
    expect(d.widgets.map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(d.title).toBe("t");
  });
  it("returns equal layouts when there is no gap", () => {
    const widgets = [w("a", 0), w("b", 1)];
    expect(closed({ widgets }).widgets).toEqual(widgets);
  });
});
