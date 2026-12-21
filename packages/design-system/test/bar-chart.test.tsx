import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BAR_NOTE_HEIGHT, BAR_ROW_HEIGHT, BarChart, BarRow, TOOLTIP_DELAY_MS, barRatios, barReserve, foldOther, visibleBarCount } from "../src/index.js";
import { readStyle } from "./helpers.js";

const css = readStyle("bar-chart.css");
const rule = (selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`^${escaped} \\{`, "m").exec(css);
  expect(m, selector).not.toBeNull();
  const i = (m as RegExpExecArray).index;
  return css.slice(i, css.indexOf("}", i));
};

describe("barRatios", () => {
  it("is value over the max: 100, 50, 0 give 1, 0.5, 0", () => {
    expect(barRatios([100, 50, 0])).toEqual([1, 0.5, 0]);
  });
  it("is 0 for every value when nothing is above zero", () => {
    expect(barRatios([0, 0])).toEqual([0, 0]);
    expect(barRatios([-5, -1, 0])).toEqual([0, 0, 0]);
  });
  it("is empty for no values", () => {
    expect(barRatios([])).toEqual([]);
  });
  it("is 0 for a value that is not finite and ignores it for the max", () => {
    expect(barRatios([Number.NaN, 10, Number.POSITIVE_INFINITY, 5])).toEqual([0, 1, 0, 0.5]);
  });
  it("is 0 for a negative value and the max comes from the positive ones", () => {
    expect(barRatios([-10, 20, 10])).toEqual([0, 1, 0.5]);
  });
});

describe("foldOther", () => {
  const items = Array.from({ length: 16 }, (_, i) => ({ category: `C${i + 1}`, value: (i + 1) * 10 }));

  it("summable: the top 7 and one other row with the sum of the other 9", () => {
    const out = foldOther(items, { top: 7, summable: true });
    expect(out).toHaveLength(8);
    expect(out.slice(0, 7).map((r) => r.category)).toEqual(["C16", "C15", "C14", "C13", "C12", "C11", "C10"]);
    expect(out.slice(0, 7).every((r) => r.kind === "default")).toBe(true);
    expect(out[7]).toEqual({ category: "Other (9)", value: 450, kind: "other" });
  });
  it("Other is last even when it is the largest", () => {
    const out = foldOther([{ category: "a", value: 5 }, { category: "b", value: 4 }, { category: "c", value: 3 }, { category: "d", value: 3 }], { top: 1, summable: true });
    expect(out.map((r) => r.category)).toEqual(["a", "Other (3)"]);
    expect(out[1]?.value).toBe(10);
  });
  it("not summable: the top N and no other row", () => {
    const out = foldOther(items, { top: 7, summable: false });
    expect(out).toHaveLength(7);
    expect(out.some((r) => r.kind === "other")).toBe(false);
  });
  it("N or fewer: all returned, sorted, no other row", () => {
    const out = foldOther([{ category: "a", value: 1 }, { category: "b", value: 2 }], { top: 2, summable: true });
    expect(out.map((r) => r.category)).toEqual(["b", "a"]);
    expect(out.some((r) => r.kind === "other")).toBe(false);
    expect(foldOther([], { top: 7, summable: true })).toEqual([]);
  });
  it("one folded category reads Other (1)", () => {
    expect(foldOther([{ category: "a", value: 2 }, { category: "b", value: 1 }], { top: 1, summable: true })[1]?.category).toBe("Other (1)");
  });
  it("orders equal values by category, numbers as numbers", () => {
    const out = foldOther([{ category: "Item 10", value: 1 }, { category: "Item 2", value: 1 }, { category: "Item 1", value: 1 }], { top: 2, summable: false });
    expect(out.map((i) => i.category)).toEqual(["Item 1", "Item 2"]);
  });
  it("orders equal values by the tie key when given", () => {
    const out = foldOther([{ category: "0", value: 1, tie: "b" }, { category: "1", value: 1, tie: "a" }], { top: 2, summable: false });
    expect(out.map((i) => i.category)).toEqual(["1", "0"]);
  });
  it("does not change the input", () => {
    const input = [{ category: "a", value: 1 }, { category: "b", value: 2 }, { category: "c", value: 3 }];
    const copy = structuredClone(input);
    foldOther(input, { top: 1, summable: true });
    expect(input).toEqual(copy);
  });
  it("a value that is not finite sorts last and adds nothing to the sum", () => {
    const out = foldOther([{ category: "a", value: Number.NaN }, { category: "b", value: 3 }, { category: "c", value: 2 }, { category: "d", value: 1 }], { top: 1, summable: true });
    expect(out.map((r) => r.category)).toEqual(["b", "Other (3)"]);
    expect(out[1]?.value).toBe(3);
  });
  it("negative values sort below positive ones and are summed as they are", () => {
    const out = foldOther([{ category: "a", value: 5 }, { category: "b", value: -2 }, { category: "c", value: 1 }], { top: 1, summable: true });
    expect(out[1]?.value).toBe(-1);
  });
});

describe("BarRow", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it("shows label, axis track, bar and value in that order", () => {
    const { container } = render(<ul><BarRow category="United States" value="$58,420" ratio={1} /></ul>);
    const li = container.querySelector("li") as HTMLElement;
    expect([...li.querySelectorAll(".pl-bar-row__label, .pl-bar-row__track, .pl-bar-row__bar, .pl-bar-row__value")].map((e) => e.className.split(" ")[0])).toEqual([
      "pl-bar-row__label",
      "pl-bar-row__track",
      "pl-bar-row__bar",
      "pl-bar-row__value",
    ]);
    expect(li.className).toContain("pl-bar-row--default");
  });

  it("exposes 'category, value' and hides the bar", () => {
    render(<ul><BarRow category="United States" value="$58,420" ratio={1} /></ul>);
    expect(screen.getByRole("listitem", { name: "United States, $58,420" })).toBeTruthy();
    expect(document.querySelector(".pl-bar-row__bar")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("sets the bar length through the --pl-bar-ratio custom property, clamped to 0..1", () => {
    const { container } = render(<ul><BarRow category="a" value="1" ratio={0.5} /><BarRow category="b" value="1" ratio={3} /><BarRow category="c" value="1" ratio={-1} /></ul>);
    const ratios = [...container.querySelectorAll("li")].map((li) => (li as HTMLElement).style.getPropertyValue("--pl-bar-ratio"));
    expect(ratios).toEqual(["0.5", "1", "0"]);
  });

  const cutBox = (cut: boolean) => {
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(cut ? 300 : 50);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(100);
  };
  it("a cut category shows its full text in a Tooltip on hover and has a tab stop", () => {
    cutBox(true);
    render(<ul><BarRow category="The Democratic Republic of the Congo" value="1" ratio={1} /></ul>);
    const text = document.querySelector(".pl-bar-row__text") as HTMLElement;
    expect(text.getAttribute("tabindex")).toBe("0");
    fireEvent.pointerEnter(text.parentElement as HTMLElement);
    act(() => void vi.advanceTimersByTime(TOOLTIP_DELAY_MS));
    expect(screen.getByRole("tooltip").textContent).toBe("The Democratic Republic of the Congo");
  });
  it("a cut category shows the tooltip on keyboard focus", () => {
    cutBox(true);
    render(<ul><BarRow category="The Democratic Republic of the Congo" value="1" ratio={1} /></ul>);
    fireEvent.focus(document.querySelector(".pl-bar-row__text") as HTMLElement);
    expect(screen.getByRole("tooltip").textContent).toBe("The Democratic Republic of the Congo");
  });
  it("a category that fits has no tooltip and no tab stop", () => {
    cutBox(false);
    render(<ul><BarRow category="Peru" value="1" ratio={1} /></ul>);
    const text = document.querySelector(".pl-bar-row__text") as HTMLElement;
    expect(text.hasAttribute("tabindex")).toBe(false);
    fireEvent.pointerEnter(text.parentElement as HTMLElement);
    act(() => void vi.advanceTimersByTime(TOOLTIP_DELAY_MS));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("the other kind is marked and styled with the other colour and the subtle label", () => {
    const { container } = render(<ul><BarRow category="Other (9)" value="1" ratio={0.2} kind="other" /></ul>);
    expect((container.querySelector("li") as HTMLElement).dataset.kind).toBe("other");
    expect(rule(".pl-bar-row--other .pl-bar-row__bar")).toContain("var(--data-series-other)");
    expect(rule(".pl-bar-row--other .pl-bar-row__label")).toContain("var(--color-text-subtle)");
  });

  it("the label is cut on one line; the value has tabular figures and the label does not", () => {
    expect(rule(".pl-bar-row__text")).toMatch(/text-overflow: ellipsis/);
    expect(rule(".pl-bar-row__text")).toMatch(/white-space: nowrap/);
    const { container } = render(<ul><BarRow category="a" value="1" ratio={1} /></ul>);
    expect(container.querySelector(".pl-bar-row__value")?.className).toContain("pl-t-data");
    expect(container.querySelector(".pl-bar-row__label")?.className).not.toContain("pl-t-data");
  });

  it("hovers as one rounded band inside a hover media query, with the label at text-default", () => {
    const m = /@media \(hover: hover\) \{([^@]*)\}\n/.exec(css);
    expect(m).not.toBeNull();
    expect(m?.[1]).toMatch(/\.pl-bar-row:hover \{ background: var\(--color-surface-hover\); border-radius: var\(--radius-control\); \}/);
    expect(m?.[1]).toMatch(/\.pl-bar-row:hover \.pl-bar-row__label \{ color: var\(--color-text-default\); \}/);
    expect(rule(".pl-bar-row")).toMatch(/transition: background-color var\(--motion-duration-hover\) var\(--motion-ease-standard\)/);
    expect(rule(".pl-bar-row__label")).toMatch(/transition: color var\(--motion-duration-hover\)/);
  });

  it("is 28 px high, the label clamp(112px, 30%, 240px) and right-aligned, the axis 1 px border-strong, the bar rounded on the right only", () => {
    expect(rule(".pl-bar-row")).toMatch(/height: var\(--size-control-s\)/);
    expect(rule(".pl-bar-row__bar")).toMatch(/height: 16px/);
    expect(rule(".pl-bar-row__label")).toMatch(/width: clamp\(112px, 30%, 240px\)/);
    expect(rule(".pl-bar-row__label")).toMatch(/justify-content: flex-end/);
    expect(rule(".pl-bar-row__track")).toMatch(/border-left: 1px solid var\(--color-border-strong\)/);
    expect(rule(".pl-bar-row__bar")).toMatch(/border-radius: 0 var\(--radius-mark\) var\(--radius-mark\) 0/);
    expect(rule(".pl-bar-row__bar")).toContain("calc(var(--pl-bar-ratio) * (100% - 4px - var(--pl-bar-reserve, 64px)))");
    expect(rule(".pl-bar-row__bar")).toContain("var(--data-series-1)");
  });
});

describe("BarChart", () => {
  const rows = [
    ...Array.from({ length: 7 }, (_, i) => ({ category: `Country ${i + 1}`, value: `${700 - i * 100}`, amount: 700 - i * 100 })),
    { category: "Other (9)", value: "450", amount: 450, kind: "other" as const },
  ];

  it("renders one row per category in the order given, Other last, with the note below", () => {
    const { container } = render(<BarChart rows={rows} note={{ summary: "Top 7 of 16 countries · 67% of total", action: { label: "Show all", onClick: () => {} } }} />);
    const items = within(container.querySelector("ul") as HTMLElement).getAllByRole("listitem");
    expect(items).toHaveLength(8);
    expect(items[7]?.getAttribute("aria-label")).toBe("Other (9), 450");
    expect(items[7]?.className).toContain("pl-bar-row--other");
    const note = container.querySelector(".pl-bar-chart__note") as HTMLElement;
    expect(note.textContent).toContain("Top 7 of 16 countries");
    expect(container.querySelector("ul")?.nextElementSibling).toBe(note);
  });

  it("draws the bars from the amounts: the longest is 1, the others scale", () => {
    const { container } = render(<BarChart rows={rows} />);
    const ratios = [...container.querySelectorAll("li")].map((li) => Number((li as HTMLElement).style.getPropertyValue("--pl-bar-ratio")));
    expect(ratios[0]).toBe(1);
    expect(ratios[1]).toBeCloseTo(600 / 700);
    expect(ratios[7]).toBeCloseTo(450 / 700);
  });

  it("shows no note when none is given", () => {
    const { container } = render(<BarChart rows={rows} />);
    expect(container.querySelector(".pl-note")).toBeNull();
    expect(container.querySelector(".pl-bar-chart__note")).toBeNull();
  });

  it("draws no bar when nothing is above zero but the labels still show", () => {
    const { container } = render(<BarChart rows={[{ category: "a", value: "0", amount: 0 }, { category: "b", value: "-3", amount: -3 }]} />);
    expect([...container.querySelectorAll("li")].map((li) => (li as HTMLElement).style.getPropertyValue("--pl-bar-ratio"))).toEqual(["0", "0"]);
    expect(screen.getByText("a")).toBeTruthy();
    expect(screen.getByText("b")).toBeTruthy();
  });

  it("places the note 8 px below the rows, pinned to the bottom", () => {
    expect(rule(".pl-bar-chart__note")).toMatch(/margin-top: auto/);
    expect(rule(".pl-bar-chart__note")).toMatch(/padding-top: var\(--space-2\)/);
  });
});

describe("visibleBarCount", () => {
  it("exports the row and note heights", () => {
    expect([BAR_ROW_HEIGHT, BAR_NOTE_HEIGHT]).toEqual([28, 36]);
  });
  it("is every category when they fit", () => {
    expect(visibleBarCount(252, 9)).toBe(9);
    expect(visibleBarCount(250, 8)).toBe(8);
  });
  it("is the rows that fit above a note otherwise", () => {
    expect(visibleBarCount(252, 12)).toBe(7);
    expect(visibleBarCount(250, 12)).toBe(7);
    expect(visibleBarCount(250, 9)).toBe(7);
    expect(visibleBarCount(162, 6)).toBe(4);
  });
  it("reserves the room of several stacked notes", () => {
    expect(visibleBarCount(252, 12, 2)).toBe(7);
    expect(visibleBarCount(250, 12, 2)).toBe(6);
    expect(visibleBarCount(252, 12, 3)).toBe(6);
    expect(visibleBarCount(162, 6, 2)).toBe(3);
    expect(visibleBarCount(252, 12, 1)).toBe(visibleBarCount(252, 12));
  });
  it("is 0 for no usable height", () => {
    expect(visibleBarCount(30, 5)).toBe(0);
    expect(visibleBarCount(-10, 5)).toBe(0);
    expect(visibleBarCount(Number.NaN, 5)).toBe(0);
  });
});

describe("value reserve and the exact value", () => {
  it("barReserve is 64 px or the widest label", () => {
    expect(barReserve(["UAH 1K"])).toBe(64);
    expect(barReserve(["UAH 147K", "a very long value label"])).toBeGreaterThan(64);
  });
  it("a shortened value is focusable with the exact text in the accessible name; an exact one is not", () => {
    const { container } = render(<ul><BarRow category="a" value="UAH 147K" exact="UAH 147,320" ratio={1} /><BarRow category="b" value="UAH 1,634" exact="UAH 1,634" ratio={0.1} /></ul>);
    const rows = container.querySelectorAll("li");
    expect(rows[0]?.getAttribute("aria-label")).toBe("a, UAH 147,320");
    expect(rows[0]?.querySelector(".pl-bar-row__value")?.getAttribute("tabindex")).toBe("0");
    expect(rows[1]?.querySelector(".pl-bar-row__value")?.hasAttribute("tabindex")).toBe(false);
  });
});
