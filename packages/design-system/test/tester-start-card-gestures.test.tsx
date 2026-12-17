import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChartBarIcon, DatabaseIcon, HashIcon, ICON_CATALOGUE, IdeaCard, SourceChoiceCard, type IdeaType } from "../src/index.js";

/*
 * Black-box tests of the change start-card-gestures (issue #1108), from its spec deltas (icon-catalogue, controls, dashboard-start-screen).
 * Assertions that fail on main today are `it.fails`; flip them after the implementation merges.
 */

const css = readFileSync(resolve(__dirname, "../src/styles/icon-motion.css"), "utf8");
const hoverMedia = css.slice(css.indexOf("@media (hover: hover)"), css.indexOf("/* The incoming icon"));
const reducedMedia = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
const rulesFor = (block: string, cls: string) => block.split("\n").filter((l) => l.includes(`.pl-gesture--${cls} `) || l.includes(`.pl-gesture--${cls}{`));
const none = () => undefined;

describe("start-card-gestures: HashIcon and ChartBarIcon are action icons", () => {
  it.fails("both are action in the catalogue, neither status", () => {
    expect(ICON_CATALOGUE.HashIcon?.kind).toBe("action");
    expect(ICON_CATALOGUE.ChartBarIcon?.kind).toBe("action");
  });

  it.fails("they render their gesture class, with pl-icon and aria-hidden", () => {
    for (const [El, cls] of [[HashIcon, "pl-gesture--hash"], [ChartBarIcon, "pl-gesture--chart-bar"]] as const) {
      const { container } = render(<El />);
      const svg = container.querySelector("svg")!;
      expect(svg.classList.contains(cls)).toBe(true);
      expect(svg.classList.contains("pl-icon")).toBe(true);
      expect(svg.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("geometry is unchanged: hash is four lines, chart-bar the axis and three bars", () => {
    const hash = render(<HashIcon />).container.querySelector("svg")!;
    expect(hash.children.length).toBe(4);
    expect([...hash.children].every((c) => c.tagName === "line")).toBe(true);
    const bar = render(<ChartBarIcon />).container.querySelector("svg")!;
    expect([...bar.children].map((c) => c.getAttribute("d"))).toEqual(["M3 3v16a2 2 0 0 0 2 2h16", "M7 16h8", "M7 11h12", "M7 6h3"]);
  });
});

describe("start-card-gestures: the stylesheet", () => {
  it.fails("chart-bar: top bar first, then middle, then bottom after one and two staggers; the axis has no rule", () => {
    const r = rulesFor(hoverMedia, "chart-bar");
    const rule = (n: number) => r.filter((l) => l.includes(`:nth-child(${n})`));
    expect(rule(1)).toEqual([]);
    expect(rule(4)).toHaveLength(1);
    expect(rule(4)[0]).toMatch(/pl-gesture-draw/);
    expect(rule(4)[0]).not.toMatch(/--motion-stagger/);
    expect(rule(3)[0]).toMatch(/var\(--motion-stagger\) backwards/);
    expect(rule(2)[0]).toMatch(/calc\(var\(--motion-stagger\) \* 2\) backwards/);
  });

  it.fails("hash: the upright strokes (3, 4) first, then the crossbars (1, 2), each one stagger after the one before; the rules name line", () => {
    const r = rulesFor(hoverMedia, "hash");
    expect(r.length).toBe(4);
    for (const l of r) expect(l).toMatch(/ line:nth-child/);
    const rule = (n: number) => r.find((l) => l.includes(`:nth-child(${n})`))!;
    expect(rule(3)).not.toMatch(/--motion-stagger/);
    expect(rule(4)).toMatch(/var\(--motion-stagger\) backwards/);
    expect(rule(1)).toMatch(/calc\(var\(--motion-stagger\) \* 2\) backwards/);
    expect(rule(2)).toMatch(/calc\(var\(--motion-stagger\) \* 3\) backwards/);
    for (const l of r) expect(l).not.toMatch(/transform|rotate|scale|translate/);
  });

  it.fails("every hover rule of hash and chart-bar has an animation: none twin in the reduced-motion block", () => {
    for (const cls of ["hash", "chart-bar"]) {
      const h = rulesFor(hoverMedia, cls);
      const rd = rulesFor(reducedMedia, cls);
      expect(h.length).toBeGreaterThan(0);
      expect(rd.length).toBe(h.length);
      for (const l of rd) expect(l).toMatch(/animation:\s*none/);
    }
  });

  it.fails("the hover rules of icon gestures cover the idea card and the source choice card, with the same exclusions", () => {
    const gestureRules = hoverMedia.split("\n").filter((l) => /\.pl-gesture--[\w-]+/.test(l) && l.includes(":is(:hover, :focus-visible)") && !l.includes("pl-merged-marker"));
    expect(gestureRules.length).toBeGreaterThan(20);
    for (const l of gestureRules) {
      expect(l, l).toContain(".pl-idea");
      expect(l, l).toContain(".pl-choice-card");
      expect(l, l).toContain(':not(:disabled, [aria-disabled="true"])');
      expect(l, l).toContain(":not([data-quiet])");
    }
  });

  it("no rule for the cards sits outside @media (hover: hover) and the reduced-motion block", () => {
    const before = css.slice(0, css.indexOf("@media (hover: hover)"));
    expect(before).not.toMatch(/\.pl-idea[^{]*\.pl-gesture--/);
    expect(before).not.toMatch(/\.pl-choice-card[^{]*\.pl-gesture--/);
  });

  it.fails("the reduced-motion twins also name the cards", () => {
    const twins = reducedMedia.split("\n").filter((l) => /\.pl-gesture--[\w-]+/.test(l) && l.includes(":is(:hover, :focus-visible)") && !l.includes("pl-merged-marker"));
    expect(twins.length).toBeGreaterThan(20);
    for (const l of twins) expect(l).toContain(".pl-idea");
  });
});

describe("start-card-gestures: the cards", () => {
  const classOf: Record<IdeaType, string> = { KpiCard: "pl-gesture--hash", LineChart: "pl-gesture--chart-line", BarChart: "pl-gesture--chart-bar", DataTable: "pl-gesture--table-2" };
  for (const type of Object.keys(classOf) as IdeaType[])
    (type === "KpiCard" || type === "BarChart" ? it.fails : it)(`an IdeaCard of type ${type} shows a glyph with ${classOf[type]}, hidden from assistive tech`, () => {
      const { container } = render(<IdeaCard type={type} text="Some idea" onSelect={none} />);
      const btn = container.querySelector("button")!;
      const svg = btn.querySelector("svg")!;
      expect(svg.classList.contains(classOf[type])).toBe(true);
      expect(svg.closest("[aria-hidden='true']") ?? svg.getAttribute("aria-hidden")).toBeTruthy();
    });

  it("a SourceChoiceCard with DatabaseIcon keeps the database gesture class", () => {
    const { container } = render(<SourceChoiceCard icon={<DatabaseIcon />} title="Connect a database" description="d" onSelect={none} />);
    expect(container.querySelector("button svg.pl-gesture--database")).not.toBeNull();
  });
});
