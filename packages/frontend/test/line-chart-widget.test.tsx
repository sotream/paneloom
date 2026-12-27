import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { LineChart } from "../src/canvas/line-chart.js";
import type { RunResult } from "../src/types.js";
import { dataNotes } from "../src/canvas/data-notes.js";

type Line = Extract<Widget, { component: "LineChart" }>;
const measures = ["leads", "deals", "wins", "lost", "stalled", "other"];
const widget = (n: number, h = 4): Line =>
  ({ id: "l", component: "LineChart", layout: { col: 0, row: 0, w: 6, h }, props: { title: "Funnel", showLegend: true }, query: { source: "s", table: "t", measures: measures.slice(0, n).map((m) => ({ agg: "count", alias: m })), dimensions: [{ field: "c", alias: "week", bucket: "week" }], filters: [], orderBy: [], limit: 50 } }) as unknown as Line;
const result = (n: number, partial = false): RunResult => ({
  columns: [{ alias: "week", kind: "dimension", type: "timestamp" }, ...measures.slice(0, n).map((m) => ({ alias: m, kind: "measure" as const, type: "number" }))],
  rows: ["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26"].map((d, i) => ({ week: `${d}T00:00:00.000Z`, ...Object.fromEntries(measures.slice(0, n).map((m, k) => [m, i + k + 1])) })),
  rowCount: 4, truncated: false, durationMs: 1, sql: "", params: [],
  ...(partial && { partialBuckets: { first: false, last: true, from: "2026-01-05", until: "2026-01-28" } }),
});

/** A ResizeObserver that reports one fixed size as soon as an element is observed. */
function observe(width: number, height: number) {
  vi.stubGlobal("ResizeObserver", class { constructor(private cb: (e: unknown[]) => void) {} observe() { this.cb([{ contentRect: { width, height } }]); } disconnect() {} });
}
beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

describe("the line chart widget", () => {
  it("three series in a wide body: end labels, no legend", async () => {
    observe(568, 252);
    const { container } = render(<LineChart widget={widget(3)} result={result(3)} />);
    expect(await screen.findByRole("group", { name: "Funnel: 4 points" })).toBeTruthy();
    expect([...container.querySelectorAll(".pl-lc__end-label")].map((l) => l.textContent)).toEqual(["Leads", "Deals", "Wins"]);
    expect(container.querySelector(".pl-lc-legend")).toBeNull();
  });
  it("three series in a narrow body: a legend", async () => {
    observe(360, 240);
    const { container } = render(<LineChart widget={widget(3)} result={result(3)} />);
    await screen.findByRole("group");
    expect([...container.querySelectorAll(".pl-lc-legend__name")].map((l) => l.textContent)).toEqual(["Leads", "Deals", "Wins"]);
  });
  it('variant "area" is drawn as a plain line: a polyline, no filled shape', async () => {
    observe(568, 252);
    const w = widget(1);
    (w.props as { variant?: string }).variant = "area";
    const { container } = render(<LineChart widget={w} result={result(1)} />);
    await screen.findByRole("group");
    expect(container.querySelectorAll("polyline.pl-lc__line")).toHaveLength(1);
    expect(container.querySelector("path")).toBeNull();
    expect(container.querySelector(".pl-lc__area")).toBeNull();
  });
  it("one series has no legend, even with showLegend", async () => {
    observe(568, 252);
    const { container } = render(<LineChart widget={widget(1)} result={result(1)} />);
    await screen.findByRole("group");
    expect(container.querySelector(".pl-lc-legend")).toBeNull();
    expect(container.querySelector(".pl-lc__end-label")).toBeNull();
  });
  it("six measures: four drawn and a note", async () => {
    observe(568, 252);
    const { container } = render(<LineChart widget={widget(6)} result={result(6)} />);
    await screen.findByRole("group");
    expect(container.querySelectorAll(".pl-lc__series")).toHaveLength(4);
    expect(screen.getByText("Showing 4 of 6 series")).toBeTruthy();
  });
  it("a 6x4 widget whose body is only about 150 px high: end labels and more than two ticks on each axis", async () => {
    observe(676, 150);
    const { container } = render(<LineChart widget={widget(3, 4)} result={result(3)} />);
    await screen.findByRole("group");
    expect(container.querySelectorAll(".pl-lc__end-label")).toHaveLength(3);
    expect(container.querySelectorAll(".pl-lc__grid").length).toBeGreaterThan(1);
    expect(container.querySelectorAll("text.pl-lc__tick").length).toBeGreaterThan(4);
    expect(screen.queryByText(/Showing 1 of/)).toBeNull();
  });
  it("a 4x3 widget: one series and a note when there are more", async () => {
    observe(360, 164);
    const { container } = render(<LineChart widget={widget(3, 3)} result={result(3)} />);
    await screen.findByRole("group");
    expect(container.querySelectorAll(".pl-lc__series")).toHaveLength(1);
    expect(screen.getByText("Showing 1 of 3 series")).toBeTruthy();
  });
  it("the partial end is dashed and hollow", async () => {
    observe(568, 252);
    const { container } = render(<LineChart widget={widget(1)} result={result(1, true)} />);
    await screen.findByRole("group");
    expect(container.querySelectorAll(".pl-lc__line--partial")).toHaveLength(1);
    expect(container.querySelectorAll("circle.pl-lc__hollow")).toHaveLength(1);
  });
  it("two partial buckets: the note names both, the year when the data crosses one", () => {
    const r = { ...result(1), partialBuckets: { first: false, last: true, lastCount: 2, from: "2025-12-05", until: "2026-12-02" } };
    expect(dataNotes(widget(1), r)).toEqual(["Last 2 weeks are partial · data until 2 Dec 2026"]);
    expect(dataNotes(widget(1), { ...r, partialBuckets: { first: true, last: true, lastCount: 2, from: "2026-01-05", until: "2026-01-28" } })).toEqual(["First week and last 2 weeks are partial · data 5 Jan – 28 Jan"]);
    expect(dataNotes(widget(1), { ...r, partialBuckets: { first: false, last: true, lastCount: 2 } })).toEqual(["Last 2 weeks are partial"]);
  });
  it("no ResizeObserver: the 6x4 body of the design", () => {
    const { container } = render(<LineChart widget={widget(1)} result={result(1)} />);
    expect((container.querySelector(".pl-lc") as HTMLElement).style.width).toBe("568px");
  });
});
