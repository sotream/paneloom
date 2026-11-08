import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataTable, TOOLTIP_DELAY_MS, TableCell, TableHeaderCell, columnAlign, nextSort, sortRows, visibleColumns, visibleRowCount, type TableColumn } from "../src/index.js";
import { readStyle } from "./helpers.js";

const css = readStyle("data-table.css");
const rule = (selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`^${escaped} \\{`, "m").exec(css);
  expect(m, selector).not.toBeNull();
  const i = (m as RegExpExecArray).index;
  return css.slice(i, css.indexOf("}", i));
};
const inTable = (cell: React.ReactNode) => render(<table><tbody><tr>{cell}</tr></tbody></table>);

describe("visibleRowCount", () => {
  it("is floor((height - 32 - 8 - 28) / 32)", () => {
    expect(visibleRowCount(324)).toBe(8);
    expect(visibleRowCount(323)).toBe(7);
    expect(visibleRowCount(68)).toBe(0);
  });
  it("is never below 0", () => {
    expect(visibleRowCount(0)).toBe(0);
    expect(visibleRowCount(-50)).toBe(0);
    expect(visibleRowCount(Number.NaN)).toBe(0);
  });
});

describe("visibleColumns", () => {
  const col = (type: TableColumn["type"], priority: TableColumn["priority"], field = `${type}${priority}`) => ({ field, label: field, type, priority });
  const cols = [col("text", 1, "a"), col("number", 2, "b"), col("number", 3, "c"), col("date", 3, "d"), col("number", 1, "e")];

  it("keeps all columns that fit, in order", () => {
    const r = visibleColumns(cols, 10_000);
    expect(r.columns.map((c) => c.field)).toEqual(["a", "b", "c", "d", "e"]);
    expect(r.hidden).toBe(0);
  });
  it("drops priority 3 first (rightmost first), then 2, never 1", () => {
    // widths: a 200, b 100, c 100, d 96, e 100 = 596
    expect(visibleColumns(cols, 590).columns.map((c) => c.field)).toEqual(["a", "b", "c", "e"]);
    expect(visibleColumns(cols, 400).columns.map((c) => c.field)).toEqual(["a", "b", "e"]);
    expect(visibleColumns(cols, 380).columns.map((c) => c.field)).toEqual(["a", "e"]);
    const narrow = visibleColumns(cols, 10);
    expect(narrow.columns.map((c) => c.field)).toEqual(["a", "e"]);
    expect(narrow.hidden).toBe(3);
  });
  it("keeps at most 8 columns", () => {
    const many = Array.from({ length: 10 }, (_, i) => col("number", i < 5 ? 1 : 2, `c${i}`));
    const r = visibleColumns(many, 10_000);
    expect(r.columns).toHaveLength(8);
    expect(r.columns.map((c) => c.field)).toEqual(["c0", "c1", "c2", "c3", "c4", "c5", "c6", "c7"]);
    expect(r.hidden).toBe(2);
  });
  it("an empty list is empty", () => {
    expect(visibleColumns([], 100)).toEqual({ columns: [], hidden: 0 });
  });
});

describe("nextSort", () => {
  it("a new column is desc", () => {
    expect(nextSort(null, "mrr")).toEqual({ field: "mrr", direction: "desc" });
    expect(nextSort({ field: "a", direction: "asc" }, "mrr")).toEqual({ field: "mrr", direction: "desc" });
  });
  it("the sorted column flips, and a third click toggles again", () => {
    const s1 = nextSort({ field: "mrr", direction: "desc" }, "mrr");
    expect(s1).toEqual({ field: "mrr", direction: "asc" });
    expect(nextSort(s1, "mrr")).toEqual({ field: "mrr", direction: "desc" });
  });
});

describe("sortRows", () => {
  const rows = [{ n: 2 }, { n: null }, { n: 3 }, { n: Number.NaN }, { n: 1 }];
  const get = (r: { n: number | null }) => r.n;
  it("puts missing values last in both directions", () => {
    expect(sortRows(rows, { field: "n", direction: "asc" }, get).map((r) => r.n).slice(0, 3)).toEqual([1, 2, 3]);
    expect(sortRows(rows, { field: "n", direction: "desc" }, get).map((r) => r.n).slice(0, 3)).toEqual([3, 2, 1]);
    for (const direction of ["asc", "desc"] as const) {
      const out = sortRows(rows, { field: "n", direction }, get).map((r) => r.n);
      expect(out[3] === null || Number.isNaN(out[3])).toBe(true);
      expect(out[4] === null || Number.isNaN(out[4])).toBe(true);
    }
  });
  it("sorts text and does not change the input", () => {
    const t = [{ n: "b" }, { n: "a" }];
    expect(sortRows(t, { field: "n", direction: "asc" }, (r) => r.n).map((r) => r.n)).toEqual(["a", "b"]);
    expect(t.map((r) => r.n)).toEqual(["b", "a"]);
  });
});

describe("columnAlign", () => {
  it("is start for text and muted, end for the rest", () => {
    expect(columnAlign("text")).toBe("start");
    expect(columnAlign("muted")).toBe("start");
    for (const t of ["number", "currency", "percent", "date", "delta"] as const) expect(columnAlign(t)).toBe("end");
  });
});

describe("TableHeaderCell", () => {
  it("a sorted desc column: aria-sort, ArrowDown after the label, right-aligned", () => {
    const { container } = render(<table><thead><tr><TableHeaderCell label="MRR, $" align="end" sorted="desc" /></tr></thead></table>);
    const th = screen.getByRole("columnheader", { name: "MRR, $" });
    expect(th.getAttribute("aria-sort")).toBe("descending");
    expect(th.getAttribute("scope")).toBe("col");
    expect(th.className).toContain("pl-th--end");
    const label = container.querySelector(".pl-th__label") as Element;
    expect(label.compareDocumentPosition(container.querySelector(".pl-th__sort") as Element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-arrow-down");
  });
  it("asc shows ArrowUp and aria-sort ascending", () => {
    const { container } = render(<table><thead><tr><TableHeaderCell label="x" sorted="asc" /></tr></thead></table>);
    expect(screen.getByRole("columnheader").getAttribute("aria-sort")).toBe("ascending");
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-arrow-up");
  });
  it("not sorted: no aria-sort and no arrow", () => {
    const { container } = render(<table><thead><tr><TableHeaderCell label="x" /></tr></thead></table>);
    expect(screen.getByRole("columnheader").hasAttribute("aria-sort")).toBe(false);
    expect(container.querySelector("svg")).toBeNull();
  });
  it("is 32 px, subtle, the whole cell turns sunken and default on hover and focus, the label colour does not change when sorted", () => {
    expect(rule(".pl-th")).toMatch(/height: 32px/);
    expect(rule(".pl-th")).toContain("var(--color-text-subtle)");
    expect(rule(".pl-th")).toContain("var(--color-border-strong)");
    expect(rule(".pl-th:hover, .pl-th:focus-within")).toMatch(/background: var\(--color-surface-sunken\); color: var\(--color-text-default\)/);
    expect(css).not.toMatch(/aria-sort/);
  });
  it("is activated by click and by the keyboard (a button)", () => {
    const onSort = vi.fn();
    render(<table><thead><tr><TableHeaderCell label="x" onSort={onSort} /></tr></thead></table>);
    const b = screen.getByRole("button", { name: "x" });
    fireEvent.click(b);
    expect(onSort).toHaveBeenCalledTimes(1);
    expect(b.tagName).toBe("BUTTON");
  });
});

describe("TableCell", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("a number is tabular, default colour and right-aligned", () => {
    const { container } = inTable(<TableCell type="number">4,820</TableCell>);
    expect(container.querySelector(".pl-td__text")?.className).toContain("pl-t-data");
    expect(container.querySelector("td")?.className).toContain("pl-td--number");
    expect(rule(".pl-td--number .pl-td__inner, .pl-td--threshold .pl-td__inner, .pl-td--missing .pl-td__inner, .pl-td--delta .pl-td__inner")).toContain("flex-end");
  });
  it("text is start-aligned in the label style; muted is subtle", () => {
    const { container } = inTable(<TableCell type="muted">Mon</TableCell>);
    expect(container.querySelector("td")?.className).toContain("pl-td--muted");
    expect(container.querySelector(".pl-td__text")?.className).toContain("pl-t-label");
    expect(rule(".pl-td--muted .pl-td__text, .pl-td--missing .pl-td__text")).toContain("var(--color-text-subtle)");
  });
  it("a missing value shows an em dash", () => {
    const { container } = inTable(<TableCell type="missing" />);
    expect(container.querySelector("td")?.textContent).toBe("—");
    expect(container.querySelector("td")?.className).toContain("pl-td--missing");
  });
  it("a threshold cell has TriangleAlert and the value in the threshold colour, no fill", () => {
    const { container } = inTable(<TableCell type="threshold">97.4</TableCell>);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-triangle-alert");
    expect(container.querySelector("td")?.textContent).toBe("97.4");
    expect(rule(".pl-td--threshold .pl-td__text, .pl-td--threshold .pl-td__icon")).toContain("var(--data-semantic-threshold)");
    expect(css).not.toMatch(/\.pl-td--threshold \{[^}]*background/);
  });
  it("a delta cell is the Delta without the comparison; no previous is a none delta", () => {
    const { container } = inTable(<TableCell type="delta" delta={{ current: 110, previous: 100, polarity: "higher_is_better" }} />);
    expect(container.querySelector(".pl-delta")?.getAttribute("data-change")).toBe("favourable");
    expect(container.querySelector(".pl-delta__comparison")).toBeNull();
    const none = inTable(<TableCell type="delta" delta={{ current: 110 }} />);
    expect(none.container.querySelector(".pl-delta")?.getAttribute("data-change")).toBe("none");
  });
  it("is 32 px, with a 1 px default line, one line, no wrap", () => {
    expect(rule(".pl-td")).toMatch(/height: 32px/);
    expect(rule(".pl-td")).toContain("border-bottom: 1px solid var(--color-border-default)");
    expect(rule(".pl-td__text")).toMatch(/white-space: nowrap/);
    expect(rule(".pl-td__text")).toMatch(/text-overflow: ellipsis/);
  });
  it("a long text has its full value in a Tooltip", () => {
    const long = "A very long customer name that does not fit";
    const { container } = inTable(<TableCell type="text">{long}</TableCell>);
    fireEvent.pointerEnter(container.querySelector(".pl-tooltip-anchor") as HTMLElement);
    act(() => void vi.advanceTimersByTime(TOOLTIP_DELAY_MS));
    expect(screen.getByRole("tooltip").textContent).toBe(long);
  });
});

describe("DataTable", () => {
  const columns: TableColumn[] = [
    { field: "name", label: "Customer", type: "text", priority: 1 },
    { field: "mrr", label: "MRR, $", type: "currency", priority: 1 },
    { field: "plan", label: "Plan", type: "muted", priority: 2 },
    { field: "change", label: "Change", type: "delta", priority: 3, polarity: "higher_is_better" },
  ];
  const rows = [
    { name: "Acme", mrr: "4,820", plan: "Pro", change: { current: 110, previous: 100 } },
    { name: "Globex", mrr: null, plan: "Team", change: { current: 5 } },
    { name: "Initech", mrr: { text: "9,999", threshold: true }, plan: "Pro", change: { current: 90, previous: 100 } },
  ];

  it("renders table semantics: th scope=col, rows and cells", () => {
    render(<DataTable columns={columns} rows={rows} summary="3 of 3" />);
    expect(screen.getAllByRole("columnheader")).toHaveLength(4);
    for (const th of screen.getAllByRole("columnheader")) expect(th.getAttribute("scope")).toBe("col");
    expect(screen.getAllByRole("row")).toHaveLength(4);
    expect(screen.getAllByRole("cell")).toHaveLength(12);
  });

  it("the header shows the label, never the field name", () => {
    render(<DataTable columns={columns} rows={rows} summary="3 of 3" />);
    expect(screen.getByRole("columnheader", { name: "MRR, $" })).toBeTruthy();
    expect(screen.queryByText("mrr")).toBeNull();
  });

  it("shows the sort it is given as aria-sort and does not sort the rows itself", () => {
    render(<DataTable columns={columns} rows={rows} sort={{ field: "mrr", direction: "desc" }} summary="3 of 3" />);
    expect(screen.getByRole("columnheader", { name: "MRR, $" }).getAttribute("aria-sort")).toBe("descending");
    expect(screen.getByRole("columnheader", { name: "Customer" }).hasAttribute("aria-sort")).toBe(false);
    expect(within(screen.getAllByRole("row")[1] as HTMLElement).getByText("Acme")).toBeTruthy();
  });

  it("a click calls onSortChange with the column and the next direction", () => {
    const onSortChange = vi.fn();
    render(<DataTable columns={columns} rows={rows} sort={{ field: "mrr", direction: "desc" }} onSortChange={onSortChange} summary="3 of 3" />);
    fireEvent.click(screen.getByRole("button", { name: "Customer" }));
    expect(onSortChange).toHaveBeenLastCalledWith({ field: "name", direction: "desc" });
    fireEvent.click(screen.getByRole("button", { name: "MRR, $" }));
    expect(onSortChange).toHaveBeenLastCalledWith({ field: "mrr", direction: "asc" });
  });

  it("a missing value shows an em dash and a threshold value shows the alert", () => {
    const { container } = render(<DataTable columns={columns} rows={rows} summary="3 of 3" />);
    expect(container.querySelectorAll(".pl-td--missing")).toHaveLength(1);
    expect(container.querySelectorAll(".pl-td--threshold")).toHaveLength(1);
  });

  it("always shows a note, also when all rows are shown", () => {
    const { container } = render(<DataTable columns={columns} rows={rows} summary="3 of 3" />);
    expect(container.querySelector(".pl-table__note .pl-note")?.textContent).toBe("3 of 3");
    expect(container.querySelector("table")?.nextElementSibling).toBeNull();
    expect(container.querySelector(".pl-table__scroll")?.nextElementSibling?.className).toBe("pl-table__note");
  });

  it("the note action calls its handler", () => {
    const onClick = vi.fn();
    render(<DataTable columns={columns} rows={rows} summary="3 of 3,412" action={{ label: "Show all", onClick }} />);
    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(onClick).toHaveBeenCalled();
  });

  it("a narrow table drops priority 3, then 2, and the note says how many are hidden", () => {
    const { container } = render(<DataTable columns={columns} rows={rows} width={450} summary="3 of 3,412" />);
    expect(screen.queryByRole("columnheader", { name: "Change" })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Plan" })).toBeTruthy();
    expect(container.querySelector(".pl-note")?.textContent).toBe("3 of 3,412 · 1 column hidden");
    render(<DataTable columns={columns} rows={rows} width={100} summary="3 of 3,412" />);
    expect(screen.getAllByText("3 of 3,412 · 2 columns hidden")).toHaveLength(1);
    expect(screen.getAllByRole("columnheader", { name: "Customer" })).toHaveLength(2);
  });

  it("has a 1 px strong line under the header, no fill, no hover or zebra on rows", () => {
    expect(rule(".pl-th")).toContain("border-bottom: 1px solid var(--color-border-strong)");
    expect(rule(".pl-th")).not.toMatch(/background/);
    expect(css).not.toMatch(/tr:hover|nth-child|:nth-of-type/);
    expect(rule(".pl-table__table")).toContain("table-layout: fixed");
  });

  it("fixes the column widths", () => {
    const { container } = render(<DataTable columns={columns} rows={rows} summary="x" />);
    const widths = [...container.querySelectorAll("col")].map((c) => (c as HTMLElement).style.width);
    expect(widths).toEqual(["200px", "100px", "88px", "100px"]);
  });
});
