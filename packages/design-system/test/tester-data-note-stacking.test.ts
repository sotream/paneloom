import { describe, expect, it } from "vitest";
import * as ds from "../src/index.js";

/*
 * Black-box tests of openspec/changes/data-note-stacking (#1106), from its specs only (data-note, bar-chart).
 * it.fails until data-note-stacking is merged: noteStackHeight, NOTE_STEP and the third parameter of visibleBarCount are new.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const d = ds as Any;
const bars = (h: number, total: number, notes?: number): number => (notes === undefined ? d.visibleBarCount(h, total) : d.visibleBarCount(h, total, notes));

describe("noteStackHeight (data-note: The height of a note block)", () => {
  it.fails("NOTE_STEP is 20", () => {
    expect(d.NOTE_STEP).toBe(20);
  });
  it.fails("0, 1, 2, 3 notes: 0, 28, 48, 68", () => {
    expect([0, 1, 2, 3].map((n) => d.noteStackHeight(n))).toEqual([0, 28, 48, 68]);
  });
  it.fails("-1, 1.5 and NaN: 0", () => {
    expect([-1, 1.5, Number.NaN].map((n) => d.noteStackHeight(n))).toEqual([0, 0, 0]);
  });
  it.fails("Infinity is not a finite integer: 0", () => {
    expect(d.noteStackHeight(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("visibleBarCount (bar-chart: Bars that fit)", () => {
  it("BAR_ROW_HEIGHT 28 and BAR_NOTE_HEIGHT 36 stay", () => {
    expect([d.BAR_ROW_HEIGHT, d.BAR_NOTE_HEIGHT]).toEqual([28, 36]);
  });
  it("everything fits: (252, 9) 9 and (250, 8) 8", () => {
    expect([bars(252, 9), bars(250, 8)]).toEqual([9, 8]);
  });
  it("one note (default): (252,12) 7, (250,12) 7, (250,9) 7, (162,6) 4", () => {
    expect([bars(252, 12), bars(250, 12), bars(250, 9), bars(162, 6)]).toEqual([7, 7, 7, 4]);
  });
  it("one note given explicitly equals the default", () => {
    expect([bars(252, 12, 1), bars(250, 12, 1), bars(250, 9, 1), bars(162, 6, 1)]).toEqual([7, 7, 7, 4]);
  });
  it("two notes: (252,12,2) is 7 (room 56, floor(196/28))", () => {
    expect(bars(252, 12, 2)).toBe(7);
  });
  it.fails("two notes: (250,12,2) is 6 (floor(194/28))", () => {
    expect(bars(250, 12, 2)).toBe(6);
  });
  it.fails("three notes: (252,12,3) is 6 (room 76, floor(176/28))", () => {
    expect(bars(252, 12, 3)).toBe(6);
  });
  it.fails("two notes: (162,6,2) is 3 (floor(106/28))", () => {
    expect(bars(162, 6, 2)).toBe(3);
  });
  it("everything fits needs no notes, whatever their number", () => {
    expect([bars(252, 9, 2), bars(252, 9, 3)]).toEqual([9, 9]);
  });
  it("nothing usable: 30, -10 and NaN give 0", () => {
    expect([bars(30, 5), bars(-10, 5), bars(Number.NaN, 5), bars(30, 5, 2), bars(Number.NaN, 5, 3)]).toEqual([0, 0, 0, 0, 0]);
  });
  it("never above total", () => {
    expect(bars(10_000, 3, 2)).toBe(3);
  });
});
