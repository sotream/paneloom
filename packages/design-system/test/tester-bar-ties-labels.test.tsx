import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DataTable, foldOther, type TableColumn } from "../src/index.js";
import { readStyle } from "./helpers.js";

/* Black-box tests of openspec/changes/bar-ties-labels (#1146), from its specs only: "Folding into Other", "The label column" (CSS only; real widths are in the backend browser suite), the table note that does not move. */

const names = (n: number) => Array.from({ length: n }, (_, i) => `Item ${i + 1}`);
const shuffle = <T,>(a: T[]) => [...a.filter((_, i) => i % 2 === 1), ...a.filter((_, i) => i % 2 === 0).reverse()];

describe("foldOther: ties", () => {
  it.fails("15 categories of value 1, in any order, to the top 6: the 6 kept are the first by name and Other (9) has the value 9", () => {
    for (const order of [names(15), [...names(15)].reverse(), shuffle(names(15))]) {
      const out = foldOther(order.map((category) => ({ category, value: 1 })), { top: 6, summable: true });
      expect(out.map((r) => r.category)).toEqual(["Item 1", "Item 2", "Item 3", "Item 4", "Item 5", "Item 6", "Other (9)"]);
      expect(out[6]).toMatchObject({ kind: "other", value: 9 });
    }
  });

  it.fails("numbers in names: 'Item 2' comes before 'Item 10'", () => {
    const out = foldOther([{ category: "Item 10", value: 3 }, { category: "Item 2", value: 3 }], { top: 5, summable: true });
    expect(out.map((r) => r.category)).toEqual(["Item 2", "Item 10"]);
  });

  it.fails("equal values are ordered by name also when nothing is cut", () => {
    const out = foldOther([{ category: "b", value: 2 }, { category: "c", value: 2 }, { category: "a", value: 2 }], { top: 7, summable: true });
    expect(out.map((r) => r.category)).toEqual(["a", "b", "c"]);
    expect(out.some((r) => r.kind === "other")).toBe(false);
  });

  it("names break ties only: a larger value still comes first", () => {
    const out = foldOther([{ category: "a", value: 1 }, { category: "z", value: 2 }, { category: "b", value: 1 }], { top: 7, summable: false });
    expect(out.map((r) => r.category)).toEqual(["z", "a", "b"]);
  });

  it.fails("not summable: the cut at a tie is by name too, and nothing is folded", () => {
    const out = foldOther(shuffle(names(15)).map((category) => ({ category, value: 1 })), { top: 6, summable: false });
    expect(out.map((r) => r.category)).toEqual(["Item 1", "Item 2", "Item 3", "Item 4", "Item 5", "Item 6"]);
  });

  it("Other stays last at its true length, even when it is the largest", () => {
    const out = foldOther([{ category: "a", value: 3 }, { category: "b", value: 2 }, { category: "c", value: 2 }, { category: "d", value: 2 }], { top: 1, summable: true });
    expect(out.map((r) => r.category)).toEqual(["a", "Other (3)"]);
    expect(out[1]?.value).toBe(6);
  });

  it("does not change the input when it breaks ties", () => {
    const input = [{ category: "b", value: 1 }, { category: "a", value: 1 }, { category: "c", value: 1 }];
    const copy = structuredClone(input);
    foldOther(input, { top: 1, summable: true });
    expect(input).toEqual(copy);
  });

  it.fails("an item may carry its own tie key; without one the category is used", () => {
    const out = foldOther([{ category: "0", value: 1, tie: "Zed" }, { category: "1", value: 1, tie: "Alpha" }] as unknown as { category: string; value: number }[], { top: 5, summable: false });
    expect(out.map((r) => r.category)).toEqual(["1", "0"]);
  });
});

describe("the label column (CSS)", () => {
  const css = readStyle("bar-chart.css");
  const label = /^\.pl-bar-row__label \{[^}]*\}/m.exec(css)?.[0] ?? "";

  it.fails("is clamp(112px, 30%, 240px) and no other width number", () => {
    expect(label).toContain("width: clamp(112px, 30%, 240px)");
    expect(label).not.toMatch(/width: 112px/);
  });

  it("the text is cut with an ellipsis on one line", () => {
    expect(css).toMatch(/\.pl-bar-row__text \{[^}]*text-overflow: ellipsis[^}]*white-space: nowrap|\.pl-bar-row__text \{[^}]*white-space: nowrap[^}]*text-overflow: ellipsis/);
  });
});

describe("DataTable note with a scroll does not move", () => {
  const columns: TableColumn[] = [{ field: "a", label: "A", type: "text", priority: 1 }];
  const rows = Array.from({ length: 13 }, (_, i) => ({ a: `r${i}` }));
  const proto = HTMLElement.prototype;
  const sizes = (el: HTMLElement, s: { scrollHeight: number; clientHeight: number; scrollTop: number }) => {
    for (const [k, v] of Object.entries(s)) Object.defineProperty(el, k, { configurable: true, writable: true, value: v });
  };
  afterEach(() => {
    delete (proto as unknown as Record<string, unknown>)["scrollHeight"];
    delete (proto as unknown as Record<string, unknown>)["clientHeight"];
  });
  const scrolled = (props: object) => {
    Object.defineProperty(proto, "scrollHeight", { configurable: true, get: () => 460 });
    Object.defineProperty(proto, "clientHeight", { configurable: true, get: () => 100 });
    const { container } = render(<DataTable columns={columns} rows={rows} width={300} summary="13 rows" scrollLabel="Leads table" {...props} />);
    const note = () => container.querySelector(".pl-note")?.textContent;
    const region = screen.getByRole("region", { name: "Leads table" });
    const before = note();
    sizes(region, { scrollHeight: 460, clientHeight: 100, scrollTop: 180 });
    act(() => void region.dispatchEvent(new Event("scroll")));
    const during = note();
    sizes(region, { scrollHeight: 460, clientHeight: 100, scrollTop: 360 });
    act(() => void region.dispatchEvent(new Event("scroll")));
    return { before, during, after: note(), more: container.querySelector(".pl-scroll")?.getAttribute("data-more") };
  };

  it("reads summary before, during and after the scroll", () => {
    const r = scrolled({});
    expect([r.before, r.during, r.after]).toEqual(["13 rows", "13 rows", "13 rows"]);
    expect(r.more).toBe("false"); // the fade still follows the scroll: the cue is the table
  });

  it.fails("a leftover moreSummary prop changes nothing: the prop does not exist", () => {
    const r = scrolled({ moreSummary: (k: number) => `${k} of 13 rows` });
    expect([r.before, r.during, r.after]).toEqual(["13 rows", "13 rows", "13 rows"]);
  });

  it("a table that fits reads summary, with no fade", () => {
    Object.defineProperty(proto, "scrollHeight", { configurable: true, get: () => 100 });
    Object.defineProperty(proto, "clientHeight", { configurable: true, get: () => 100 });
    const { container } = render(<DataTable columns={columns} rows={rows} width={300} summary="13 rows" scrollLabel="Leads table" />);
    expect(container.querySelector(".pl-note")?.textContent).toBe("13 rows");
    expect(container.querySelector(".pl-scroll")?.getAttribute("data-more")).toBe("false");
  });
});
