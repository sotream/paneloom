import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChartTooltip, LegendItem, LineChart, type LineChartProps, type LineSeriesData } from "../src/index.js";
import { readStyle } from "./helpers.js";

const css = readStyle("line-chart.css");
const WEEKS = Array.from({ length: 11 }, (_, i) => `${[12, 19, 26, 2, 9, 16, 23, 2, 9, 16, 23][i]} ${i < 3 ? "Jan" : i < 7 ? "Feb" : "Mar"}`);
const make = (name: string, base: number): LineSeriesData => {
  const values = Array.from({ length: 11 }, (_, i) => base + (i % 4));
  return { name, values, texts: values.map(String) };
};
const props = (over: Partial<LineChartProps> = {}): LineChartProps => ({
  width: 568, height: 252, series: [make("New leads", 10)], xLabels: WEEKS, titles: WEEKS.map((w) => `Week of ${w}`), formatY: String, ariaLabel: "New leads per week", ...over,
});
const plot = () => screen.getByRole("group", { name: "New leads per week" });
const seriesGroups = (c: HTMLElement) => [...c.querySelectorAll<SVGGElement>(".pl-lc__series")];

describe("LineChart plot, axes and lines", () => {
  it("one series at 6x4: five Y ticks, four gridlines, a baseline, dates as '12 Jan', one line, no points", () => {
    const { container } = render(<LineChart {...props()} />);
    expect(container.querySelectorAll(".pl-lc__grid")).toHaveLength(4);
    expect(container.querySelectorAll(".pl-lc__base")).toHaveLength(1);
    const ticks = [...container.querySelectorAll(".pl-lc__tick")].map((t) => t.textContent);
    expect(ticks.slice(0, 5)).toEqual(["0", "5", "10", "15", "20"]);
    expect(ticks).toContain("12 Jan");
    expect(ticks).not.toContain("2026-01-12");
    expect(container.querySelectorAll("polyline")).toHaveLength(1);
    expect(container.querySelectorAll("circle")).toHaveLength(0);
    const line = container.querySelector(".pl-lc__line") as SVGElement;
    expect(line.getAttribute("class")).toContain("pl-lc__line");
  });

  it("the plot starts at x 40, the baseline is 19 px above the plot bottom, the top gridline at y 8", () => {
    const { container } = render(<LineChart {...props()} />);
    const base = container.querySelector(".pl-lc__base") as SVGLineElement;
    expect(base.getAttribute("x1")).toBe("40");
    expect(base.getAttribute("x2")).toBe("568");
    expect(Number(base.getAttribute("y1"))).toBe(252 - 19);
    const top = container.querySelector(".pl-lc__grid") as SVGLineElement;
    expect(Number(top.getAttribute("y1"))).toBeGreaterThanOrEqual(8);
  });

  it("the first X label is left-aligned at the plot's left edge, the last right-aligned at its right edge", () => {
    const { container } = render(<LineChart {...props()} />);
    const labels = [...container.querySelectorAll<SVGTextElement>("text.pl-lc__tick")].filter((t) => /Jan|Feb|Mar/.test(t.textContent ?? ""));
    expect(labels[0]!.getAttribute("text-anchor")).toBe("start");
    expect(labels[0]!.getAttribute("x")).toBe("40");
    expect(labels[labels.length - 1]!.getAttribute("text-anchor")).toBe("end");
    expect(labels[labels.length - 1]!.getAttribute("x")).toBe("568");
    expect(labels[1]!.getAttribute("text-anchor")).toBe("middle");
  });

  it("a missing value breaks the line: two runs, no marker", () => {
    const s = make("A", 10);
    const values = s.values.map((v, i) => (i === 5 ? null : v));
    const { container } = render(<LineChart {...props({ series: [{ ...s, values }] })} />);
    expect(container.querySelectorAll("polyline")).toHaveLength(2);
    expect(container.querySelectorAll("circle")).toHaveLength(0);
  });

  it("at most four series: five given, four drawn in series-1 to series-4", () => {
    const five = ["A", "B", "C", "D", "E"].map((n, i) => make(n, 5 + i));
    const { container } = render(<LineChart {...props({ series: five, labels: "legend" })} />);
    expect(seriesGroups(container)).toHaveLength(4);
    expect(seriesGroups(container).map((g) => g.style.getPropertyValue("--pl-series"))).toEqual(["var(--data-series-1)", "var(--data-series-2)", "var(--data-series-3)", "var(--data-series-4)"]);
    expect(screen.queryByText("E", { selector: ".pl-lc-legend__name" })).toBeNull();
  });

  it("4x3: two Y ticks, two X ticks, one series, one gridline", () => {
    const { container } = render(<LineChart {...props({ size: "4x3", width: 360, height: 164, series: [make("A", 10), make("B", 20)], labels: "legend" })} />);
    const ticks = [...container.querySelectorAll("text.pl-lc__tick")].map((t) => t.textContent);
    expect(ticks).toHaveLength(4);
    expect(ticks).toContain("12 Jan");
    expect(ticks).toContain("23 Mar");
    expect(container.querySelectorAll(".pl-lc__grid")).toHaveLength(1);
    expect(seriesGroups(container)).toHaveLength(1);
    expect(container.querySelector(".pl-lc-legend")).toBeNull();
  });
});

describe("partial bucket", () => {
  const partial = { first: false, last: true, lastNote: "Partial week · data until 25 Mar" };
  it("every series: a dashed final segment and one hollow 8 px point, no other points", () => {
    const { container } = render(<LineChart {...props({ series: [make("A", 10), make("B", 5), make("C", 2)], labels: "legend", partial })} />);
    for (const g of seriesGroups(container)) {
      expect(g.querySelectorAll(".pl-lc__line--partial")).toHaveLength(1);
      const hollow = g.querySelectorAll("circle.pl-lc__hollow");
      expect(hollow).toHaveLength(1);
      expect(hollow[0]!.getAttribute("r")).toBe("3");
    }
    expect(container.querySelectorAll("circle")).toHaveLength(3);
  });
  it("both ends partial", () => {
    const { container } = render(<LineChart {...props({ partial: { first: true, last: true } })} />);
    expect(container.querySelectorAll(".pl-lc__line--partial")).toHaveLength(2);
    expect(container.querySelectorAll("circle.pl-lc__hollow")).toHaveLength(2);
  });
  it("neither end: solid only", () => {
    const { container } = render(<LineChart {...props()} />);
    expect(container.querySelectorAll(".pl-lc__line--partial")).toHaveLength(0);
  });
  it("the tooltip on the partial point carries the note", () => {
    render(<LineChart {...props({ partial })} />);
    fireEvent.keyDown(plot(), { key: "End" });
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("Partial week · data until 25 Mar");
  });
});

describe("tooltip and crosshair", () => {
  it("keyboard: focus shows the first point; ArrowRight twice is the third; Home and End; Escape hides", () => {
    const { container } = render(<LineChart {...props({ series: [make("LinkedIn", 10), make("Website", 5)], labels: "legend" })} />);
    fireEvent.focus(plot());
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("Week of 12 Jan");
    fireEvent.keyDown(plot(), { key: "ArrowRight" });
    fireEvent.keyDown(plot(), { key: "ArrowRight" });
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("Week of 26 Jan");
    expect(container.querySelectorAll("[data-testid=chart-crosshair]")).toHaveLength(1);
    fireEvent.keyDown(plot(), { key: "End" });
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("Week of 23 Mar");
    fireEvent.keyDown(plot(), { key: "Home" });
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("Week of 12 Jan");
    fireEvent.keyDown(plot(), { key: "Escape" });
    expect(screen.queryByTestId("chart-tooltip")).toBeNull();
    expect(container.querySelector("[data-testid=chart-crosshair]")).toBeNull();
  });
  it("one row per series in legend order, with the value", () => {
    render(<LineChart {...props({ series: [make("LinkedIn", 10), make("Website", 5)], labels: "legend" })} />);
    fireEvent.focus(plot());
    const card = screen.getByTestId("chart-tooltip");
    const names = [...card.querySelectorAll(".pl-lc-tooltip__name")].map((n) => n.textContent);
    expect(names).toEqual(["LinkedIn", "Website"]);
    expect([...card.querySelectorAll(".pl-lc-tooltip__value")].map((n) => n.textContent)).toEqual(["10", "5"]);
  });
  it("pointer: the point nearest to the pointer; leaving hides", () => {
    const { container } = render(<LineChart {...props()} />);
    const el = plot();
    el.getBoundingClientRect = () => ({ left: 0, top: 0, right: 568, bottom: 216, width: 568, height: 216, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.pointerMove(el, { clientX: 40 + 52.8 * 2 + 3, clientY: 50 });
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("Week of 26 Jan");
    expect(container.querySelectorAll("circle.pl-lc__point")).toHaveLength(1); // the point on the line
    vi.useFakeTimers();
    fireEvent.pointerLeave(el);
    expect(screen.getByTestId("chart-tooltip")).toBeTruthy(); // 100 ms wait (nothing animates here, so it then goes at once)
    act(() => void vi.advanceTimersByTime(100));
    expect(screen.queryByTestId("chart-tooltip")).toBeNull();
    vi.useRealTimers();
  });
  it("blur hides it", () => {
    render(<LineChart {...props()} />);
    fireEvent.focus(plot());
    fireEvent.blur(plot());
    expect(screen.queryByTestId("chart-tooltip")).toBeNull();
  });
  it("the plot is one tab stop; the text goes to a polite live region; a hidden table has every value", () => {
    const { container } = render(<LineChart {...props({ series: [make("LinkedIn", 10), make("Website", 5)], labels: "legend" })} />);
    expect(plot().getAttribute("tabindex")).toBe("0");
    fireEvent.focus(plot());
    const live = container.querySelector("[aria-live=polite]") as HTMLElement;
    expect(live.textContent).toBe("Week of 12 Jan: LinkedIn 10, Website 5");
    const table = within(plot()).getByRole("table", { hidden: true });
    expect(within(table).getAllByRole("row", { hidden: true })).toHaveLength(12);
    expect(within(table).getByText("Week of 23 Mar")).toBeTruthy();
  });
  it("the card is at least 200 px wide by its CSS", () => {
    expect(css).toMatch(/\.pl-lc-tooltip \{[^}]*min-width: 200px/);
    expect(css).toMatch(/\.pl-lc-tooltip \{[^}]*width: max-content/);
  });
});

describe("legend and end labels", () => {
  const three = [make("LinkedIn", 10), make("Website", 6), make("Referral", 2)];
  it("legend: a row of three items in series order above the plot", () => {
    const { container } = render(<LineChart {...props({ series: three, labels: "legend" })} />);
    const items = [...container.querySelectorAll(".pl-lc-legend__item")];
    expect(items.map((i) => i.textContent)).toEqual(["LinkedIn", "Website", "Referral"]);
    expect(items.map((i) => (i as HTMLElement).style.getPropertyValue("--pl-series"))).toEqual(["var(--data-series-1)", "var(--data-series-2)", "var(--data-series-3)"]);
    expect(container.querySelector(".pl-lc__plot")).toHaveProperty("style.height", `${252 - 28}px`);
  });
  it("end labels: the plot is 84 px narrower, a tick and a name at each line end", () => {
    const { container } = render(<LineChart {...props({ series: three, labels: "end" })} />);
    expect((container.querySelector(".pl-lc__base") as SVGLineElement).getAttribute("x2")).toBe(String(568 - 84));
    expect(container.querySelectorAll(".pl-lc__end-tick")).toHaveLength(3);
    expect([...container.querySelectorAll(".pl-lc__end-label")].map((l) => l.textContent)).toEqual(["LinkedIn", "Website", "Referral"]);
    const label = container.querySelector(".pl-lc__end-label") as HTMLElement;
    expect(label.style.left).toBe(`${568 - 84 + 16}px`);
    expect(css).toMatch(/\.pl-lc__end-label \{[^}]*width: 68px[^}]*text-overflow: ellipsis/);
  });
  it("end labels that touch are 16 px apart", () => {
    const a = { name: "A", values: [1, 2, 10], texts: ["1", "2", "10"] };
    const b = { name: "B", values: [1, 2, 10.2], texts: ["1", "2", "10.2"] };
    const { container } = render(<LineChart {...props({ series: [a, b], labels: "end", xLabels: ["x", "y", "z"], titles: ["x", "y", "z"] })} />);
    const tops = [...container.querySelectorAll<HTMLElement>(".pl-lc__end-label")].map((l) => parseFloat(l.style.top));
    expect(Math.abs(tops[0]! - tops[1]!)).toBeGreaterThanOrEqual(16);
  });
  it("one series has neither", () => {
    const { container } = render(<LineChart {...props({ labels: "legend" })} />);
    expect(container.querySelector(".pl-lc-legend")).toBeNull();
    const e = render(<LineChart {...props({ labels: "end" })} />);
    expect(e.container.querySelector(".pl-lc__end-label")).toBeNull();
  });
  it("LegendItem alone", () => {
    render(<ul><LegendItem name="Website" series={2} /></ul>);
    expect(screen.getByText("Website")).toBeTruthy();
  });
});

describe("threshold", () => {
  const th = { value: 15, label: "Target 24 h", bad: "above" as const };
  it("hatched area above the line, a dashed line, the label, a dot with a ring for points beyond", () => {
    const s = { name: "Avg", values: [10, 12, 18, 14, 20, 11, 9, 8, 7, 6, 5], texts: ["10", "12", "18", "14", "20", "11", "9", "8", "7", "6", "5"] };
    const { container } = render(<LineChart {...props({ series: [s], threshold: th })} />);
    expect(screen.getByTestId("chart-threshold")).toBeTruthy();
    expect(container.querySelector(".pl-lc__wash")).not.toBeNull();
    expect(container.querySelector("pattern")).not.toBeNull();
    expect(container.querySelector(".pl-lc__threshold-line")).not.toBeNull();
    expect(container.querySelector(".pl-lc__threshold-label")!.textContent).toBe("Target 24 h");
    expect(container.querySelectorAll("circle.pl-lc__breach")).toHaveLength(2);
    expect(container.querySelector(".pl-lc__breach")!.getAttribute("r")).toBe("5.5");
    fireEvent.focus(plot());
    fireEvent.keyDown(plot(), { key: "ArrowRight" });
    fireEvent.keyDown(plot(), { key: "ArrowRight" });
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("Above target 24 h");
  });
  it("the area is from the top down to the limit when high is bad, from the limit to the baseline when low is bad", () => {
    const s = { name: "A", values: [10, 20], texts: ["10", "20"] };
    const high = render(<LineChart {...props({ series: [s], threshold: th, xLabels: ["a", "b"], titles: ["a", "b"] })} />).container.querySelector(".pl-lc__wash") as SVGRectElement;
    const low = render(<LineChart {...props({ series: [s], threshold: { ...th, bad: "below" }, xLabels: ["a", "b"], titles: ["a", "b"] })} />).container.querySelector(".pl-lc__wash") as SVGRectElement;
    expect(Number(high.getAttribute("y"))).toBe(8);
    expect(Number(low.getAttribute("y"))).toBeGreaterThan(8);
  });
  it("several series: the threshold is drawn and the lines skip slot 2 (1, 3, 4, 5), legend and tooltip swatches too", () => {
    const four = [make("A", 10), make("B", 20), make("C", 30), make("D", 40)];
    const { container } = render(<LineChart {...props({ series: four, threshold: th, labels: "legend" })} />);
    expect(container.querySelector("[data-testid=chart-threshold]")).not.toBeNull();
    expect(seriesGroups(container).map((g) => g.style.getPropertyValue("--pl-series"))).toEqual(["var(--data-series-1)", "var(--data-series-3)", "var(--data-series-4)", "var(--data-series-5)"]);
    expect([...container.querySelectorAll(".pl-lc-legend__item")].map((e) => (e as HTMLElement).style.getPropertyValue("--pl-series"))).toEqual(["var(--data-series-1)", "var(--data-series-3)", "var(--data-series-4)", "var(--data-series-5)"]);
    fireEvent.focus(plot());
    expect([...screen.getByTestId("chart-tooltip").querySelectorAll(".pl-lc-tooltip__name")].map((e) => (e as HTMLElement).style.getPropertyValue("--pl-series"))).toEqual(["var(--data-series-1)", "var(--data-series-3)", "var(--data-series-4)", "var(--data-series-5)"]);
  });
  it("without a threshold the slots are 1 to 4", () => {
    const { container } = render(<LineChart {...props({ series: [make("A", 10), make("B", 20), make("C", 30)] })} />);
    expect(seriesGroups(container).map((g) => g.style.getPropertyValue("--pl-series"))).toEqual(["var(--data-series-1)", "var(--data-series-2)", "var(--data-series-3)"]);
  });
  it("a breach with several series: a dot for the breaching series only, its value coloured, one note naming it", () => {
    const a = { name: "Alpha", values: [10, 12], texts: ["10", "12"] };
    const b = { name: "Beta", values: [10, 30], texts: ["10", "30"] };
    const { container } = render(<LineChart {...props({ series: [a, b], threshold: th, xLabels: ["a", "b"], titles: ["a", "b"] })} />);
    expect(container.querySelectorAll("circle.pl-lc__breach")).toHaveLength(1);
    expect(container.querySelector('[data-series="3"] circle.pl-lc__breach')).not.toBeNull();
    fireEvent.focus(plot());
    fireEvent.keyDown(plot(), { key: "ArrowRight" });
    const card = screen.getByTestId("chart-tooltip");
    expect(card.textContent).toContain("Beta above target 24 h");
    expect(card.textContent).not.toContain("Alpha above");
    expect([...card.querySelectorAll(".pl-lc-tooltip__value")].map((e) => e.classList.contains("pl-lc-tooltip__value--breach"))).toEqual([false, true]);
  });
  it("several series over the limit: one note lists their names in series order; lower is bad says below", () => {
    const mk = (name: string, v: number) => ({ name, values: [1, v], texts: ["1", String(v)] });
    const three = [mk("Team A", 5), mk("Team B", 30), mk("Team C", 40)];
    const o = { xLabels: ["a", "b"], titles: ["a", "b"] };
    const { unmount } = render(<LineChart {...props({ series: three, threshold: th, ...o })} />);
    fireEvent.focus(plot());
    fireEvent.keyDown(plot(), { key: "ArrowRight" });
    expect(screen.getAllByTestId("chart-tooltip")[0]!.querySelectorAll(".pl-lc-tooltip__note")).toHaveLength(1);
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("Team B, Team C above target 24 h");
    unmount();
    render(<LineChart {...props({ series: [mk("Team A", 30), mk("Team B", 5), mk("Team C", 2)], threshold: { ...th, bad: "below" }, ...o })} />);
    fireEvent.focus(plot());
    fireEvent.keyDown(plot(), { key: "ArrowRight" });
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("Team B, Team C below target 24 h");
  });
  it("no series on the bad side: no coloured value and no note", () => {
    const mk = (name: string) => ({ name, values: [1, 2], texts: ["1", "2"] });
    render(<LineChart {...props({ series: [mk("A"), mk("B")], threshold: th, xLabels: ["a", "b"], titles: ["a", "b"] })} />);
    fireEvent.focus(plot());
    const card = screen.getByTestId("chart-tooltip");
    expect(card.querySelector(".pl-lc-tooltip__value--breach")).toBeNull();
    expect(card.querySelector(".pl-lc-tooltip__note")).toBeNull();
  });
  it("the breaching value takes the threshold colour from the stylesheet", () => {
    expect(css).toMatch(/\.pl-lc-tooltip__value--breach \{[^}]*color: var\(--data-semantic-threshold\)/);
  });
  it("the line keeps its series colour", () => {
    expect(css).toMatch(/\.pl-lc__line \{[^}]*stroke: var\(--pl-series\)/);
    expect(css).toMatch(/\.pl-lc__threshold-line \{[^}]*stroke-dasharray: 3 2/);
    expect(css).toMatch(/\.pl-lc__line--partial \{[^}]*stroke-dasharray: 4 3/);
  });
});

describe("note and parts", () => {
  it("a note is pinned under the plot only when given", () => {
    const { container, rerender } = render(<LineChart {...props()} />);
    expect(container.querySelector(".pl-lc__note")).toBeNull();
    rerender(<LineChart {...props({ note: { summary: "Last week is partial · data until 25 Mar" } })} />);
    expect(container.querySelector(".pl-lc__note")!.textContent).toContain("Last week is partial · data until 25 Mar");
    expect(container.querySelector(".pl-lc__plot")).toHaveProperty("style.height", `${252 - 36}px`);
  });
  it("ChartTooltip: header, rows in two columns, notes", () => {
    render(<ChartTooltip title="Week of 23 Mar" rows={[{ name: "New leads", series: 1, value: "9" }]} notes={["Partial week · data until 25 Mar"]} />);
    const card = screen.getByTestId("chart-tooltip");
    expect(card.textContent).toContain("Week of 23 Mar");
    expect(card.querySelector(".pl-lc-tooltip__names")!.textContent).toContain("New leads");
    expect(card.querySelector(".pl-lc-tooltip__values")!.textContent).toContain("9");
  });
  it("hides the table caption visually, in the inherited font, and keeps it for screen readers", () => {
    expect(css).toMatch(/\.pl-lc__sr caption \{[^}]*position: absolute[^}]*clip-path: inset\(50%\)[^}]*font: inherit/);
  });

  it("the stylesheet has no colour literal and no opacity", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\brgba?\(/);
    expect(css).not.toMatch(/\bopacity\s*:/);
  });
});

const reduced_at = () => css.indexOf("@media (prefers-reduced-motion: reduce)");

describe("tooltip motion", () => {
  const rect = { left: 0, top: 0, right: 568, bottom: 216, width: 568, height: 216, x: 0, y: 0, toJSON: () => ({}) };
  const moveTo = (el: HTMLElement, i: number) => {
    el.getBoundingClientRect = () => rect;
    fireEvent.pointerMove(el, { clientX: 40 + 52.8 * i, clientY: 50 });
  };
  /** jsdom has no stylesheet: say that the card has an animation attached, as it has in the browser. */
  const withAnimations = () => {
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
      const style = real(el, pseudo);
      return new Proxy(style, { get: (t, k) => (k === "animationName" ? "pl-out-fade" : typeof Reflect.get(t, k, t) === "function" ? (Reflect.get(t, k, t) as () => unknown).bind(t) : Reflect.get(t, k, t)) });
    });
  };
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("draws a point on each line at the active index, above the series: r 5, a 2 px surface-default ring", () => {
    const { container } = render(<LineChart {...props({ series: [make("LinkedIn", 10), make("Website", 5)], labels: "legend" })} />);
    moveTo(plot(), 8);
    const dots = [...container.querySelectorAll<SVGCircleElement>("circle.pl-lc__point")];
    expect(dots).toHaveLength(2);
    expect(new Set(dots.map((d) => d.getAttribute("cx"))).size).toBe(1);
    expect(dots.every((d) => d.getAttribute("r") === "5")).toBe(true);
    expect(dots.map((d) => d.style.getPropertyValue("--pl-series"))).toEqual(["var(--data-series-1)", "var(--data-series-2)"]);
    expect(container.querySelector(".pl-lc__point")!.compareDocumentPosition(container.querySelector(".pl-lc__series")!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(css).toMatch(/\.pl-lc__point \{ fill: var\(--pl-series\); stroke: var\(--color-surface-default\); stroke-width: 2; \}/);
  });

  it("the card is placed by transform and the crosshair drawn at x 0 and moved by translateX", () => {
    const { container } = render(<LineChart {...props()} />);
    moveTo(plot(), 3);
    expect(container.querySelector<HTMLElement>(".pl-lc__card")!.style.transform).toMatch(/^translate\(/);
    const line = screen.getByTestId("chart-crosshair");
    expect(line.getAttribute("x1")).toBe("0");
    expect((line as unknown as SVGElement).style.transform).toMatch(/^translateX\(/);
  });

  it("the CSS: transform transitions over fast/standard, the first fade base/enter, the leaving fade fast/exit, no travel under reduced motion", () => {
    expect(css).toMatch(/\.pl-lc__card \{[^}]*transition: transform var\(--motion-duration-fast\) var\(--motion-ease-standard\)/);
    expect(css).toMatch(/\.pl-lc__crosshair \{[^}]*transition: transform var\(--motion-duration-fast\) var\(--motion-ease-standard\)/);
    expect(css).toMatch(/\.pl-lc__plot:not\(\[data-settled\]\) \.pl-lc__card, [^{]*\{ animation: pl-in-fade var\(--motion-duration-base\) var\(--motion-ease-enter\) backwards; \}/);
    expect(css).toMatch(/\.pl-lc__card\[data-flip\] \{ transition: none; \}/);
    expect(css).toMatch(/data-leaving\] \.pl-lc__hover \{ animation: pl-out-fade var\(--motion-duration-fast\) var\(--motion-ease-exit\) forwards; \}/);
    const reduced = /@media \(prefers-reduced-motion: reduce\) \{([^@]*)\}/.exec(css);
    expect(reduced?.[1]).toMatch(/animation-duration: var\(--motion-duration-fast\)/);
    expect(reduced?.[1]).toMatch(/\.pl-lc__card \{ transition: none; \}/);
    expect(reduced?.[1]).toMatch(/\.pl-lc__crosshair \{ transition: none; \}/);
  });

  it("cascade: the reduced-motion block comes after every rule it overrides (same specificity, the later wins)", () => {
    const at = reduced_at();
    const before = (re: RegExp) => [...css.matchAll(re)].map((m) => m.index!);
    // the card's and the crosshair's own transitions, and the first fade
    for (const i of [...before(/^\.pl-lc__card \{/gm), ...before(/^\.pl-lc__crosshair \{/gm), ...before(/^\.pl-lc__plot:not\(\[data-settled\]\)/gm)]) expect(i).toBeLessThan(at);
    expect(css.slice(at).match(/^\.pl-lc__card \{/gm)).toBeNull();
  });

  it("a pointer coming back during the leaving fade does not replay the first fade (data-settled stays)", () => {
    vi.useFakeTimers();
    withAnimations();
    render(<LineChart {...props()} />);
    moveTo(plot(), 3);
    for (const type of ["animationend", "webkitAnimationEnd"]) {
      const end = new Event(type, { bubbles: true });
      Object.defineProperty(end, "animationName", { value: "pl-in-fade" });
      fireEvent(plot(), end);
    }
    expect(plot().dataset["settled"]).toBe("true");
    fireEvent.pointerLeave(plot());
    act(() => void vi.advanceTimersByTime(100));
    expect(plot().dataset["leaving"]).toBe("true");
    moveTo(plot(), 4);
    expect(plot().dataset["leaving"]).toBeUndefined();
    expect(plot().dataset["settled"]).toBe("true");
  });

  it("a change of side turns the card's transition off for that render", () => {
    const { container } = render(<LineChart {...props()} />);
    moveTo(plot(), 1);
    const card = () => container.querySelector<HTMLElement>(".pl-lc__card")!;
    expect(card().dataset["flip"]).toBeUndefined();
    moveTo(plot(), 2);
    expect(card().dataset["flip"]).toBeUndefined();
    moveTo(plot(), 10);
    expect(card().dataset["flip"]).toBe("true");
  });

  it("leaving: still shown at 50 ms, fading from 100 ms, cleared at the end of the fade", () => {
    vi.useFakeTimers();
    withAnimations();
    render(<LineChart {...props()} />);
    moveTo(plot(), 3);
    fireEvent.pointerLeave(plot());
    act(() => void vi.advanceTimersByTime(50));
    expect(plot().dataset["leaving"]).toBeUndefined();
    expect(screen.getByTestId("chart-tooltip")).toBeTruthy();
    act(() => void vi.advanceTimersByTime(50));
    expect(plot().dataset["leaving"]).toBe("true");
    expect(screen.getByTestId("chart-tooltip")).toBeTruthy();
    // React listens to the prefixed name in jsdom and to `animationend` in a browser: send both
    for (const type of ["animationend", "webkitAnimationEnd"]) {
      const end = new Event(type, { bubbles: true });
      Object.defineProperty(end, "animationName", { value: "pl-out-fade" });
      fireEvent(plot(), end);
    }
    expect(screen.queryByTestId("chart-tooltip")).toBeNull();
    expect(plot().dataset["leaving"]).toBeUndefined();
  });

  it("a move at 50 ms cancels the leaving", () => {
    vi.useFakeTimers();
    withAnimations();
    render(<LineChart {...props()} />);
    moveTo(plot(), 3);
    fireEvent.pointerLeave(plot());
    act(() => void vi.advanceTimersByTime(50));
    moveTo(plot(), 4);
    act(() => void vi.advanceTimersByTime(200));
    expect(plot().dataset["leaving"]).toBeUndefined();
    expect(screen.getByTestId("chart-tooltip")).toBeTruthy();
  });

  it("Escape starts the fade at once; where nothing animates the tooltip goes at once", () => {
    vi.useFakeTimers();
    withAnimations();
    const { unmount } = render(<LineChart {...props()} />);
    fireEvent.focus(plot());
    fireEvent.keyDown(plot(), { key: "Escape" });
    expect(plot().dataset["leaving"]).toBe("true");
    unmount();
    vi.restoreAllMocks();
    render(<LineChart {...props()} />);
    moveTo(plot(), 3);
    fireEvent.pointerLeave(plot());
    act(() => void vi.advanceTimersByTime(100));
    expect(screen.queryByTestId("chart-tooltip")).toBeNull();
  });
});

describe("compact ticks and the currency caption", () => {
  const fmt = (n: number) => (n >= 1000 ? `${n / 1000}K` : String(n));
  it("draws the caption once on a 16 px row and shrinks the plot", () => {
    const { container, rerender } = render(<LineChart {...props({ formatY: fmt })} />);
    const plain = parseFloat((container.querySelector(".pl-lc__plot") as HTMLElement).style.height);
    expect(container.querySelector(".pl-lc__caption")).toBeNull();
    rerender(<LineChart {...props({ formatY: fmt, yCaption: "UAH" })} />);
    const cap = container.querySelector(".pl-lc__caption") as HTMLElement;
    expect(cap.textContent).toBe("UAH");
    expect(cap.style.height).toBe("16px");
    expect(parseFloat((container.querySelector(".pl-lc__plot") as HTMLElement).style.height)).toBe(plain - 16);
  });
  it("the plot follows the widest tick label", () => {
    const { container } = render(<LineChart {...props({ formatY: (n) => (n === 0 ? "0" : "-1.25M") })} />);
    const base = container.querySelector("line.pl-lc__base") as SVGLineElement;
    expect(Number(base.getAttribute("x1"))).toBeGreaterThan(40);
  });
});
