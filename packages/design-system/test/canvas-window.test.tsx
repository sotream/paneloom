// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DataTable, columnWidths, measureColumns, type TableColumn } from "../src/index.js";
import { OVERSCAN, windowRange } from "../src/row-window.js";

afterEach(cleanup);

const columns: TableColumn[] = [
  { field: "name", label: "Name", type: "text", priority: 1 },
  { field: "n", label: "MRR, $", type: "number", priority: 1 },
  { field: "d", label: "Change", type: "delta", priority: 2 },
];
const make = (count: number) => ({ length: count, row: (i: number) => ({ name: `row ${i}`, n: String(i), d: { current: 2, previous: 1 } }) });
const dataRows = (container: HTMLElement) => Array.from(container.querySelectorAll("tbody tr:not([aria-hidden])"));

/** jsdom has no layout: give the scroll area a height and a scroll position, then tell the table. */
function scrollTo(region: HTMLElement, top: number, height = 282) {
  Object.defineProperty(region, "clientHeight", { configurable: true, value: height });
  Object.defineProperty(region, "scrollHeight", { configurable: true, value: 32 + 32 * 10_000 });
  region.scrollTop = top;
  fireEvent.scroll(region);
}

describe("measureColumns and canvas widths", () => {
  it("counts the longest value of EVERY row, the delta text, and the clamp 72..280", () => {
    const rows = Array.from({ length: 9_001 }, (_, i) => ({ name: i === 9_000 ? "x".repeat(60) : "ab", n: "5", d: { current: 1, previous: 1 } }));
    const m = measureColumns(columns, rows);
    expect(m).toEqual({ name: 60, n: 1, d: 6 });
    expect(columnWidths(columns, [], Number.NaN, m).widths).toEqual([280, 78, 78]);
    expect(measureColumns(columns, [{ name: "a", n: "1", d: { current: 1, previous: null } }]).d).toBe(13);
  });

  it("the header counts with its arrow: 7 h + 20, plus 16", () => {
    expect(columnWidths([{ ...columns[1]!, label: "Customer lifetime value" }], [], Number.NaN, { n: 3 }).widths).toEqual([7 * 23 + 20 + 16]);
    expect(columnWidths([columns[1]!], [], Number.NaN, { n: 5 }).widths).toEqual([78]);
  });

  it("is not stretched, and hides by priority by the canvas widths", () => {
    const m = { name: 10, n: 5, d: 6 };
    expect(columnWidths(columns, [], 5000, m).widths).toEqual([86, 78, 78]);
    expect(columnWidths(columns, [], 200, m).hidden).toBe(1);
  });
});

describe("windowRange", () => {
  it("first and last row with the overscan, 40 rows without a height", () => {
    expect(windowRange(10_000, 5_000, 282)).toEqual({ start: 5_000 - OVERSCAN, end: 5_000 + 9 + OVERSCAN });
    expect(windowRange(10_000, 0, null)).toEqual({ start: 0, end: 40 });
    expect(windowRange(12, 0, 282)).toEqual({ start: 0, end: 12 });
    expect(windowRange(10_000, 9_990, 282).end).toBe(10_000);
  });
});

describe("a canvas table is windowed", () => {
  it("draws 12 rows as 12, and 10,000 rows as at most 60, with the scroll height held by spacers", () => {
    const small = render(<DataTable columns={columns} rows={make(12)} summary="12 rows" scrollLabel="T table" width={2000} />);
    expect(dataRows(small.container)).toHaveLength(12);
    small.unmount();
    const { container } = render(<DataTable columns={columns} rows={make(10_000)} summary="10,000 rows" scrollLabel="T table" width={2000} />);
    expect(dataRows(container).length).toBeLessThanOrEqual(60);
    expect(dataRows(container)[0]?.textContent).toContain("row 0");
    scrollTo(screen.getByRole("region", { name: "T table" }), 5_000 * 32);
    const drawn = dataRows(container);
    expect(drawn.length).toBeLessThanOrEqual(60);
    expect(drawn[0]?.textContent).toContain("row 4992");
    const spacers = Array.from(container.querySelectorAll("tr[aria-hidden='true']"));
    expect(spacers).toHaveLength(2);
    const [top, bottom] = spacers.map((s) => parseInt((s.firstElementChild as HTMLElement).style.height));
    expect(top! + bottom! + drawn.length * 32).toBe(10_000 * 32);
  });

  it("aria-rowcount, aria-rowindex (header 1, row i + 2), also after a scroll and a sort", () => {
    const { container, rerender } = render(<DataTable columns={columns} rows={make(10_000)} summary="s" scrollLabel="T table" width={2000} />);
    expect(container.querySelector("table")?.getAttribute("aria-rowcount")).toBe("10001");
    expect(container.querySelector("thead tr")?.getAttribute("aria-rowindex")).toBe("1");
    expect(dataRows(container)[0]?.getAttribute("aria-rowindex")).toBe("2");
    scrollTo(screen.getByRole("region", { name: "T table" }), 4_999 * 32);
    expect(dataRows(container).find((r) => r.textContent?.includes("row 4999"))?.getAttribute("aria-rowindex")).toBe("5001");
    rerender(<DataTable columns={columns} rows={make(10_000)} sort={{ field: "n", direction: "asc" }} summary="s" scrollLabel="T table" width={2000} />);
    expect(container.querySelector("table")?.getAttribute("aria-rowcount")).toBe("10001");
    expect(screen.getByRole("columnheader", { name: /MRR/ }).getAttribute("aria-sort")).toBe("ascending");
  });

  it("keys: arrows by a row, PgDn by the rows in view less one, Home, End to the last row; other targets and modifiers left alone", () => {
    const { container } = render(<DataTable columns={columns} rows={make(10_000)} summary="s" scrollLabel="T table" width={2000} />);
    const region = screen.getByRole("region", { name: "T table" });
    scrollTo(region, 0);
    expect(fireEvent.keyDown(region, { key: "ArrowDown" })).toBe(false);
    expect(region.scrollTop).toBe(32);
    fireEvent.keyDown(region, { key: "PageDown" });
    expect(region.scrollTop).toBe(32 + 6 * 32); // (282 - 32) / 32 = 7 rows in view, less one
    fireEvent.keyDown(region, { key: "ArrowUp" });
    expect(region.scrollTop).toBe(6 * 32);
    fireEvent.keyDown(region, { key: "PageUp" });
    expect(region.scrollTop).toBe(0);
    fireEvent.keyDown(region, { key: "End" });
    expect(region.scrollTop).toBe(32 + 32 * 10_000 - 282);
    fireEvent.scroll(region);
    expect(dataRows(container).at(-1)?.getAttribute("aria-rowindex")).toBe("10001");
    fireEvent.keyDown(region, { key: "Home" });
    expect(region.scrollTop).toBe(0);
    expect(fireEvent.keyDown(region, { key: "End", ctrlKey: true })).toBe(true);
    expect(region.scrollTop).toBe(0);
    expect(fireEvent.keyDown(screen.getAllByRole("button")[0]!, { key: "ArrowDown" })).toBe(true);
  });

  it("a click on a header goes to the top; the widths do not change with a sort or a scroll; no Show all", () => {
    const widths = (c: HTMLElement) => Array.from(c.querySelectorAll("col")).map((x) => (x as HTMLElement).style.width);
    const rows = { length: 10_000, row: (i: number) => ({ name: i === 9_000 ? "x".repeat(60) : "ab", n: "1", d: null }) };
    const measure = measureColumns(columns, rows);
    const { container } = render(<DataTable columns={columns} rows={rows} measure={measure} summary="s" scrollLabel="T table" width={2000} />);
    const before = widths(container);
    expect(before[0]).toBe("280px");
    const region = screen.getByRole("region", { name: "T table" });
    scrollTo(region, 5_000 * 32);
    expect(widths(container)).toEqual(before);
    fireEvent.click(screen.getByRole("button", { name: /MRR/ }));
    expect(region.scrollTop).toBe(0);
    expect(widths(container)).toEqual(before);
    expect(screen.queryByText("Show all")).toBeNull();
  });
});

describe("the fit uses the scroll view's content box", () => {
  const two: TableColumn[] = [
    { field: "a", label: "Name", type: "text", priority: 1 },
    { field: "b", label: "Other", type: "text", priority: 2 },
  ];
  const widthOf = (w: number) => {
    const desc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get() { return (this as HTMLElement).getAttribute("role") === "region" ? w : 0; } });
    try {
      render(<DataTable columns={two} rows={[{ a: "x", b: "y" }]} summary="1 row" scrollLabel="B table" />);
      return screen.queryAllByRole("columnheader").length;
    } finally {
      if (desc) Object.defineProperty(HTMLElement.prototype, "clientWidth", desc);
      cleanup();
    }
  };
  it("a column that fits the content box stays; one pixel less hides the priority 2 column", () => {
    const need = 72 + 72; // two short columns
    expect(widthOf(need)).toBe(2);
    expect(widthOf(need - 1)).toBe(1);
  });
});
