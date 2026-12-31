import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DashboardCard, TOOLTIP_DELAY_MS } from "../src/index.js";

const SOURCE = "warehouse_orders_and_refunds_2026";
const card = (over: Partial<Parameters<typeof DashboardCard>[0]> = {}) => (
  <DashboardCard name="Sales" href="#/d1" widgets={[]} widgetCount={0} source={SOURCE} updated="1 h ago" updatedFull="Updated 4 Dec 2026, 14:30" restricted menu={<button type="button">More</button>} {...over} />
);
/** A test DOM has no layout: a box 100 px wide whose text takes `width` px cuts the name when it is above 100. */
const layout = (width: number) => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(100);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (this: HTMLElement) {
    return (this.textContent?.length ?? 0) > 10 ? width : 50;
  });
};
const tip = () => screen.queryByRole("tooltip")?.textContent;
const hover = (selector: string) => {
  fireEvent.pointerEnter(document.querySelector(selector)!.parentElement!);
  act(() => void vi.advanceTimersByTime(TOOLTIP_DELAY_MS));
};

describe("DashboardCard tooltips", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("describes the link by the time, Restricted and the source, and uses no title", () => {
    render(card());
    expect(document.getElementById(screen.getByRole("link", { name: "Sales" }).getAttribute("aria-describedby")!)!.textContent).toBe(`Updated 4 Dec 2026, 14:30, Restricted, ${SOURCE}`);
    expect(document.querySelector("[title]")).toBeNull();
  });

  it("shows the time and lock tooltips on hover", () => {
    vi.useFakeTimers();
    render(card());
    hover(".pl-dcard__time");
    expect(tip()).toBe("Updated 4 Dec 2026, 14:30");
    fireEvent.pointerLeave(document.querySelector(".pl-dcard__time")!.parentElement!);
    act(() => void vi.runAllTimers());
    hover(".pl-dcard__lock");
    expect(screen.getAllByRole("tooltip").at(-1)!.textContent).toBe("Restricted");
  });

  it("a cut source name shows on keyboard focus, closes on Esc and returns at the next focus; the tab stops stay two", async () => {
    layout(200);
    const user = userEvent.setup();
    render(card());
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link"));
    expect(tip()).toBe(SOURCE);
    await user.keyboard("{Escape}");
    expect(document.querySelector('[role="tooltip"][data-state="open"]')).toBeNull();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "More" }));
    await user.tab({ shift: true });
    expect(tip()).toBe(SOURCE);
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(document.body);
  });

  it("a whole source name has no tooltip, on focus or hover", async () => {
    layout(100);
    const user = userEvent.setup();
    render(card());
    await user.tab();
    await user.hover(document.querySelector(".pl-dcard__source")!);
    await act(() => new Promise((r) => setTimeout(r, TOOLTIP_DELAY_MS + 50)));
    expect(tip()).toBeUndefined();
  });

  it("a click on the time, the lock or the source still opens the dashboard", () => {
    const onClick = vi.fn((e: { preventDefault(): void }) => e.preventDefault());
    render(card({ onClick }));
    for (const s of [".pl-dcard__time", ".pl-dcard__lock", ".pl-dcard__source"]) fireEvent.click(document.querySelector(s)!);
    expect(onClick).toHaveBeenCalledTimes(3);
  });
});
