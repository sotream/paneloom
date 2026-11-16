import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BarChart, LineChart, Tooltip, WidgetShell, TOOLTIP_DELAY_MS, usePresence } from "../src/index.js";
import { rowKeys } from "../src/BarChart.js";

/** jsdom has no stylesheet: say that every element has an animation attached, as it has in the browser. */
const withAnimations = (timing: { animationDuration?: string; animationDelay?: string } = {}) => {
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
    const style = real(el, pseudo);
    return new Proxy(style, {
      get: (t, k) => (k === "animationName" ? "pl-out-fade" : typeof k === "string" && k in timing ? timing[k as keyof typeof timing] : typeof Reflect.get(t, k, t) === "function" ? (Reflect.get(t, k, t) as () => unknown).bind(t) : Reflect.get(t, k, t)),
    });
  });
};
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** React listens to the prefixed name in jsdom (its style object has a prefixed `animation`), to `animationend` in a browser: send both. */
const animationEnd = (el: Element) => {
  for (const type of ["animationend", "webkitAnimationEnd"]) fireEvent(el, new Event(type, { bubbles: true }));
};

function Probe({ initial = true }: { initial?: boolean }) {
  const [open, setOpen] = useState(initial);
  const p = usePresence<HTMLDivElement>(open);
  return (
    <>
      <button type="button" onClick={() => setOpen(!open)}>toggle</button>
      {p.mounted && (
        <div data-testid="el" ref={p.ref} data-state={p.state} onAnimationEnd={p.onAnimationEnd}>
          <span data-testid="child" />
        </div>
      )}
    </>
  );
}

describe("usePresence: the enter/exit helper", () => {
  it("is open and mounted while open", () => {
    render(<Probe />);
    expect(screen.getByTestId("el").getAttribute("data-state")).toBe("open");
  });

  it("closing marks it closed and keeps it until its own animationend", () => {
    withAnimations();
    render(<Probe />);
    fireEvent.click(screen.getByText("toggle"));
    const el = screen.getByTestId("el");
    expect(el.getAttribute("data-state")).toBe("closed");
    animationEnd(screen.getByTestId("child")); // a child's animation does not count
    expect(screen.queryByTestId("el")).not.toBeNull();
    animationEnd(el);
    expect(screen.queryByTestId("el")).toBeNull();
  });

  it("opening again during the exit keeps the element and starts the enter", () => {
    withAnimations();
    render(<Probe />);
    fireEvent.click(screen.getByText("toggle"));
    fireEvent.click(screen.getByText("toggle"));
    expect(screen.getByTestId("el").getAttribute("data-state")).toBe("open");
    animationEnd(screen.getByTestId("el"));
    expect(screen.queryByTestId("el")).not.toBeNull();
  });

  it("unmounts on animationcancel", () => {
    withAnimations();
    render(<Probe />);
    fireEvent.click(screen.getByText("toggle"));
    fireEvent(screen.getByTestId("el"), new Event("animationcancel"));
    expect(screen.queryByTestId("el")).toBeNull();
  });

  it("unmounts after the fast duration plus 100 ms when animationend never comes", () => {
    vi.useFakeTimers();
    try {
      withAnimations();
      render(<Probe />);
      fireEvent.click(screen.getByText("toggle"));
      act(() => void vi.advanceTimersByTime(219));
      expect(screen.queryByTestId("el")).not.toBeNull();
      act(() => void vi.advanceTimersByTime(2));
      expect(screen.queryByTestId("el")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("ignores the animationcancel of a child", () => {
    withAnimations();
    render(<Probe />);
    fireEvent.click(screen.getByText("toggle"));
    fireEvent(screen.getByTestId("child"), new Event("animationcancel", { bubbles: true }));
    expect(screen.queryByTestId("el")).not.toBeNull();
  });

  it("waits for the element's own duration plus delay (the longest of a list) plus 100 ms", () => {
    vi.useFakeTimers();
    try {
      withAnimations({ animationDuration: "0.2s, 320ms", animationDelay: "0s, 60ms" });
      render(<Probe />);
      fireEvent.click(screen.getByText("toggle"));
      act(() => void vi.advanceTimersByTime(479));
      expect(screen.queryByTestId("el")).not.toBeNull();
      act(() => void vi.advanceTimersByTime(2));
      expect(screen.queryByTestId("el")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("where nothing animates (no stylesheet) closing unmounts at once", () => {
    render(<Probe />);
    fireEvent.click(screen.getByText("toggle"));
    expect(screen.queryByTestId("el")).toBeNull();
  });

  it("opening mounts a closed one", () => {
    render(<Probe initial={false} />);
    expect(screen.queryByTestId("el")).toBeNull();
    fireEvent.click(screen.getByText("toggle"));
    expect(screen.getByTestId("el").getAttribute("data-state")).toBe("open");
  });
});

describe("Tooltip exit", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("stays in the document, closed, until its exit has finished", () => {
    withAnimations();
    render(<Tooltip text="Hint"><button type="button">Trigger</button></Tooltip>);
    const anchor = screen.getByRole("button").parentElement as HTMLElement;
    fireEvent.pointerEnter(anchor);
    act(() => void vi.advanceTimersByTime(TOOLTIP_DELAY_MS));
    expect(screen.getByRole("tooltip").getAttribute("data-state")).toBe("open");
    fireEvent.pointerLeave(anchor);
    const tip = screen.getByRole("tooltip");
    expect(tip.getAttribute("data-state")).toBe("closed");
    expect(screen.getByRole("button").getAttribute("aria-describedby")).toBeNull();
    animationEnd(tip);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("WidgetShell appear", () => {
  const body = <p>content</p>;
  const slot = () => screen.getByText("content").parentElement as HTMLElement;

  it("a first appearance is a rise with its stagger step; the step is at most 4", () => {
    const { rerender } = render(<WidgetShell title="T" body={body} appear="rise" staggerIndex={2} />);
    expect(slot().className).toContain("pl-appear");
    expect(slot().className).not.toContain("pl-appear--fade");
    expect(slot().style.getPropertyValue("--stagger-index")).toBe("2");
    rerender(<WidgetShell title="T" body={body} appear="rise" staggerIndex={5} />);
    expect(slot().style.getPropertyValue("--stagger-index")).toBe("4");
  });

  it("new data after a run is a fade with no stagger", () => {
    render(<WidgetShell title="T" body={body} appear="fade" staggerIndex={2} />);
    expect(slot().className).toContain("pl-appear--fade");
    expect(slot().style.getPropertyValue("--stagger-index")).toBe("");
  });

  it("without `appear` nothing animates", () => {
    render(<WidgetShell title="T" body={body} />);
    expect(slot().className).toBe("pl-shell__slot");
  });

  it("the skeleton of an assembling widget cross-fades out while the content is already there", () => {
    withAnimations();
    const { container, rerender } = render(<WidgetShell title="T" state="assembling" />);
    expect(container.querySelector(".pl-leave")).toBeNull();
    rerender(<WidgetShell title="T" state="ready" body={body} appear="rise" />);
    expect(screen.getByText("content")).toBeTruthy(); // never held back
    const ghost = container.querySelector(".pl-leave") as HTMLElement;
    expect(ghost.getAttribute("aria-hidden")).toBe("true");
    animationEnd(ghost);
    expect(container.querySelector(".pl-leave")).toBeNull();
  });

  it("the highlight wash is separate from selected and reports the end of each phase", () => {
    const end = vi.fn();
    const { container, rerender } = render(<WidgetShell title="T" body={body} selected highlight="in" onHighlightEnd={end} />);
    const wash = container.querySelector(".pl-shell__wash") as HTMLElement;
    expect(wash.getAttribute("data-phase")).toBe("in");
    expect(container.querySelector(".pl-shell--selected")).not.toBeNull();
    animationEnd(wash);
    expect(end).toHaveBeenCalledWith("in");
    rerender(<WidgetShell title="T" body={body} selected highlight="out" onHighlightEnd={end} />);
    animationEnd(container.querySelector(".pl-shell__wash") as HTMLElement);
    expect(end).toHaveBeenLastCalledWith("out");
    rerender(<WidgetShell title="T" body={body} selected />);
    expect(container.querySelector(".pl-shell__wash")).toBeNull();
    expect(container.querySelector(".pl-shell--selected")).not.toBeNull();
  });
});

describe("first draw", () => {
  it("the bar chart grows its bars only when asked", () => {
    const rows = [{ category: "A", value: "2", amount: 2 }];
    const { container, rerender } = render(<BarChart rows={rows} draw />);
    expect(container.querySelector(".pl-bar-chart--grow")).not.toBeNull();
    rerender(<BarChart rows={rows} />);
    expect(container.querySelector(".pl-bar-chart--grow")).toBeNull();
  });

  it("the line chart draws only when asked", () => {
    const base = { width: 300, height: 200, series: [{ name: "S", values: [1, 2, 3], texts: ["1", "2", "3"] }], xLabels: ["a", "b", "c"], titles: ["a", "b", "c"], formatY: String, ariaLabel: "line" };
    const { container, rerender } = render(<LineChart {...base} draw />);
    expect(container.querySelector(".pl-lc--draw")).not.toBeNull();
    rerender(<LineChart {...base} />);
    expect(container.querySelector(".pl-lc--draw")).toBeNull();
  });
});

describe("bar sort", () => {
  const A = { category: "A", value: "3", amount: 3 };
  const B = { category: "B", value: "2", amount: 2 };
  const order = (c: HTMLElement) => [...c.querySelectorAll(".pl-bar-row")].map((r) => r.getAttribute("aria-label"));

  it("rowKeys is the category, numbered when it repeats", () => {
    expect(rowKeys([{ category: "A" }, { category: "B" }, { category: "A" }])).toEqual(["A", "B", "A\u00001"]);
  });

  it("a reorder keeps the same row elements (so they can move)", () => {
    const { container, rerender } = render(<BarChart rows={[A, B]} />);
    const [a] = [...container.querySelectorAll(".pl-bar-row")];
    rerender(<BarChart rows={[B, A]} />);
    expect(order(container)).toEqual(["B, 2", "A, 3"]);
    expect(container.querySelectorAll(".pl-bar-row")[1]).toBe(a);
  });

  describe("under reduced motion", () => {
    const media = (matches: boolean) => vi.stubGlobal("matchMedia", (q: string) => ({ matches, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));

    it("fades out the old order, places the new, fades in; no bar moves", () => {
      media(true);
      withAnimations();
      const { container, rerender } = render(<BarChart rows={[A, B]} />);
      rerender(<BarChart rows={[B, A]} />);
      const rows = container.querySelector(".pl-bar-chart__rows") as HTMLElement;
      expect(rows.getAttribute("data-phase")).toBe("out");
      expect(order(container)).toEqual(["A, 3", "B, 2"]); // still the old order while it fades out
      expect(container.querySelector(".pl-bar-row--moving")).toBeNull();
      animationEnd(rows);
      expect(rows.getAttribute("data-phase")).toBe("in");
      expect(order(container)).toEqual(["B, 2", "A, 3"]); // placed at once
      animationEnd(rows);
      expect(rows.getAttribute("data-phase")).toBeNull();
    });

    it("different data is not a sort: it shows at once", () => {
      media(true);
      withAnimations();
      const { container, rerender } = render(<BarChart rows={[A, B]} />);
      rerender(<BarChart rows={[{ category: "C", value: "9", amount: 9 }]} />);
      expect(container.querySelector(".pl-bar-chart__rows")?.getAttribute("data-phase")).toBeNull();
      expect(order(container)).toEqual(["C, 9"]);
    });
  });
});
