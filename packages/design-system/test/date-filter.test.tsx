import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Calendar, CalendarDay, DateFilterPopover, DateRangeFilter, dates, type CalendarProps } from "../src/index.js";
import { readStyle } from "./helpers.js";

const TODAY = "2026-03-26";
const BOUNDS = { min: "2026-01-03", max: "2026-03-25" };
const day = (iso: string) => screen.getByRole("button", { name: dates.dayLabel(iso) });

function Cal({ initial = {}, bounds = BOUNDS as CalendarProps["bounds"], onPick = () => undefined }: { initial?: { from?: string; to?: string }; bounds?: CalendarProps["bounds"]; onPick?: (d: string) => void }) {
  const [r, setR] = useState(initial);
  return <Calendar range={r} bounds={bounds} today={TODAY} onPick={(d) => { onPick(d); setR((x) => (x.from === undefined || x.to !== undefined ? { from: d } : d < x.from ? { from: d, to: x.from } : { from: x.from, to: d })); }} />;
}

describe("CalendarDay", () => {
  it("draws each kind as a class; a blank is not a button", () => {
    const kinds = ["default", "today", "outsideData", "inRange", "rangeStart", "rangeEnd", "rangeSingle"] as const;
    const { container } = render(<>{kinds.map((k) => <CalendarDay key={k} day={12} kind={k} aria-label={k} />)}<CalendarDay day={0} kind="blank" /></>);
    for (const k of kinds) expect(screen.getByRole("button", { name: k }).className).toContain(`pl-cal-day--${k}`);
    expect(container.querySelectorAll("button")).toHaveLength(kinds.length);
    expect(container.querySelector(".pl-cal-day--blank")!.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("Calendar", () => {
  it("opens on the month of the data's last day when nothing is chosen, with six rows of seven cells; the days after the data are outsideData but selectable", async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<Cal onPick={onPick} />);
    expect(screen.getByRole("grid", { name: "March 2026" })).toBeTruthy();
    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(7); // the weekday row and six weeks
    expect(document.querySelectorAll("[role=gridcell]")).toHaveLength(42); // six rows of seven; the blanks are hidden from the accessibility tree
    expect(screen.getAllByRole("gridcell")).toHaveLength(31);
    expect(screen.getAllByRole("button").filter((b) => b.className.includes("pl-cal-day"))).toHaveLength(31); // the blanks are not buttons
    expect(day("2026-03-26").className).toContain("today");
    expect(day("2026-03-30").className).toContain("outsideData");
    expect(day("2026-03-25").className).not.toContain("outsideData");
    await user.click(day("2026-03-30"));
    expect(onPick).toHaveBeenCalledWith("2026-03-30");
    expect(screen.getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]);
  });
  it("opens on the month of the chosen range's start, and with no bounds on today's month", () => {
    render(<Cal initial={{ from: "2026-02-10", to: "2026-02-12" }} />);
    expect(screen.getByRole("grid", { name: "February 2026" })).toBeTruthy();
  });
  it("today's month without bounds", () => {
    render(<Cal bounds={undefined} />);
    expect(screen.getByRole("grid", { name: "March 2026" })).toBeTruthy();
  });
  it("draws the range: start, a band, end; selected days carry aria-selected; today aria-current", () => {
    render(<Cal initial={{ from: "2026-03-02", to: "2026-03-22" }} />);
    expect(day("2026-03-02").className).toContain("rangeStart");
    expect(day("2026-03-10").className).toContain("inRange");
    expect(day("2026-03-22").className).toContain("rangeEnd");
    expect(day("2026-03-23").className).not.toContain("inRange");
    expect(day("2026-03-10").closest("[role=gridcell]")!.getAttribute("aria-selected")).toBe("true");
    expect(day("2026-03-23").closest("[role=gridcell]")!.getAttribute("aria-selected")).toBeNull();
    expect(day("2026-03-26").getAttribute("aria-current")).toBe("date");
  });
  it("one end picked is a single day", () => {
    render(<Cal initial={{ from: "2026-03-02" }} />);
    expect(day("2026-03-02").className).toContain("rangeSingle");
  });
  it("is one tab stop: the focused day, else the first of the month", () => {
    render(<Cal initial={{ from: "2026-03-10" }} />);
    expect(screen.getAllByRole("button").filter((b) => b.className.includes("pl-cal-day") && b.tabIndex === 0)).toEqual([day("2026-03-10")]);
  });
  it("arrows move a day or a week, Home and End the ends of the week; past the month it turns", async () => {
    const user = userEvent.setup();
    render(<Cal initial={{ from: "2026-03-15" }} />); // a Sunday
    day("2026-03-15").focus();
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(day("2026-03-14"));
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(day("2026-03-07"));
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(day("2026-03-02"));
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(day("2026-03-08"));
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}"); // 15, 22, 29, then 5 Apr
    expect(screen.getByRole("grid", { name: "April 2026" })).toBeTruthy();
    expect(document.activeElement).toBe(day("2026-04-05"));
  });
  it("PageDown and PageUp turn the month keeping the day, clamped; ArrowRight on the last day turns it", async () => {
    const user = userEvent.setup();
    render(<Cal initial={{ from: "2026-03-15" }} />);
    day("2026-03-15").focus();
    await user.keyboard("{PageDown}");
    expect(screen.getByRole("grid", { name: "April 2026" })).toBeTruthy();
    expect(document.activeElement).toBe(day("2026-04-15"));
    await user.keyboard("{PageUp}{PageUp}");
    expect(screen.getByRole("grid", { name: "February 2026" })).toBeTruthy();
    expect(document.activeElement).toBe(day("2026-02-15"));
  });
  it("PageDown from 31 Mar clamps to 30 Apr; ArrowRight from 31 Mar goes to 1 Apr", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Cal initial={{ from: "2026-03-31" }} />);
    day("2026-03-31").focus();
    await user.keyboard("{PageDown}");
    expect(document.activeElement).toBe(day("2026-04-30"));
    unmount();
    render(<Cal initial={{ from: "2026-03-31" }} />);
    day("2026-03-31").focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("grid", { name: "April 2026" })).toBeTruthy();
    expect(document.activeElement).toBe(day("2026-04-01"));
  });
  it("the range by keyboard: Enter on 2 Mar, move, Enter on 22 Mar", async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<Cal initial={{ from: "2026-03-02" }} onPick={onPick} />);
    day("2026-03-02").focus();
    await user.keyboard("{Enter}");
    expect(onPick).toHaveBeenLastCalledWith("2026-03-02");
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}"); // 9, 16, 23
    await user.keyboard("{ArrowUp}{Enter}"); // 16
    expect(onPick).toHaveBeenLastCalledWith("2026-03-16");
  });
  it("the month buttons turn the month without taking the focus", async () => {
    const user = userEvent.setup();
    render(<Cal />);
    await user.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByRole("grid", { name: "April 2026" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Previous month" }));
    await user.click(screen.getByRole("button", { name: "Previous month" }));
    expect(screen.getByRole("grid", { name: "February 2026" })).toBeTruthy();
  });
});

function Popover({ value, onApply = () => undefined, onCancel = () => undefined }: { value?: dates.DateRangeValue; onApply?: (v: dates.DateRangeValue | undefined) => void; onCancel?: () => void }) {
  return <DateFilterPopover label="Date" value={value} bounds={BOUNDS} dataCaption="Data covers 3 Jan – 25 Mar 2026" today={TODAY} onApply={onApply} onCancel={onCancel} />;
}

describe("DateFilterPopover", () => {
  it("is a dialog with a listbox of eight presets, a grid, the caption and a footer", () => {
    render(<Popover />);
    expect(screen.getByRole("dialog", { name: "Date" })).toBeTruthy();
    expect(within(screen.getByRole("listbox", { name: "Presets" })).getAllByRole("option").map((o) => o.textContent)).toEqual(["Per widget", "Last 7 days", "Last 30 days", "Last 90 days", "This month", "Last month", "This quarter", "Year to date"]);
    expect(screen.getByRole("grid")).toBeTruthy();
    expect(screen.getByText("Data covers 3 Jan – 25 Mar 2026")).toBeTruthy();
    expect(screen.getByText("Pick a start date")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("a preset applies at once with its range", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<Popover onApply={onApply} />);
    await user.click(screen.getByRole("option", { name: "Last 30 days" }));
    expect(onApply).toHaveBeenCalledWith({ preset: "last_30_days", from: "2026-02-25", to: "2026-03-26" });
    await user.click(screen.getByRole("option", { name: "Per widget" }));
    expect(onApply).toHaveBeenLastCalledWith(undefined);
  });
  it("the applied preset has the check and aria-selected; a custom range has none", () => {
    const { unmount } = render(<Popover value={{ preset: "last_7_days", from: "2026-03-20", to: "2026-03-26" }} />);
    const sel = screen.getAllByRole("option").filter((o) => o.getAttribute("aria-selected") === "true");
    expect(sel.map((o) => o.textContent)).toEqual(["Last 7 days"]);
    expect(sel[0]!.querySelector("svg")).not.toBeNull();
    unmount();
    render(<Popover value={{ from: "2026-03-02", to: "2026-03-22" }} />);
    expect(screen.getAllByRole("option").filter((o) => o.getAttribute("aria-selected") === "true")).toHaveLength(0);
    expect(screen.getByText("2 – 22 Mar 2026 · 21 days")).toBeTruthy();
  });
  it("a custom range: the first click says Pick an end date and keeps Apply off; the second enables it; Apply sends the range with no preset", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<Popover onApply={onApply} />);
    await user.click(day("2026-03-02"));
    expect(screen.getByText("Pick an end date")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(day("2026-03-22"));
    expect(screen.getByText("2 – 22 Mar 2026 · 21 days")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith({ from: "2026-03-02", to: "2026-03-22" });
  });
  it("a click before the start swaps the ends", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<Popover onApply={onApply} />);
    await user.click(day("2026-03-22"));
    await user.click(day("2026-03-02"));
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith({ from: "2026-03-02", to: "2026-03-22" });
  });
  it("a third click starts a new range", async () => {
    const user = userEvent.setup();
    render(<Popover />);
    await user.click(day("2026-03-02"));
    await user.click(day("2026-03-22"));
    await user.click(day("2026-03-10"));
    expect(screen.getByText("Pick an end date")).toBeTruthy();
  });
  it("Cancel and Esc close without applying", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    const onCancel = vi.fn();
    render(<Popover onApply={onApply} onCancel={onCancel} />);
    await user.click(day("2026-03-02"));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onApply).not.toHaveBeenCalled();
  });
  it("the presets are one tab stop with arrows, Home and End, and Enter applies; focus starts on the applied one", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<Popover value={{ preset: "last_7_days", from: "2026-03-20", to: "2026-03-26" }} onApply={onApply} />);
    expect(document.activeElement).toBe(screen.getByRole("option", { name: "Last 7 days" }));
    expect(screen.getAllByRole("option").filter((o) => o.tabIndex === 0)).toHaveLength(1);
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("option", { name: "Last 90 days" }));
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(screen.getByRole("option", { name: "Year to date" }));
    await user.keyboard("{Home}{Enter}");
    expect(onApply).toHaveBeenCalledWith(undefined);
  });
  it("the calendar opens on the applied range's month", () => {
    render(<Popover value={{ from: "2026-02-10", to: "2026-02-12" }} />);
    expect(screen.getByRole("grid", { name: "February 2026" })).toBeTruthy();
  });
});

function Filter({ initial, onChange = () => undefined }: { initial?: dates.DateRangeValue; onChange?: (v: dates.DateRangeValue | undefined) => void }) {
  const [v, setV] = useState(initial);
  return <><DateRangeFilter label="Date" value={v} onChange={(x) => { setV(x); onChange(x); }} bounds={BOUNDS} dataCaption="Data covers 3 Jan – 25 Mar 2026" today={TODAY} /><button>next</button></>;
}

describe("DateRangeFilter", () => {
  it("says Per widget with no value, the preset's name, or the range; it is a button with aria-haspopup dialog", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Filter onChange={onChange} />);
    const t = screen.getByRole("button", { name: "Date Per widget" });
    expect(t.getAttribute("aria-haspopup")).toBe("dialog");
    expect(t.getAttribute("aria-expanded")).toBe("false");
    await user.click(t);
    expect(t.getAttribute("aria-expanded")).toBe("true");
    await user.click(screen.getByRole("option", { name: "Last 7 days" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onChange).toHaveBeenCalledWith({ preset: "last_7_days", from: "2026-03-20", to: "2026-03-26" });
    expect(screen.getByRole("button", { name: "Date Last 7 days" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Date Last 7 days" }));
    await user.click(day("2026-03-02"));
    await user.click(day("2026-03-22"));
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(screen.getByRole("button", { name: "Date 2 – 22 Mar 2026" })).toBeTruthy();
  });
  it("Esc returns the focus to the trigger; Tab out closes it and discards a half-made range", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Filter onChange={onChange} />);
    const t = screen.getByRole("button", { name: "Date Per widget" });
    await user.click(t);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(t);
    await user.keyboard("{Enter}");
    await user.click(day("2026-03-02"));
    screen.getByRole("button", { name: "Cancel" }).focus();
    await user.tab(); // Apply is disabled: the next stop is outside the filter
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
  it("a click outside closes it", async () => {
    const user = userEvent.setup();
    render(<><Filter /><p>outside</p></>);
    await user.click(screen.getByRole("button", { name: "Date Per widget" }));
    await user.click(screen.getByText("outside"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("the popover sets the ring gap to its own colour; the days use the new tokens", () => {
    const css = readStyle("date-filter.css");
    expect(css).toMatch(/\.pl-date-popover \{[^}]*--ring-offset: var\(--color-surface-popover\)/);
    expect(css).toMatch(/\.pl-cal-day--today \{[^}]*border: 1px solid var\(--color-border-control\)/);
    expect(css).toMatch(/\.pl-cal-day--inRange \{[^}]*background: var\(--color-accent-wash\)/);
    expect(css).toMatch(/\.pl-cal-day--rangeStart[^{]*\{[^}]*background: var\(--color-accent-fill\)/);
  });
});
