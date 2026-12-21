import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { KpiCard } from "../src/canvas/widgets.js";
import type { RunResult } from "../src/types.js";

const widget = (over: { props?: object; bucket?: boolean; h?: number } = {}) =>
  ({
    id: "mrr",
    component: "KpiCard",
    props: { title: "MRR", ...over.props },
    layout: { col: 0, row: 0, w: 3, h: over.h ?? 3 },
    query: { dimensions: over.bucket === false ? [] : [{ alias: "month", bucket: "month" }], measures: [{ alias: "total" }] },
  }) as never;

const result = (rows: Record<string, unknown>[], dimension = true): RunResult => ({
  columns: [...(dimension ? [{ alias: "month", kind: "dimension" as const, type: "date" }] : []), { alias: "total", kind: "measure" as const, type: "number" }],
  rows,
  rowCount: rows.length,
  truncated: false,
  durationMs: 1,
  sql: "",
  params: [],
});

const NEWEST_FIRST = [
  { month: "2026-11-01", total: 491819 },
  { month: "2026-10-01", total: 469324 },
  { month: "2026-09-01", total: 450000 },
];

describe("KPI row order", () => {
  it("reads newest-first rows in time order: the latest month is current", () => {
    const { container } = render(<KpiCard widget={widget()} result={result(NEWEST_FIRST)} />);
    expect(container.textContent).toContain("491,819");
    expect(container.querySelector('[data-direction="up"]')).toBeTruthy();
    expect(container.textContent).toContain("+4.8%");
  });

  it("gives the same card for oldest-first rows", () => {
    const { container } = render(<KpiCard widget={widget()} result={result([...NEWEST_FIRST].reverse())} />);
    expect(container.textContent).toContain("491,819");
    expect(container.textContent).toContain("+4.8%");
  });

  it("keeps the order returned when there is no time dimension", () => {
    const rows = [{ total: 20 }, { total: 10 }];
    const { container } = render(<KpiCard widget={widget({ bucket: false })} result={result(rows, false)} />);
    expect(container.textContent).toContain("10");
    expect(container.textContent).toContain("-50.0%");
  });
});

describe("KPI polarity", () => {
  const up = [
    { month: "2026-10-01", total: 100 },
    { month: "2026-11-01", total: 120 },
  ];
  it("shows a rise as favourable for higher_is_better", () => {
    const { container } = render(<KpiCard widget={widget({ props: { polarity: "higher_is_better" } })} result={result(up)} />);
    expect(container.querySelector('[data-change="favourable"]')).toBeTruthy();
  });
  it("shows a rise as unfavourable for lower_is_better", () => {
    const { container } = render(<KpiCard widget={widget({ props: { polarity: "lower_is_better" } })} result={result(up)} />);
    expect(container.querySelector('[data-change="unfavourable"]')).toBeTruthy();
  });
  it("is neutral without polarity", () => {
    const { container } = render(<KpiCard widget={widget()} result={result(up)} />);
    expect(container.querySelector('[data-change="neutral"]')).toBeTruthy();
  });
});

describe("navigation links", () => {
  const css = readFileSync(resolve(import.meta.dirname, "../src/ui/ui.css"), "utf8");
  // the links and their line are AppNav and NavItem of the design system
  const nav = readFileSync(resolve(import.meta.dirname, "../../design-system/src/styles/app-nav.css"), "utf8");
  const dsRule = (selector: string) => nav.split("\n").find((l) => l.startsWith(`${selector} {`)) ?? "";
  it("the current section has a 2 px accent line under it, not a filled pill", () => {
    expect(nav).toContain(".pl-nav-item:hover, .pl-nav-item[aria-current=\"page\"] { color: var(--color-text-default); }");
    expect(dsRule(".pl-nav-item")).not.toContain("accent");
    // the link has no fill at rest; its hover fill and line are in `.pl-nav-item:hover` and `::after` (nav-hover-line)
    expect(dsRule(".pl-nav-item")).not.toMatch(/(^|[;{\s])background(-color)?:/);
    expect(dsRule(".pl-appnav__line")).toContain("height: var(--border-width-emphasis)");
    expect(dsRule(".pl-appnav__line")).toContain("background: var(--color-accent-fill)");
    expect(dsRule('.pl-appnav__line[data-ready="true"]')).toContain("var(--motion-duration-fast)");
    expect(css).not.toContain(".nav-line");
  });
});
