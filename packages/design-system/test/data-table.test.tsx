import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataTable, TOOLTIP_DELAY_MS, TableCell, TableHeaderCell, columnAlign, nextSort, columnWidths, sortRows, visibleRowCount, type TableColumn } from "../src/index.js";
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

describe("columnWidths", () => {
  const col = (type: TableColumn["type"], priority: TableColumn["priority"], field = `${type}${priority}`, label = field) => ({ field, label, type, priority });
  const fields = (r: { columns: { field: string }[] }) => r.columns.map((c) => c.field);
  const sum = (r: { widths: number[] }) => r.widths.reduce((s, w) => s + w, 0);

  it("a content column is 7 px per character of the longer of header (+20) and values, plus 16", () => {
    // header "MRR, $" = 6 * 7 + 20 = 62; the longest value "1,234,567" = 9 * 7 = 63; 63 + 16 = 79
    const tight = columnWidths([col("number", 1, "mrr", "MRR, $"), col("number", 1, "b", "B")], [{ mrr: "9" }, { mrr: "1,234,567" }], 79 + 72);
    expect(tight.widths).toEqual([79, 72]);
    // header longer than the values: 8 * 7 + 20 + 16 = 92
    expect(columnWidths([col("date", 1, "d", "Renewals"), col("date", 1, "e")], [{ d: "1 Jan" }], 92 + 72).widths).toEqual([92, 72]);
  });
  it("a content column is clamped to 72..120 px", () => {
    const rows = [{ small: "1", big: "x".repeat(40), obj: { text: "12" } }];
    const r = columnWidths([col("number", 1, "small", "S"), col("currency", 1, "big", "B"), col("percent", 1, "obj", "P")], rows, 72 + 120 + 72);
    expect(r.widths).toEqual([72, 120, 72]);
  });
  it("a missing value counts as one character and a delta with a previous value as 6", () => {
    const r = columnWidths([col("number", 1, "a", "A"), col("delta", 1, "d", "D")], [{ a: null, d: { current: 1, previous: 1 } }], 144);
    expect(r.widths).toEqual([72, 72]);
  });
  it("a delta with nothing to compare counts as the 13 characters of No comparison", () => {
    for (const d of [{ current: 1 }, { current: 1, previous: null }, { previous: 1 }]) {
      const r = columnWidths([col("delta", 1, "d", "D")], [{ d: { current: 2, previous: 1 } }, { d }], 13 * 7 + 16);
      expect(r.widths).toEqual([13 * 7 + 16]);
    }
  });
  it("two text columns share 600 px 2:1", () => {
    const r = columnWidths([col("text", 1, "a"), col("text", 1, "b")], [], 600);
    expect(r.widths).toEqual([400, 200]);
    expect(r.hidden).toBe(0);
  });
  it("text columns share what the content columns leave", () => {
    const r = columnWidths([col("text", 1, "a"), col("number", 1, "n"), col("text", 1, "b")], [], 72 + 600);
    expect(r.widths).toEqual([400, 72, 200]);
    expect(sum(r)).toBe(672);
  });
  it("a text column share under 120 keeps 120 and the others share the rest", () => {
    // 3 text columns in 400 px: plain shares 200 / 100 / 100; the 100s rise to 120, the first gets 160
    const r = columnWidths([col("text", 1, "a"), col("text", 1, "b"), col("text", 1, "c")], [], 400);
    expect(r.widths).toEqual([160, 120, 120]);
  });
  it("hides by priority when the 120 minimum does not fit: 3 first, 2 next, rightmost first, never 1", () => {
    const cols = [col("text", 1, "a"), col("number", 2, "b"), col("number", 3, "c"), col("date", 3, "d"), col("number", 1, "e")];
    // content 72 each: 120 + 72 * 4 = 408
    expect(fields(columnWidths(cols, [], 408))).toEqual(["a", "b", "c", "d", "e"]);
    expect(fields(columnWidths(cols, [], 407))).toEqual(["a", "b", "c", "e"]);
    expect(fields(columnWidths(cols, [], 335))).toEqual(["a", "b", "e"]);
    expect(fields(columnWidths(cols, [], 263))).toEqual(["a", "e"]);
    const narrow = columnWidths(cols, [], 10);
    expect(fields(narrow)).toEqual(["a", "e"]);
    expect(narrow.hidden).toBe(3);
    expect(narrow.widths).toEqual([120, 72]);
  });
  it("hidden columns are not counted in the widths of the rest", () => {
    const cols = [col("text", 1, "a"), col("number", 3, "b"), col("number", 1, "c")];
    const r = columnWidths(cols, [], 250);
    expect(fields(r)).toEqual(["a", "c"]);
    expect(r.widths).toEqual([178, 72]);
  });
  it("few columns stretch to fill the width", () => {
    const r = columnWidths([col("text", 1, "a"), col("number", 1, "n"), col("text", 2, "b")], [], 900);
    expect(r.hidden).toBe(0);
    expect(r.widths).toEqual([552, 72, 276]);
    expect(sum(r)).toBe(900);
  });
  it("with no text column the first column takes the spare width", () => {
    const r = columnWidths([col("number", 1, "a"), col("date", 1, "b")], [], 500);
    expect(r.widths).toEqual([428, 72]);
  });
  it("keeps at most 8 columns", () => {
    const many = Array.from({ length: 10 }, (_, i) => col("number", i < 5 ? 1 : 2, `c${i}`));
    const r = columnWidths(many, [], 10_000);
    expect(fields(r)).toEqual(["c0", "c1", "c2", "c3", "c4", "c5", "c6", "c7"]);
    expect(r.hidden).toBe(2);
  });
  it("priority 1 is never dropped for width, only by the cap (the rightmost)", () => {
    const ones = Array.from({ length: 10 }, (_, i) => col("number", 1, `c${i}`));
    const r = columnWidths(ones, [], 100);
    expect(fields(r)).toEqual(ones.slice(0, 8).map((c) => c.field));
    expect(r.widths.every((w) => w === 72)).toBe(true);
    expect(fields(columnWidths([col("text", 1, "a"), col("number", 1, "b")], [], 10))).toEqual(["a", "b"]);
  });
  it("an unknown width shows every column at its minimum", () => {
    const r = columnWidths([col("text", 1, "a"), col("number", 3, "b")], [], Number.NaN);
    expect(r.widths).toEqual([120, 72]);
    expect(r.hidden).toBe(0);
  });
  it("an empty list is empty", () => {
    expect(columnWidths([], [], 100)).toEqual({ columns: [], widths: [], hidden: 0 });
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
  it("is start for text, end for the rest", () => {
    expect(columnAlign("text")).toBe("start");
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
  it("is 32 px, subtle, the whole cell turns surface-hover and default on hover and focus, the label colour does not change when sorted", () => {
    expect(rule(".pl-th")).toMatch(/height: 32px/);
    expect(rule(".pl-th")).toContain("var(--color-text-subtle)");
    expect(rule(".pl-th")).toContain("var(--color-border-strong)");
    expect(rule(".pl-th:hover, .pl-th:focus-within")).toMatch(/background: var\(--color-surface-hover\); color: var\(--color-text-default\)/);
    expect(css).not.toMatch(/aria-sort/);
  });
  it("hovers a body row as one rounded band, inside a hover media query", () => {
    const m = /@media \(hover: hover\) \{([^@]*)\}\n/.exec(css);
    expect(m).not.toBeNull();
    expect(m?.[1]).toContain(".pl-table__table tbody tr:hover > .pl-td { background: var(--color-surface-hover); }");
    expect(m?.[1]).toMatch(/tr:hover > \.pl-td:first-child \{ border-top-left-radius: var\(--radius-control\); border-bottom-left-radius: var\(--radius-control\); \}/);
    expect(m?.[1]).toMatch(/tr:hover > \.pl-td:last-child \{ border-top-right-radius: var\(--radius-control\); border-bottom-right-radius: var\(--radius-control\); \}/);
    expect(rule(".pl-td")).toMatch(/transition: background-color var\(--motion-duration-hover\) var\(--motion-ease-standard\)/);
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
  it("text is start-aligned in the label style, and there is no muted type", () => {
    const { container } = inTable(<TableCell type="text">Mon</TableCell>);
    expect(container.querySelector(".pl-td__text")?.className).toContain("pl-t-label");
    expect(css).not.toContain("muted");
    expect(rule(".pl-td--missing .pl-td__text")).toContain("var(--color-text-subtle)");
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
    { field: "plan", label: "Plan", type: "text", priority: 2 },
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

  it("columns dropped by the cap of 8 count in the note, also when all are priority 1", () => {
    const ones = Array.from({ length: 10 }, (_, i) => ({ field: `c${i}`, label: `Col ${i}`, type: "number" as const, priority: 1 as const }));
    const data = [Object.fromEntries(ones.map((c) => [c.field, "1"]))];
    const { container } = render(<DataTable columns={ones} rows={data} width={10_000} summary="1 of 1" />);
    expect(screen.getAllByRole("columnheader")).toHaveLength(8);
    expect(container.querySelector(".pl-note")?.textContent).toBe("1 of 1 · 2 columns hidden");
  });

  it("with scrollLabel the rows scroll inside a focusable named region; without it they are cut as before", () => {
    const { container, rerender } = render(<DataTable columns={columns} rows={rows} summary="3 of 3" />);
    const plain = container.querySelector(".pl-table__scroll") as HTMLElement;
    expect(plain.getAttribute("role")).toBeNull();
    expect(plain.getAttribute("tabindex")).toBeNull();
    rerender(<DataTable columns={columns} rows={rows} summary="3 of 3" scrollLabel="Leads table" />);
    const region = screen.getByRole("region", { name: "Leads table" });
    expect(region.className).toContain("pl-table__scroll--auto");
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(css).toMatch(/\.pl-table__scroll--auto \{[^}]*overflow: auto/);
    expect(css).toMatch(/\.pl-table__scroll--auto:focus-visible \{[^}]*box-shadow: inset 0 0 0 2px var\(--color-text-default\)/);
    expect(css).toMatch(/\.pl-table__scroll--auto \.pl-th \{[^}]*position: sticky/);
  });

  it("a narrow table drops priority 3, then 2, and the note says how many are hidden", () => {
    // minimums: Customer 120, MRR 78, Plan 120, Change 78 = 396
    const { container } = render(<DataTable columns={columns} rows={rows} width={389} summary="3 of 3,412" />);
    expect(screen.queryByRole("columnheader", { name: "Change" })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Plan" })).toBeTruthy();
    expect(container.querySelector(".pl-note")?.textContent).toBe("3 of 3,412 · 1 column hidden");
    render(<DataTable columns={columns} rows={rows} width={100} summary="3 of 3,412" />);
    expect(screen.getAllByText("3 of 3,412 · 2 columns hidden")).toHaveLength(1);
    expect(screen.getAllByRole("columnheader", { name: "Customer" })).toHaveLength(2);
  });

  it("the first commit already has the settled columns: the width is read in a layout effect, before any ResizeObserver report", () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 300, height: 200, top: 0, left: 0, right: 300, bottom: 200, x: 0, y: 0, toJSON: () => ({}) });
    render(<DataTable columns={columns} rows={rows} summary="3 of 3" />);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Customer", "MRR, $"]);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("has a 1 px strong line under the header, no fill, no hover or zebra on rows", () => {
    expect(rule(".pl-th")).toContain("border-bottom: 1px solid var(--color-border-strong)");
    expect(rule(".pl-th")).not.toMatch(/background/);
    expect(css).not.toMatch(/nth-child|:nth-of-type/); // no zebra; the row hover is in a hover media query ("Row hover")
    expect(rule(".pl-table__table")).toContain("table-layout: fixed");
  });

  it("without a width and without ResizeObserver every column is at its minimum width", () => {
    const { container } = render(<DataTable columns={columns} rows={rows} summary="x" />);
    const widths = [...container.querySelectorAll("col")].map((c) => (c as HTMLElement).style.width);
    expect(widths).toEqual(["120px", "78px", "120px", "107px"]);
  });

  it("a given width fills the table: the columns add up to it", () => {
    const { container } = render(<DataTable columns={columns} rows={rows} width={700} summary="x" />);
    const widths = [...container.querySelectorAll("col")].map((c) => Number.parseInt((c as HTMLElement).style.width, 10));
    expect(widths.reduce((s, w) => s + w, 0)).toBe(700);
    expect(widths).toEqual([344, 78, 171, 107]);
  });

  describe("measuring the container", () => {
    type Callback = (entries: { contentRect: { width: number } }[]) => void;
    let callbacks: Callback[];
    let disconnect: ReturnType<typeof vi.fn<() => void>>;
    beforeEach(() => {
      callbacks = [];
      disconnect = vi.fn<() => void>();
      const spy = disconnect;
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(private cb: Callback) {}
          // the table's container only: the note under it watches its own text
          observe(el: Element) {
            if (!el.classList.contains("pl-note__summary")) callbacks.push(this.cb);
          }
          disconnect() {
            spy();
          }
        },
      );
    });
    afterEach(() => vi.unstubAllGlobals());
    const resize = (width: number) => act(() => callbacks[callbacks.length - 1]?.([{ contentRect: { width } }]));

    it("lays out again when the container changes, and the hidden count follows", () => {
      const { container } = render(<DataTable columns={columns} rows={rows} summary="3 of 3" />);
      resize(700);
      expect(container.querySelectorAll("col")).toHaveLength(4);
      expect(container.querySelector(".pl-note")?.textContent).toBe("3 of 3");
      resize(300);
      expect(container.querySelectorAll("col")).toHaveLength(2);
      expect(container.querySelector(".pl-note")?.textContent).toBe("3 of 3 · 2 columns hidden");
    });
    it("does not observe when a width is given, and disconnects on unmount", () => {
      render(<DataTable columns={columns} rows={rows} width={700} summary="x" />);
      expect(callbacks).toHaveLength(0);
      const { unmount } = render(<DataTable columns={columns} rows={rows} summary="x" />);
      expect(callbacks).toHaveLength(1);
      unmount();
      expect(disconnect).toHaveBeenCalled();
    });
  });
});
