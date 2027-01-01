import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Delta, KpiCard, Sparkline, ThresholdMeter, WidgetShell, computeDelta, computeMeter, sparklineGeometry } from "../src/index.js";
import { readStyle } from "./helpers.js";

const css = readStyle("kpi-card.css");
const rule = (selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`^${escaped} \\{`, "m").exec(css);
  expect(m, selector).not.toBeNull();
  const i = (m as RegExpExecArray).index;
  return css.slice(i, css.indexOf("}", i));
};

describe("computeDelta", () => {
  it("is +4.2% for the example of the designer's card, favourable when higher is better", () => {
    expect(computeDelta(184260, 176850, "higher_is_better")).toEqual({ change: "favourable", direction: "up", text: "+4.2%" });
  });

  it("follows the polarity for a rise of 10 %", () => {
    expect(computeDelta(110, 100, "higher_is_better")).toEqual({ change: "favourable", direction: "up", text: "+10.0%" });
    expect(computeDelta(110, 100, "lower_is_better")).toEqual({ change: "unfavourable", direction: "up", text: "+10.0%" });
    expect(computeDelta(110, 100, "neutral")).toEqual({ change: "neutral", direction: "up", text: "+10.0%" });
  });

  it("a fall that is good: churn going down", () => {
    expect(computeDelta(90, 100, "lower_is_better")).toEqual({ change: "favourable", direction: "down", text: "-10.0%" });
    expect(computeDelta(90, 100, "higher_is_better")).toEqual({ change: "unfavourable", direction: "down", text: "-10.0%" });
  });

  it("defaults to neutral polarity", () => {
    expect(computeDelta(110, 100).change).toBe("neutral");
  });

  it("is none without a usable previous period", () => {
    for (const previous of [undefined, null, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(computeDelta(100, previous, "higher_is_better"), String(previous)).toEqual({ change: "none", direction: "flat", text: "No comparison" });
    }
    expect(computeDelta(undefined, 100).change).toBe("none");
    expect(computeDelta(Number.NaN, 100).change).toBe("none");
  });

  it("is neutral and flat when the change rounds to 0.0 %, with no sign and no minus zero", () => {
    expect(computeDelta(100.02, 100, "higher_is_better")).toEqual({ change: "neutral", direction: "flat", text: "0.0%" });
    expect(computeDelta(99.98, 100, "lower_is_better")).toEqual({ change: "neutral", direction: "flat", text: "0.0%" });
    expect(computeDelta(100, 100).text).toBe("0.0%");
  });

  it("divides by the size of a negative previous value", () => {
    expect(computeDelta(-50, -100, "higher_is_better")).toEqual({ change: "favourable", direction: "up", text: "+50.0%" });
  });

  it("rounds to one decimal", () => {
    expect(computeDelta(101.26, 100).text).toBe("+1.3%");
    expect(computeDelta(98.74, 100).text).toBe("-1.3%");
  });
});

describe("computeDelta: designer answers", () => {
  it("neutral polarity is grey with the arrow of the direction", () => {
    expect(computeDelta(110, 100, "neutral")).toEqual({ change: "neutral", direction: "up", text: "+10.0%" });
    expect(computeDelta(90, 100, "neutral")).toEqual({ change: "neutral", direction: "down", text: "-10.0%" });
  });
  it("a change under 0.5 % is flat, neutral and still signed", () => {
    expect(computeDelta(100.3, 100, "higher_is_better")).toEqual({ change: "neutral", direction: "flat", text: "+0.3%" });
    expect(computeDelta(99.7, 100, "lower_is_better")).toEqual({ change: "neutral", direction: "flat", text: "-0.3%" });
    expect(computeDelta(100.5, 100, "higher_is_better").direction).toBe("up");
    // the boundary is strict: 0.49 % is flat, 0.5 % moves
    expect(computeDelta(100.49, 100, "higher_is_better").direction).toBe("flat");
    expect(computeDelta(99.51, 100, "higher_is_better").direction).toBe("flat");
    expect(computeDelta(99.5, 100, "higher_is_better").direction).toBe("down");
  });
  it("a previous of 0 shows the absolute change with the unit, direction and colour as usual", () => {
    expect(computeDelta(12, 0, "higher_is_better")).toEqual({ change: "favourable", direction: "up", text: "+12" });
    expect(computeDelta(12, 0, "lower_is_better", " users")).toEqual({ change: "unfavourable", direction: "up", text: "+12 users" });
    expect(computeDelta(-3, 0, "neutral")).toEqual({ change: "neutral", direction: "down", text: "-3" });
    expect(computeDelta(0, 0)).toEqual({ change: "neutral", direction: "flat", text: "0" });
  });
  it("renders the absolute change with the comparison text", () => {
    render(<Delta current={12} previous={0} polarity="higher_is_better" comparison="vs Sep" />);
    expect(screen.getByText("+12")).toBeTruthy();
    expect(screen.getByText("vs Sep")).toBeTruthy();
  });
});

describe("ThresholdMeter: unit and max", () => {
  it("a percent metric needs no max; the limit text carries the unit", () => {
    render(<ThresholdMeter current={97.4} limit={85} />);
    expect(screen.getByText("limit 85%")).toBeTruthy();
  });
  it("another unit scales by its max", () => {
    const { container } = render(<ThresholdMeter current={900} limit={800} unit="ms" max={1000} />);
    expect(screen.getByText("limit 800ms")).toBeTruthy();
    expect((container.querySelector(".pl-meter__marker") as HTMLElement).style.left).toBe("80%");
  });
  it("a value over max stops at 100 % and stays above", () => {
    const { container } = render(<ThresholdMeter current={140} limit={85} />);
    expect((container.querySelector(".pl-meter__fill") as HTMLElement).style.width).toBe("100%");
    expect(screen.getByText("Above threshold")).toBeTruthy();
  });
  it("needs max for another unit (type level)", () => {
    // @ts-expect-error unit other than % without max
    const bad = <ThresholdMeter current={1} limit={2} unit="ms" />;
    expect(bad).toBeTruthy();
  });
});

describe("computeMeter", () => {
  it("97.4 against a limit of 85 is above, the fill 97.4 % and the marker at 85 %", () => {
    const m = computeMeter(97.4, 85);
    expect(m.state).toBe("above");
    expect(m.fill).toBeCloseTo(0.974);
    expect(m.marker).toBeCloseTo(0.85);
  });

  it("62 against 85 is below", () => {
    expect(computeMeter(62, 85).state).toBe("below");
  });

  it("exactly at the limit is not above", () => {
    expect(computeMeter(85, 85).state).toBe("below");
  });

  it("clamps the fill and the marker to the track, and scales by max", () => {
    expect(computeMeter(140, 85, 100).fill).toBe(1);
    expect(computeMeter(-5, 85).fill).toBe(0);
    expect(computeMeter(50, 400, 200).marker).toBe(1);
    expect(computeMeter(50, 100, 200)).toEqual({ state: "below", fill: 0.25, marker: 0.5 });
    expect(computeMeter(Number.NaN, 85).fill).toBe(0);
  });
});

describe("sparklineGeometry", () => {
  it("one segment for a full series, ending in the last point", () => {
    const g = sparklineGeometry([1, 2, 3]);
    expect(g.segments).toHaveLength(1);
    expect(g.segments[0]).toHaveLength(3);
    expect(g.last).toEqual({ x: 100, y: 0 });
    expect(g.segments[0]?.[0]).toEqual({ x: 0, y: 100 });
  });

  it("a missing value breaks the line: [1, 2, null, 4, 5] is two segments, and nothing bridges the gap", () => {
    const g = sparklineGeometry([1, 2, null, 4, 5]);
    expect(g.segments).toHaveLength(2);
    expect(g.segments[0]?.map((p) => p.x)).toEqual([0, 25]);
    expect(g.segments[1]?.map((p) => p.x)).toEqual([75, 100]);
  });

  it("a run of one present value draws no segment, but a later run does", () => {
    const g = sparklineGeometry([1, null, 3, 4]);
    expect(g.segments).toHaveLength(1);
    expect(g.segments[0]).toHaveLength(2);
  });

  it("draws nothing for fewer than two present values", () => {
    expect(sparklineGeometry([])).toEqual({ segments: [], last: null });
    expect(sparklineGeometry([5])).toEqual({ segments: [], last: null });
    expect(sparklineGeometry([5, null, null])).toEqual({ segments: [], last: null });
  });

  it("a flat series is a straight line in the middle", () => {
    expect(sparklineGeometry([3, 3, 3]).segments[0]?.map((p) => p.y)).toEqual([50, 50, 50]);
  });

  it("the end dot sits on the last present value, not on a trailing gap", () => {
    expect(sparklineGeometry([1, 5, null]).last).toEqual({ x: 50, y: 0 });
  });
});

describe("Delta", () => {
  it("shows the arrow, the signed number and the comparison", () => {
    const { container } = render(<Delta current={184260} previous={176850} polarity="higher_is_better" comparison="vs Sep" />);
    expect(screen.getByText("+4.2%")).toBeTruthy();
    expect(screen.getByText("vs Sep")).toBeTruthy();
    expect(container.querySelector(".pl-delta--favourable")).not.toBeNull();
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("uses the arrow of the direction: up, down, right", () => {
    const arrows = (cur: number) => {
      const { container, unmount } = render(<Delta current={cur} previous={100} polarity="higher_is_better" />);
      const cls = container.querySelector("svg")?.getAttribute("class") ?? "";
      unmount();
      return cls;
    };
    expect(arrows(110)).toContain("lucide-arrow-up");
    expect(arrows(90)).toContain("lucide-arrow-down");
    expect(arrows(100)).toContain("lucide-arrow-right");
  });

  it("none: the words and no arrow, no comparison text", () => {
    const { container } = render(<Delta current={5} previous={null} comparison="vs Sep" />);
    expect(screen.getByText("No comparison")).toBeTruthy();
    expect(container.querySelector("svg")).toBeNull();
    expect(screen.queryByText("vs Sep")).toBeNull();
  });

  it("showComparison false hides only the comparison text", () => {
    render(<Delta current={110} previous={100} comparison="vs Sep" showComparison={false} />);
    expect(screen.getByText("+10.0%")).toBeTruthy();
    expect(screen.queryByText("vs Sep")).toBeNull();
  });

  it("colours come from the semantic data variables by result", () => {
    expect(rule(".pl-delta--favourable .pl-delta__value")).toContain("var(--data-semantic-favourable)");
    expect(rule(".pl-delta--unfavourable .pl-delta__value")).toContain("var(--data-semantic-unfavourable)");
    expect(rule(".pl-delta--neutral .pl-delta__value")).toContain("var(--data-semantic-neutral)");
    expect(rule(".pl-delta__comparison, .pl-delta__none")).toContain("var(--color-text-subtle)");
  });
});

describe("Sparkline", () => {
  it("renders one polyline per segment and an end dot, hidden from assistive technology", () => {
    const { container } = render(<Sparkline values={[1, 2, null, 4, 5]} />);
    expect(container.querySelectorAll("polyline")).toHaveLength(2);
    expect(container.querySelectorAll(".pl-spark__dot")).toHaveLength(1);
    expect(container.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
  });

  it("draws a line through every point: N values give N coordinates, and the plot has a height of its own", () => {
    for (const n of [2, 3, 8]) {
      const { container, unmount } = render(<Sparkline values={Array.from({ length: n }, (_, i) => i * 2 + 1)} />);
      const points = container.querySelector("polyline")?.getAttribute("points")?.trim().split(/\s+/) ?? [];
      expect(points, `${n} values`).toHaveLength(n);
      unmount();
    }
    // a card with little room (3 columns, 2 rows) must not squeeze the plot to a dot: a minimum height keeps the line visible
    const css = readFileSync(resolve(__dirname, "../src/styles/kpi-card.css"), "utf8");
    expect(css).toMatch(/\.pl-spark \{[^}]*min-height: var\(--space-7\)/);
  });

  it("draws nothing for one value", () => {
    const { container } = render(<Sparkline values={[1]} />);
    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector(".pl-spark__dot")).toBeNull();
  });

  it("is neutral: muted line 1.5 wide that keeps its width, a 6 px dot with a surface ring", () => {
    const line = rule(".pl-spark__line");
    expect(line).toContain("var(--color-icon-muted)");
    expect(line).toContain("stroke-width: 1.5");
    expect(line).toContain("vector-effect: non-scaling-stroke");
    expect(line).toContain("stroke-linecap: round");
    const dot = rule(".pl-spark__dot");
    expect(dot).toContain("width: 6px");
    expect(dot).toContain("var(--color-icon-default)");
    expect(dot).toContain("0 0 0 2px var(--color-surface-default)");
  });
});

describe("ThresholdMeter", () => {
  it("above: the warning icon, the words, the fill and the marker positions", () => {
    const { container } = render(<ThresholdMeter current={97.4} limit={85} />);
    expect(screen.getByText("Above threshold")).toBeTruthy();
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-triangle-alert");
    expect((container.querySelector(".pl-meter__fill") as HTMLElement).style.width).toBe("97.4%");
    expect((container.querySelector(".pl-meter__marker") as HTMLElement).style.left).toBe("85%");
    expect(screen.getByText("limit 85%")).toBeTruthy();
    expect(container.querySelector(".pl-meter--above")).not.toBeNull();
  });

  it("below: neutral, the words, no icon", () => {
    const { container } = render(<ThresholdMeter current={62} limit={85} />);
    expect(screen.getByText("Below threshold")).toBeTruthy();
    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector(".pl-meter--below")).not.toBeNull();
  });

  it("clamps the fill to the track and takes the limit text as given", () => {
    const { container } = render(<ThresholdMeter current={140} limit={85} max={100} limitText="limit 85 %" />);
    expect((container.querySelector(".pl-meter__fill") as HTMLElement).style.width).toBe("100%");
    expect(screen.getByText("limit 85 %")).toBeTruthy();
  });

  it("threshold colour only when crossed: neutral fill and subtle words otherwise", () => {
    expect(rule(".pl-meter__fill")).toContain("var(--data-semantic-neutral)");
    expect(rule(".pl-meter--above .pl-meter__fill")).toContain("var(--data-semantic-threshold)");
    expect(rule(".pl-meter__status")).toContain("var(--color-text-subtle)");
    expect(rule(".pl-meter--above .pl-meter__status")).toContain("var(--data-semantic-threshold)");
    expect(rule(".pl-meter__rail, .pl-meter__fill")).toContain("var(--radius-mark)");
    expect(rule(".pl-meter__rail")).toContain("var(--color-surface-sunken)");
    expect(rule(".pl-meter__marker")).toContain("var(--color-icon-default)");
  });
});

describe("KpiCard", () => {
  const series = [1, 2, 3, 4];

  it("default: the value in kpi-xl, the delta with its comparison, and a sparkline", () => {
    const { container } = render(
      <KpiCard value="$184,260" current={184260} previous={176850} polarity="higher_is_better" comparison="vs Sep" series={series} />,
    );
    expect(screen.getByText("$184,260").className).toContain("pl-t-kpi-xl");
    expect(screen.getByText("+4.2%")).toBeTruthy();
    expect(screen.getByText("vs Sep")).toBeTruthy();
    expect(container.querySelector(".pl-spark")).not.toBeNull();
    expect(container.querySelector(".pl-spark svg")).not.toBeNull();
  });

  it("compact: the value in kpi-m and no sparkline", () => {
    const { container } = render(<KpiCard variant="compact" value="$184,260" current={2} previous={1} series={series} />);
    expect(screen.getByText("$184,260").className).toContain("pl-t-kpi-m");
    expect(container.querySelector(".pl-spark")).toBeNull();
  });

  it("threshold replaces the change row, whatever previous is", () => {
    const { container } = render(<KpiCard value="97.4%" current={97.4} previous={50} threshold={{ limit: 85 }} comparison="vs Sep" />);
    expect(container.querySelector(".pl-meter")).not.toBeNull();
    expect(container.querySelector(".pl-delta")).toBeNull();
    expect(screen.queryByText("vs Sep")).toBeNull();
  });

  it("a threshold without current is an error", () => {
    expect(() => render(<KpiCard value="x" threshold={{ limit: 85 }} />)).toThrow("KpiCard: threshold needs current");
  });

  it("the note sits under the delta, and a gap in the series breaks the line", () => {
    const { container } = render(<KpiCard value="1" current={2} previous={1} notes={["no data Aug"]} series={[1, 2, null, 4, 5]} />);
    const row = container.querySelector(".pl-kpi__row") as HTMLElement;
    expect(row.nextElementSibling!.textContent).toBe("no data Aug");
    expect(within(row).getByText("+100.0%")).toBeTruthy();
    expect(container.querySelectorAll("polyline")).toHaveLength(2);
  });

  it("without any numbers it says there is no comparison and the value stays", () => {
    render(<KpiCard value="1,204" />);
    expect(screen.getByText("1,204")).toBeTruthy();
    expect(screen.getByText("No comparison")).toBeTruthy();
  });

  it("the value is one line that is never cut with an ellipsis and never coloured", () => {
    const v = rule(".pl-kpi__value");
    expect(v).not.toContain("ellipsis");
    expect(v).not.toContain("overflow");
    expect(v).toContain("white-space: nowrap");
    expect(v).toContain("var(--color-text-default)");
    expect(css).not.toMatch(/\.pl-kpi__value[^{]*\{[^}]*semantic/);
  });

  it("under a card width of 260 px the kpi-xl value takes the kpi-m type, by a container query on the card", () => {
    expect(rule(".pl-kpi")).toMatch(/container: kpi \/ inline-size/);
    const q = css.slice(css.indexOf("@container kpi (max-width: 259px)"));
    expect(q).toContain(".pl-kpi__value.pl-t-kpi-xl");
    for (const p of ["font-size", "line-height", "letter-spacing"]) expect(q).toContain(`${p}: var(--typography-kpi-m-${p})`);
  });

  it("shortValue replaces the value only when the full text does not fit the card, and the full text is the tooltip", () => {
    const widths = { twin: 300, box: 200 };
    const dimension = (name: "offsetWidth" | "clientWidth", get: (el: HTMLElement) => number) => Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get() { return get(this as HTMLElement); } });
    dimension("offsetWidth", (el) => (el.classList.contains("pl-kpi__twin") ? widths.twin : 0));
    dimension("clientWidth", (el) => (el.classList.contains("pl-kpi") ? widths.box : 0));
    try {
      const { container, rerender } = render(<KpiCard value="$184,260" shortValue="$184.3K" />);
      expect(container.querySelector(".pl-kpi__value")?.textContent).toBe("$184.3K");
      expect(container.querySelector(".pl-kpi__value")?.getAttribute("tabindex")).toBe("0");
      expect(container.querySelector(".pl-kpi__twin")?.getAttribute("aria-hidden")).toBe("true");
      expect(container.querySelector(".pl-kpi__twin")?.getAttribute("data-text")).toBe("$184,260");
      expect(container.querySelector(".pl-kpi__twin")?.textContent).toBe("");
      widths.twin = 100;
      rerender(<KpiCard value="$184,260" shortValue="$184.3K" variant="compact" />);
      expect(container.querySelector(".pl-kpi__value")?.textContent).toBe("$184,260");
      expect(container.querySelector(".pl-kpi__value")?.getAttribute("tabindex")).toBeNull();
    } finally {
      delete (HTMLElement.prototype as { offsetWidth?: number }).offsetWidth;
      delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
    }
  });

  it("without shortValue there is no twin and the value is whole", () => {
    const { container } = render(<KpiCard value="$184,260" />);
    expect(container.querySelector(".pl-kpi__twin")).toBeNull();
    expect(container.querySelector(".pl-kpi__value")?.textContent).toBe("$184,260");
  });

  it("fills its container and puts space-2 between the parts", () => {
    const k = rule(".pl-kpi");
    expect(k).toContain("width: 100%");
    expect(k).toContain("height: 100%");
    expect(k).toContain("gap: var(--space-2)");
  });
});

describe("KpiCard in a WidgetShell", () => {
  it("is the one body of a ready shell, next to the shell's own title and actions", () => {
    render(
      <WidgetShell title="MRR" period="Oct 2026" body={<KpiCard value="$184,260" current={110} previous={100} polarity="higher_is_better" series={[1, 2, 3]} />} />,
    );
    const shell = screen.getByRole("group", { name: "MRR" });
    expect(within(shell).getByText("$184,260")).toBeTruthy();
    expect(within(shell).getByText("+10.0%")).toBeTruthy();
    expect(within(shell).getAllByRole("button").map((b) => b.textContent)).toEqual([""]);
  });
});

describe("KpiCard valueTitle", () => {
  it("a cut value has a tooltip with the exact value: on keyboard focus at once, closed with Escape, and the value is a tab stop", async () => {
    const user = userEvent.setup();
    render(<KpiCard value="€1,344,500" valueTitle="€1,344,500.00" />);
    const value = screen.getByText("€1,344,500");
    expect(value.tabIndex).toBe(0);
    await user.tab();
    expect(document.activeElement).toBe(value);
    expect(await screen.findByRole("tooltip")).toHaveProperty("textContent", "€1,344,500.00");
    expect(value.getAttribute("aria-describedby")).toBe(screen.getByRole("tooltip").id);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("no valueTitle, or one equal to the value: a plain paragraph with no tab stop", () => {
    const { rerender } = render(<KpiCard value="€12.50" />);
    expect(screen.getByText("€12.50").tabIndex).toBe(-1);
    rerender(<KpiCard value="€12.50" valueTitle="€12.50" />);
    expect(screen.getByText("€12.50").getAttribute("tabindex")).toBeNull();
  });

  it("the focus ring of a focusable value is the control ring with the surface as the gap", () => {
    expect(css).toMatch(/\.pl-kpi__value\[tabindex\]:focus-visible \{[^}]*0 0 0 2px var\(--ring-offset, var\(--color-surface-default\)\), 0 0 0 4px var\(--color-text-default\)/);
    expect(css).not.toMatch(/\.pl-kpi__value[^{]*:focus(?!-visible)/);
  });
});

describe("the notes of a KPI card", () => {
  const notes = ["3 tickets dated after today excluded", "Partial month · data until 2 Dec", "52 of 79 rows have no CSAT score"];
  const card = (props: Partial<Parameters<typeof KpiCard>[0]>) => <KpiCard value="3.76" {...(props as object)} />;
  const note = (c: HTMLElement) => c.querySelector(".pl-kpi__note");
  /** A note that needs `full` px where the clamp gives 28. */
  function tall(full: number, run: () => void) {
    const saved = ["clientHeight", "scrollHeight"].map((k) => [k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)] as const);
    const set = (k: string, v: number) => Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get() { return (this as HTMLElement).classList.contains("pl-kpi__note") ? v : 0; } });
    set("clientHeight", 28);
    set("scrollHeight", full);
    try {
      run();
    } finally {
      for (const [k, d] of saved) {
        if (d) Object.defineProperty(HTMLElement.prototype, k, d);
        else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k];
      }
    }
  }

  it("one note that fits is plain text under the change: no button, no tab stop", () => {
    const { container } = render(card({ notes: [notes[0]!] }));
    expect(note(container)!.textContent).toBe(notes[0]);
    expect(note(container)!.previousElementSibling!.className).toBe("pl-kpi__row");
    expect(note(container)!.getAttribute("tabindex")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("several notes: the first shows, the button counts the others and opens all of them; Escape gives the focus back", async () => {
    const user = userEvent.setup();
    const { container } = render(card({ notes }));
    expect(note(container)!.textContent).toBe(notes[0]);
    const button = screen.getByRole("button", { name: "+2 notes" });
    expect(container.querySelector(".pl-kpi__row")!.contains(button)).toBe(true);
    await user.tab();
    expect(document.activeElement).toBe(button);
    expect(screen.queryByRole("group", { name: "Notes" })).toBeNull();
    await user.keyboard("{Enter}");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect([...screen.getByRole("group", { name: "Notes" }).children].map((c) => c.textContent)).toEqual(notes);
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(button);
    await waitFor(() => expect(screen.queryByRole("group", { name: "Notes" })).toBeNull());
  });

  it("a second press, a press outside and focus leaving close it; a press in it does not, and reaches nothing around the card", async () => {
    const user = userEvent.setup();
    const around = vi.fn();
    render(
      <div onClick={around}>
        {card({ notes })}
        <button type="button">next</button>
      </div>,
    );
    const button = screen.getByRole("button", { name: "+2 notes" });
    const closed = () => waitFor(() => expect(screen.queryByRole("group", { name: "Notes" })).toBeNull());
    await user.click(button);
    await user.click(screen.getByText(notes[2]!));
    expect(screen.getByRole("group", { name: "Notes" })).toBeTruthy();
    // its padding and gaps too: the panel takes the focus, and the press is not cancelled, so the text can be selected
    await user.click(screen.getByRole("group", { name: "Notes" }));
    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Notes" }));
    expect(fireEvent.mouseDown(screen.getByText(notes[2]!))).toBe(true);
    expect(around).not.toHaveBeenCalled();
    await user.click(button);
    await closed();
    await user.click(button);
    await user.click(document.body);
    await closed();
    await user.click(button);
    await user.tab();
    await closed();
  });

  it("the leading notes about rows left out show together and count as shown", () => {
    const { container } = render(card({ notes: [{ text: "54 rows excluded", leftOut: true }, { text: "4 values excluded", leftOut: true }, "Partial month"] }));
    expect(note(container)!.textContent).toBe("54 rows excluded · 4 values excluded");
    expect(screen.getByRole("button", { name: "+1 note" })).toBeTruthy();
  });

  it("low confidence says its reason", () => {
    const { container } = render(card({ notes: [{ text: "With and without VAT", lowConfidence: true }] }));
    expect(note(container)!.textContent).toBe("Low confidence · With and without VAT");
    expect(note(container)!.querySelector(".pl-kpi__low")!.textContent).toBe("Low confidence");
  });

  it("a single note longer than two lines has the button Full note", () => {
    tall(42, () => {
      render(card({ notes: ["a long note"] }));
      expect(screen.getByRole("button", { name: "Full note" })).toBeTruthy();
    });
  });

  it("with a meter the button ends its row and the note is one line under it", () => {
    const { container } = render(card({ current: 90, threshold: { limit: 85 }, notes: ["one", "two"] }));
    expect(container.querySelector(".pl-meter__row")!.lastElementChild!.textContent).toBe("+1 note");
    expect(note(container)!.className).toContain("pl-kpi__note--one");
    expect(container.querySelector(".pl-meter")!.nextElementSibling).toBe(note(container));
  });

  it("the note of an inline card with a sparkline is under both", () => {
    const { container } = render(card({ variant: "inline", series: [1, 2], notes: ["n"] }));
    expect(container.querySelector(".pl-kpi__inline")!.nextElementSibling).toBe(note(container));
  });

  it("two lines, the change whole, the smallest sparkline", () => {
    const css = readStyle("kpi-card.css");
    expect(css).toMatch(/\.pl-kpi__note \{[^}]*-webkit-line-clamp: 2/);
    expect(css).toMatch(/\.pl-kpi__row > \.pl-delta \{ flex: none; \}/);
    expect(css).toMatch(/@container kpi-spark \(max-width: 47\.98px\) \{\s*\.pl-spark__plot \{ display: none; \}/);
    expect(readStyle("widget-shell.css")).toMatch(/:has\(> \.pl-shell__slot > :is\(\.pl-kpi--inline, \.pl-kpi--two-rows\)\) \{ padding-top: 0; padding-bottom: var\(--space-3\); \}/);
    expect(render(card({ twoRows: true, variant: "compact" })).container.querySelector(".pl-kpi--two-rows")).not.toBeNull();
    expect(render(card({})).container.querySelector(".pl-kpi--two-rows")).toBeNull();
  });
});

describe("Sparkline with a partial end", () => {
  const values = [32, 38, 44];
  it("draws the last segment dashed and ends in a hollow dot", () => {
    const { container } = render(<Sparkline values={values} partialEnd />);
    const lines = container.querySelectorAll("polyline");
    expect(lines).toHaveLength(2);
    expect(lines[0]!.getAttribute("points")!.split(" ")).toHaveLength(2);
    expect(lines[1]!.getAttribute("class")).toContain("pl-spark__line--partial");
    expect(lines[1]!.getAttribute("points")!.split(" ")).toHaveLength(2);
    expect(container.querySelector(".pl-spark__dot--hollow")).not.toBeNull();
    expect(rule(".pl-spark__line--partial")).toContain("stroke-dasharray");
  });
  it("is unchanged without it", () => {
    const { container } = render(<Sparkline values={values} />);
    expect(container.querySelectorAll("polyline")).toHaveLength(1);
    expect(container.querySelector(".pl-spark__dot--hollow")).toBeNull();
  });
  it("a card passes it on", () => {
    const { container } = render(<KpiCard value="38" series={values} seriesPartialEnd />);
    expect(container.querySelector(".pl-spark__dot--hollow")).not.toBeNull();
  });
});
