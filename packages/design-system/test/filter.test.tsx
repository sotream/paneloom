import { fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { FilterBar, FilterMultiSelect, FilterOption, FilterSelect, FilterTrigger, sortValues, triggerValue } from "../src/index.js";
import { readStyle } from "./helpers.js";

const OPTS = ["ann", "bob", "cy"].map((v) => ({ value: v, label: v }));

function One({ initial, onChange = () => undefined }: { initial?: string; onChange?: (v: string | undefined) => void }) {
  const [v, setV] = useState<string | undefined>(initial);
  return <FilterSelect label="Owner" options={OPTS} value={v} onChange={(x) => { setV(x); onChange(x); }} />;
}

describe("value order and trigger text", () => {
  it("sorts alphabetically, numbers by size, case ignored", () => {
    expect(sortValues(["Pro", "enterprise", "Free", "10", "9"])).toEqual(["9", "10", "enterprise", "Free", "Pro"]);
  });
  it("says All, the names, or n of m", () => {
    expect(triggerValue([], 5)).toBe("All");
    expect(triggerValue(["Pro", "Enterprise"], 5)).toBe("Pro, Enterprise");
    expect(triggerValue(["a", "b", "c"], 7)).toBe("3 of 7");
    expect(triggerValue(["a very long value name", "another long name"], 7)).toBe("2 of 7");
  });
});

describe("FilterSelect (single choice)", () => {
  it("is a select-only combobox over a listbox, with no footer", async () => {
    const user = userEvent.setup();
    render(<One initial="ann" />);
    const t = screen.getByRole("combobox", { name: "Owner" });
    expect(t.getAttribute("aria-haspopup")).toBe("listbox");
    expect(t.getAttribute("aria-expanded")).toBe("false");
    await user.click(t);
    expect(t.getAttribute("aria-expanded")).toBe("true");
    const list = screen.getByRole("listbox", { name: "Owner" });
    const opts = screen.getAllByRole("option");
    expect(opts.map((o) => o.textContent)).toEqual(["All", "ann", "bob", "cy"]);
    expect(opts[1]!.getAttribute("aria-selected")).toBe("true");
    expect(t.getAttribute("aria-activedescendant")).toBe(opts[1]!.id);
    expect(list.querySelector("svg")).not.toBeNull(); // the check
    expect(screen.queryByRole("button", { name: "Apply" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
  });

  it("chooses and closes on a click, and All clears", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<One onChange={onChange} />);
    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByRole("option", { name: "bob" }));
    expect(onChange).toHaveBeenLastCalledWith("bob");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("combobox").textContent).toContain("Owner");
    expect(screen.getByRole("combobox").textContent).toContain("bob");
    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByRole("option", { name: "All" }));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(screen.getByRole("combobox").textContent).toContain("All");
  });

  it("opens and chooses by keyboard, without wrapping", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<One onChange={onChange} />);
    screen.getByRole("combobox").focus();
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenCalledWith("ann");
    expect(document.activeElement).toBe(screen.getByRole("combobox"));
    await user.keyboard("{ArrowDown}{End}{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenLastCalledWith("cy");
    await user.keyboard("{Enter}{Home}{Enter}");
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it("moves the highlight to the next item that starts with the letter typed", async () => {
    const user = userEvent.setup();
    render(<One />);
    screen.getByRole("combobox").focus();
    await user.keyboard("{Enter}c");
    expect(screen.getByRole("combobox").getAttribute("aria-activedescendant")).toBe(screen.getByRole("option", { name: "cy" }).id);
  });

  it("has one highlight for the pointer and the arrow keys", async () => {
    const user = userEvent.setup();
    render(<One />);
    screen.getByRole("combobox").focus();
    await user.keyboard("{Enter}");
    fireEvent.mouseMove(screen.getByRole("option", { name: "bob" }));
    await user.keyboard("{ArrowDown}");
    const hi = document.querySelectorAll(".pl-filter-menu-item--highlighted");
    expect(hi).toHaveLength(1);
    expect(hi[0]!.textContent).toContain("cy");
  });

  it("Esc and Tab close with no change", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<One initial="ann" onChange={onChange} />);
    screen.getByRole("combobox").focus();
    await user.keyboard("{Enter}{ArrowDown}{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("combobox"));
    await user.keyboard("{Enter}{ArrowDown}{Tab}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("closes on a click outside", async () => {
    const user = userEvent.setup();
    render(<><One /><p>outside</p></>);
    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByText("outside"));
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("scrolls after 8 items", async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 12 }, (_, i) => ({ value: `v${i}`, label: `v${i}` }));
    render(<FilterSelect label="Plan" options={many} value={undefined} onChange={() => undefined} />);
    await user.click(screen.getByRole("combobox"));
    expect(screen.getByRole("listbox").getAttribute("style")).toContain("calc(8 * var(--size-control-m)");
  });

  it("is disabled with its reason when there is nothing to choose", () => {
    render(<FilterSelect label="Plan" options={[]} value={undefined} onChange={() => undefined} unavailable="No values" />);
    const t = screen.getByRole("combobox", { name: "Plan No values" });
    expect((t) as HTMLButtonElement).toHaveProperty("disabled", true);
    expect(t.querySelector("svg")).toBeNull();
  });
});

function Many({ initial = [], onApply = () => undefined }: { initial?: string[]; onApply?: (v: string[]) => void }) {
  const [v, setV] = useState<string[]>(initial);
  return <FilterMultiSelect label="Plan" options={["Enterprise", "Free", "Pro", "Team", "Trial"].map((x) => ({ value: x, label: x }))} value={v} onApply={(x) => { setV(x); onApply(x); }} />;
}

describe("FilterMultiSelect (several values)", () => {
  it("keeps the draft until Apply", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<Many onApply={onApply} />);
    const t = screen.getByRole("button", { name: "Plan All" });
    expect(t.getAttribute("aria-haspopup")).toBe("dialog");
    await user.click(t);
    expect(screen.getByRole("dialog", { name: "Plan" })).toBeTruthy();
    await user.click(screen.getByRole("checkbox", { name: "Pro" }));
    await user.click(screen.getByRole("checkbox", { name: "Enterprise" }));
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByText("2 of 5 selected")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Select all" }).getAttribute("aria-checked")).toBe("mixed");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith(["Enterprise", "Pro"]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Plan Enterprise, Pro" })).toBeTruthy();
  });

  it("Select all chooses all, then none; Clear empties the draft without applying", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<Many onApply={onApply} />);
    await user.click(screen.getByRole("button", { name: /Plan/ }));
    const all = screen.getByRole("checkbox", { name: "Select all" });
    await user.click(all);
    expect(all.getAttribute("aria-checked")).toBe("true");
    await user.click(all);
    expect(all.getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText("None selected")).toBeTruthy();
    await user.click(screen.getByRole("checkbox", { name: "Free" }));
    const clear = screen.getByRole("button", { name: "Clear" });
    expect(clear.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    await user.click(clear);
    expect(screen.getByText("None selected")).toBeTruthy();
    expect(onApply).not.toHaveBeenCalled();
  });

  it("Esc discards the draft and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<Many initial={["Free"]} onApply={onApply} />);
    await user.click(screen.getByRole("button", { name: /Plan/ }));
    await user.click(screen.getByRole("checkbox", { name: "Pro" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Plan Free" }));
    expect(onApply).not.toHaveBeenCalled();
  });

  it("opens on the first chosen row, moves by arrows, toggles with Space and applies with Enter", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<Many initial={["Free"]} onApply={onApply} />);
    screen.getByRole("button", { name: /Plan/ }).focus();
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("checkbox", { name: "Free" }));
    await user.keyboard("{ArrowDown} {Enter}");
    expect(onApply).toHaveBeenCalledWith(["Free", "Pro"]);
  });

  it("rows are one tab stop and Tab out of Apply closes it", async () => {
    const user = userEvent.setup();
    render(<><Many /><button>next</button></>);
    await user.click(screen.getByRole("button", { name: /Plan/ }));
    const stops = screen.getAllByRole("checkbox").filter((c) => c.tabIndex === 0);
    expect(stops).toHaveLength(1);
    screen.getByRole("button", { name: "Apply" }).focus();
    await user.tab();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "next" }));
  });
});

describe("FilterOption, FilterTrigger and FilterBar", () => {
  it("draws a count only when showCount is true", () => {
    const { rerender } = render(<FilterOption label="Pro" checked={false} count={12} onToggle={() => undefined} />);
    expect(screen.queryByText("12")).toBeNull();
    rerender(<FilterOption label="Pro" checked={false} count={12} showCount onToggle={() => undefined} />);
    expect(screen.getByText("12")).toBeTruthy();
  });
  it("shows the value, has a chevron, and none when disabled", () => {
    const { rerender } = render(<FilterTrigger label="Plan" value="Pro" applied />);
    expect(screen.getByRole("button").textContent).toContain("Plan Pro");
    expect(screen.getByRole("button").querySelector("svg")).not.toBeNull();
    rerender(<FilterTrigger label="Plan" value="No values" disabled />);
    expect(screen.getByRole("button").querySelector("svg")).toBeNull();
  });
  it("puts the note and Reset on the right, and Reset can be disabled", async () => {
    const user = userEvent.setup();
    const onReset = vi.fn();
    const { rerender } = render(<FilterBar note="Applies to 2 of 3 widgets" onReset={onReset}><span>f</span></FilterBar>);
    expect(screen.getByRole("status").textContent).toContain("Applies to 2 of 3 widgets");
    const reset = screen.getByRole("button", { name: "Reset" });
    expect(reset.firstElementChild?.getAttribute("class")).toContain("pl-gesture--rotate-ccw");
    await user.click(reset);
    expect(onReset).toHaveBeenCalled();
    rerender(<FilterBar resetDisabled onReset={onReset}><span>f</span></FilterBar>);
    expect((screen.getByRole("button", { name: "Reset" })) as HTMLButtonElement).toHaveProperty("disabled", true);
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("filter and form styles use the new tokens", () => {
  it("the trigger, the boxes and the secondary button border use border-control, the disabled one border-default", () => {
    const css = readStyle("filter.css");
    expect(css).toMatch(/\.pl-filter-trigger \{[^}]*border: 1px solid var\(--color-border-control\)/);
    expect(css).toMatch(/\.pl-filter-box \{[^}]*border: 1px solid var\(--color-border-control\)/);
    expect(css).toMatch(/\.pl-filter-trigger:disabled \{[^}]*border-color: var\(--color-border-default\)/);
    const c = readStyle("controls.css");
    expect(c).toMatch(/\.pl-button--secondary \{[^}]*border-color: var\(--color-border-control\)/);
    expect(c).toMatch(/\.pl-button--secondary:disabled, \.pl-button--secondary\[aria-disabled="true"\] \{[^}]*border-color: var\(--color-border-default\)/);
    expect(readStyle("segmented.css")).toMatch(/\.pl-segmented__group \{[^}]*border: 1px solid var\(--color-border-control\)/);
  });
});

describe("the note of a cut list", () => {
  const MANY = Array.from({ length: 4 }, (_, i) => ({ value: `v${i}`, label: `v${i}` }));
  it("is the last row of the menu, described-by, never an option and never highlighted", async () => {
    const user = userEvent.setup();
    render(<FilterSelect label="Name" options={MANY} value={undefined} onChange={() => undefined} note="Showing first 4 values, A–Z" />);
    await user.click(screen.getByRole("combobox"));
    const list = screen.getByRole("listbox");
    const note = screen.getByText("Showing first 4 values, A–Z");
    expect(list.getAttribute("aria-describedby")).toBe(note.id);
    expect(list.contains(note)).toBe(false);
    expect(screen.getAllByRole("option")).toHaveLength(5); // All and 4 values
    await user.keyboard("{End}{ArrowDown}{ArrowDown}");
    const hi = document.querySelectorAll(".pl-filter-menu-item--highlighted");
    expect(hi).toHaveLength(1);
    expect(hi[0]!.textContent).toBe("v3");
    await user.click(note); // a click on the note changes nothing and does not close the menu
    expect(screen.getByRole("listbox")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("combobox"));
  });
  it("is absent without the prop, and the trigger text does not change", async () => {
    const user = userEvent.setup();
    render(<FilterSelect label="Name" options={MANY} value="v1" onChange={() => undefined} />);
    await user.click(screen.getByRole("combobox"));
    expect(document.querySelector(".pl-filter-note")).toBeNull();
    expect(screen.getByRole("combobox").textContent).toContain("v1");
  });
  it("sits above the footer of the popover and is not counted in n of m selected", async () => {
    const user = userEvent.setup();
    render(<FilterMultiSelect label="Name" options={MANY} value={[]} onApply={() => undefined} note="Showing first 4 values, A–Z" />);
    await user.click(screen.getByRole("button", { name: /Name/ }));
    const note = screen.getByText("Showing first 4 values, A–Z");
    const footer = document.querySelector(".pl-filter-popover__footer")!;
    expect(note.nextElementSibling).toBe(footer);
    expect(screen.getAllByRole("checkbox")).toHaveLength(5); // Select all and 4
    await user.click(screen.getByRole("checkbox", { name: "v1" }));
    expect(screen.getByText("1 of 4 selected")).toBeTruthy();
    expect(screen.getByRole("group").getAttribute("aria-describedby")).toBe(note.id);
  });
});

describe("the focus ring inside the popover", () => {
  it("leaves its 2 px gap in the popover's own colour, not the canvas colour", () => {
    expect(readStyle("filter.css")).toMatch(/\.pl-filter-popover \{[^}]*--ring-offset: var\(--color-surface-popover\)/);
    // Clear and Apply are design-system Buttons: their ring reads --ring-offset from the nearest ancestor that sets it
    expect(readStyle("controls.css")).toContain("0 0 0 2px var(--ring-offset, var(--color-surface-canvas))");
  });
  it("the menu has nothing focusable (focus stays on the trigger), so it needs no gap colour", async () => {
    const user = userEvent.setup();
    render(<FilterSelect label="Owner" options={OPTS} value={undefined} onChange={() => undefined} />);
    await user.click(screen.getByRole("combobox"));
    expect(screen.getByRole("listbox").querySelectorAll("button, [tabindex]")).toHaveLength(0);
  });
});
