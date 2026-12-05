import { describe, expect, it } from "vitest";
import { closeEmptyRows, validateDashboard, type Widget } from "../src/index.js";
import { EXAMPLE, clone } from "./helpers.js";

const at = (ids: string[], spans: [number, number][]) => ids.map((id, i) => ({ ...clone(EXAMPLE.widgets[0]!), id, layout: { col: 0, row: spans[i]![0], w: 3, h: spans[i]![1] } }));
const rows = (ws: Widget[]) => ws.map((w) => w.layout.row);

describe("closeEmptyRows", () => {
  it("closes the rows of a removed table", () => {
    expect(rows(closeEmptyRows(at(["a", "b", "c"], [[0, 1], [1, 2], [5, 1]])))).toEqual([0, 1, 3]);
  });
  it("a Filter alone in row 0 closes; order and col/w/h are kept", () => {
    const ws = at(["a", "b"], [[1, 1], [2, 2]]).map((w, i) => ({ ...w, layout: { ...w.layout, col: i * 4 } }));
    const out = closeEmptyRows(ws);
    expect(rows(out)).toEqual([0, 1]);
    expect(out.map((w) => [w.id, w.layout.col, w.layout.w, w.layout.h])).toEqual(ws.map((w) => [w.id, w.layout.col, w.layout.w, w.layout.h]));
  });
  it("a space beside a remaining widget stays", () => {
    const ws = at(["a", "b", "c"], [[0, 1], [0, 3], [3, 1]]);
    ws[1]!.layout.col = 6;
    expect(rows(closeEmptyRows(ws))).toEqual([0, 0, 3]);
  });
  it("old gap and removal gap both close", () => {
    expect(rows(closeEmptyRows(at(["a", "b", "c"], [[0, 1], [3, 2], [7, 1]])))).toEqual([0, 1, 3]);
  });
  it("no empty row returns equal layouts; empty input is fine", () => {
    const ws = at(["a", "b"], [[0, 2], [2, 1]]);
    expect(closeEmptyRows(ws)).toEqual(ws);
    expect(closeEmptyRows([])).toEqual([]);
  });
  it("result passes validateDashboard", () => {
    const ws = clone(EXAMPLE.widgets).map((w) => ({ ...w, layout: { ...w.layout, row: w.layout.row + 7 } }));
    const out = closeEmptyRows(ws);
    expect(validateDashboard({ ...EXAMPLE, widgets: out }).ok).toBe(true);
    expect(Math.min(...rows(out))).toBe(0);
  });
});
