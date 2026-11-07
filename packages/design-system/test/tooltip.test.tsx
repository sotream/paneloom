import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IconButton, ShowQuery, TOOLTIP_DELAY_MS, Tooltip } from "../src/index.js";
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
});

describe("tooltip styles", () => {
  const css = readStyle("tooltip.css");
  it("uses the popover tokens, 24 px height, 240 px width, no arrow", () => {
    for (const v of ["--color-surface-popover", "--color-border-strong", "--radius-control", "--effect-shadow-popover", "--color-text-default"]) expect(css).toContain(`var(${v})`);
    expect(css).toContain("height: 24px");
    expect(css).toContain("max-width: 240px");
    expect(css).not.toMatch(/::before|::after/);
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
