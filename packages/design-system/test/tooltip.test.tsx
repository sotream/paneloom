import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IconButton, ShowQuery, TOOLTIP_DELAY_MS, Tooltip } from "../src/index.js";
import { placeTooltip } from "../src/Tooltip.js";
import { readStyle } from "./helpers.js";

describe("Tooltip", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = () => {
    render(
      <Tooltip text="Show query">
        <button type="button">Trigger</button>
      </Tooltip>,
    );
    return screen.getByRole("button", { name: "Trigger" });
  };

  it("Esc closes a tooltip the mouse opened, wherever the focus is", () => {
    const b = setup();
    fireEvent.pointerEnter(b.parentElement as HTMLElement);
    act(() => void vi.advanceTimersByTime(TOOLTIP_DELAY_MS));
    fireEvent.keyDown(document.body, { key: "Escape" });
    act(() => void vi.runAllTimers());
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("one at a time in a group: a hover takes over from a forced one, which returns when it closes", () => {
    render(
      <>
        <Tooltip text="Source" group="g" open>
          <button type="button">A</button>
        </Tooltip>
        <Tooltip text="Time" group="g">
          <button type="button">B</button>
        </Tooltip>
      </>,
    );
    const open = () => screen.queryAllByRole("tooltip").filter((t) => t.dataset["state"] !== "closed").map((t) => t.textContent);
    const anchor = screen.getByRole("button", { name: "B" }).parentElement as HTMLElement;
    fireEvent.pointerEnter(anchor);
    act(() => void vi.advanceTimersByTime(TOOLTIP_DELAY_MS));
    expect(open()).toEqual(["Time"]);
    fireEvent.pointerLeave(anchor);
    act(() => void vi.runAllTimers());
    expect(open()).toEqual(["Source"]);
  });

  it("opens after 500 ms of hover and not before", () => {
    const b = setup();
    fireEvent.pointerEnter(b.parentElement as HTMLElement);
    act(() => void vi.advanceTimersByTime(TOOLTIP_DELAY_MS - 1));
    expect(screen.queryByRole("tooltip")).toBeNull();
    act(() => void vi.advanceTimersByTime(1));
    const tip = screen.getByRole("tooltip");
    expect(tip.textContent).toBe("Show query");
    expect(b.getAttribute("aria-describedby")).toBe(tip.id);
  });

  it("leaving before the delay cancels it, leaving after closes it", () => {
    const b = setup();
    const anchor = b.parentElement as HTMLElement;
    fireEvent.pointerEnter(anchor);
    act(() => void vi.advanceTimersByTime(300));
    fireEvent.pointerLeave(anchor);
    act(() => void vi.advanceTimersByTime(600));
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.pointerEnter(anchor);
    act(() => void vi.advanceTimersByTime(500));
    expect(screen.getByRole("tooltip")).toBeTruthy();
    fireEvent.pointerLeave(anchor);
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(b.getAttribute("aria-describedby")).toBeNull();
  });

  it("opens at once on keyboard focus, closes on blur and on Esc, focus stays", () => {
    const b = setup();
    fireEvent.focus(b);
    expect(screen.getByRole("tooltip")).toBeTruthy();
    fireEvent.keyDown(b, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.focus(b);
    fireEvent.blur(b);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("renders nothing for an empty text", () => {
    render(
      <Tooltip text="">
        <button type="button">Plain</button>
      </Tooltip>,
    );
    const b = screen.getByRole("button", { name: "Plain" });
    fireEvent.focus(b);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("IconButton and a label-less ShowQuery show their name", () => {
    render(
      <>
        <IconButton icon={<i />} aria-label="Edit" />
        <ShowQuery label={false} />
      </>,
    );
    fireEvent.focus(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("tooltip").textContent).toBe("Edit");
    fireEvent.focus(screen.getByRole("button", { name: "Show query" }));
    expect(screen.getAllByRole("tooltip").map((t) => t.textContent)).toContain("Show query");
  });

  it("a label-less ShowQuery with a longer accessible name keeps the tooltip \"Show query\"", () => {
    render(<ShowQuery label={false} ariaLabel="Show query for Leads" />);
    fireEvent.focus(screen.getByRole("button", { name: "Show query for Leads" }));
    expect(screen.getByRole("tooltip").textContent).toBe("Show query");
  });
});

describe("tooltip styles", () => {
  const css = readStyle("tooltip.css");
  it("uses the popover tokens, 24 px height, 240 px width, no arrow", () => {
    for (const v of ["--color-surface-popover", "--color-border-strong", "--radius-control", "--effect-shadow-popover", "--color-text-default"]) expect(css).toContain(`var(${v})`);
    expect(css).toContain("height: 24px");
    expect(css).toContain("max-width: 240px");
    expect(css).not.toMatch(/::before|::after/);
  });
  it("is fixed and above the app's modal layer (--z-modal is 40)", () => {
    expect(css).toMatch(/\.pl-tooltip \{[^}]*position: fixed/);
    expect(Number(/--pl-z-tooltip:\s*(\d+)/.exec(css)?.[1])).toBeGreaterThan(40);
    expect(css).toContain("z-index: var(--pl-z-tooltip)");
  });
});

describe("Tooltip: pointer focus", () => {
  it("a click that focuses the trigger does not open the tooltip at once", () => {
    render(
      <Tooltip text="Edit">
        <button type="button">Click me</button>
      </Tooltip>,
    );
    const b = screen.getByRole("button", { name: "Click me" });
    fireEvent.pointerDown(b);
    fireEvent.focus(b);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("Tooltip: portal and placement", () => {
  const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
  let anchorBox = rect(100, 200, 28, 28);
  const bubbleBox = rect(0, 0, 80, 24);
  beforeEach(() => {
    vi.useFakeTimers();
    anchorBox = rect(100, 200, 28, 28);
    window.innerWidth = 1000;
    window.innerHeight = 800;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return this.getAttribute("role") === "tooltip" ? bubbleBox : this.classList.contains("pl-tooltip-anchor") ? anchorBox : rect(0, 0, 0, 0);
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
  const open = (text = "Show query") => {
    const { container } = render(
      <div data-theme="dark">
        <Tooltip text={text}>
          <button type="button">Trigger</button>
        </Tooltip>
      </div>,
    );
    fireEvent.focus(screen.getByRole("button", { name: "Trigger" }));
    return { container, tip: screen.getByRole("tooltip") };
  };

  it("renders in document.body, not inside the anchor, and aria-describedby still resolves", () => {
    const { container, tip } = open();
    expect(tip.parentElement).toBe(document.body);
    expect(container.contains(tip)).toBe(false);
    const b = screen.getByRole("button", { name: "Trigger" });
    expect(document.getElementById(b.getAttribute("aria-describedby")!)).toBe(tip);
  });

  it("is placed centred above the trigger, 4 px away, and carries the theme of its trigger", () => {
    const { tip } = open();
    expect(tip.style.left).toBe(`${100 + 14 - 40}px`);
    expect(tip.style.top).toBe(`${200 - 4 - 24}px`);
    expect(tip.dataset["side"]).toBe("top");
    expect(tip.getAttribute("data-theme")).toBe("dark");
  });

  it("flips below when there is no room above", () => {
    anchorBox = rect(100, 10, 28, 28);
    const { tip } = open();
    expect(tip.dataset["side"]).toBe("bottom");
    expect(tip.style.top).toBe(`${10 + 28 + 4}px`);
  });

  it("is kept 8 px inside the window on both sides", () => {
    anchorBox = rect(2, 200, 28, 28);
    expect(open().tip.style.left).toBe("8px");
    cleanup();
    anchorBox = rect(990, 200, 28, 28);
    expect(open().tip.style.left).toBe(`${1000 - 8 - 80}px`);
  });

  it("follows the trigger on a scroll of any ancestor and on resize", () => {
    const { tip } = open();
    expect(tip.style.top).toBe("172px");
    anchorBox = rect(100, 300, 28, 28);
    fireEvent.scroll(document.body);
    expect(tip.style.top).toBe("272px");
    anchorBox = rect(100, 350, 28, 28);
    window.dispatchEvent(new Event("resize"));
    expect(tip.style.top).toBe("322px");
  });

  it("stops listening once closed", () => {
    const { tip } = open();
    fireEvent.keyDown(screen.getByRole("button", { name: "Trigger" }), { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    anchorBox = rect(100, 600, 28, 28);
    window.dispatchEvent(new Event("resize"));
    expect(tip.style.top).toBe("172px");
  });

  it("placeTooltip: above, flipped, clamped, and a bubble wider than the window starts at the edge", () => {
    const win = { width: 300, height: 400 };
    expect(placeTooltip(rect(100, 200, 20, 20), { width: 60, height: 24 }, win)).toEqual({ left: 80, top: 172, side: "top" });
    expect(placeTooltip(rect(100, 20, 20, 20), { width: 60, height: 24 }, win).side).toBe("bottom");
    expect(placeTooltip(rect(280, 200, 20, 20), { width: 60, height: 24 }, win).left).toBe(300 - 8 - 60);
    expect(placeTooltip(rect(100, 200, 20, 20), { width: 400, height: 24 }, win).left).toBe(8);
  });
});
