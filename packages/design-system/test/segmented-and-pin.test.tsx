import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { IconButton, PinFilledIcon, PinIcon, SegmentedControl, UndoIcon } from "../src/index.js";
import { readStyle } from "./helpers.js";

const OPTIONS = [
  { value: "higher_is_better", label: "Higher is better" },
  { value: "lower_is_better", label: "Lower is better" },
  { value: "neutral", label: "Neutral" },
];

function Harness({ initial = "neutral", onChange = () => undefined, disabled = false }: { initial?: string; onChange?: (v: string) => void; disabled?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <SegmentedControl label="Which change is good" options={OPTIONS} value={value} disabled={disabled} onChange={(v) => { setValue(v); onChange(v); }} />
  );
}

describe("IconButton tooltip", () => {
  it("keeps the aria-label as its name and shows the tooltip text when given", async () => {
    const user = userEvent.setup();
    render(<IconButton icon={<PinIcon />} aria-label="Pin Title" tooltip="Not pinned: AI can change this" pressed={false} />);
    const b = screen.getByRole("button", { name: "Pin Title" });
    expect(b.getAttribute("aria-pressed")).toBe("false");
    await user.tab();
    expect(await screen.findByRole("tooltip")).toHaveProperty("textContent", "Not pinned: AI can change this");
  });
  it("uses the aria-label as the tooltip text when no tooltip is given", async () => {
    const user = userEvent.setup();
    render(<IconButton icon={<UndoIcon />} aria-label="Undo: Pinned Title" />);
    await user.tab();
    expect(await screen.findByRole("tooltip")).toHaveProperty("textContent", "Undo: Pinned Title");
  });
});

describe("the pin and undo icons", () => {
  it("are decorative svg, 16 px by default, and the filled pin differs in shape from the outline", () => {
    const { container } = render(
      <>
        <PinIcon />
        <PinFilledIcon />
        <UndoIcon size={20} />
      </>,
    );
    const [outline, filled, undo] = [...container.querySelectorAll("svg")] as SVGElement[];
    for (const s of [outline!, filled!, undo!]) expect(s.getAttribute("aria-hidden")).toBe("true");
    expect(outline!.getAttribute("width")).toBe("16");
    expect(undo!.getAttribute("width")).toBe("20");
    expect(outline!.getAttribute("fill")).toBe("none");
    expect(filled!.getAttribute("fill")).toBe("currentColor");
    expect(outline!.className.baseVal).toContain("pl-icon");
  });
});

describe("SegmentedControl", () => {
  it("is a radiogroup named by its label, with one radio per option and the selected one checked", () => {
    render(<Harness initial="lower_is_better" />);
    const group = screen.getByRole("radiogroup", { name: "Which change is good" });
    expect(group).toBeTruthy();
    expect(screen.getAllByRole("radio").map((r) => [r.textContent, r.getAttribute("aria-checked")])).toEqual([
      ["Higher is better", "false"], ["Lower is better", "true"], ["Neutral", "false"],
    ]);
  });
  it("has one tab stop, the selected segment; with no matching value it is the first", () => {
    render(<Harness initial="lower_is_better" />);
    expect(screen.getAllByRole("radio").map((r) => r.tabIndex)).toEqual([-1, 0, -1]);
    render(<SegmentedControl label="X" options={OPTIONS} value="nope" onChange={() => undefined} />);
    expect(screen.getAllByRole("radio").slice(3).map((r) => [r.tabIndex, r.getAttribute("aria-checked")])).toEqual([[0, "false"], [-1, "false"], [-1, "false"]]);
  });
  it("a click selects and calls onChange once; a click on the selected one does nothing", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByRole("radio", { name: "Higher is better" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("higher_is_better");
    await user.click(screen.getByRole("radio", { name: "Higher is better" }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
  it("the arrows move and select with wrapping, Home and End go to the ends, and focus follows", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial="higher_is_better" onChange={onChange} />);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Higher is better" }));
    await user.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith("lower_is_better");
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Lower is better" }));
    await user.keyboard("{ArrowDown}");
    expect(onChange).toHaveBeenLastCalledWith("neutral");
    await user.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith("higher_is_better");
    await user.keyboard("{ArrowLeft}");
    expect(onChange).toHaveBeenLastCalledWith("neutral");
    await user.keyboard("{Home}");
    expect(onChange).toHaveBeenLastCalledWith("higher_is_better");
    await user.keyboard("{End}");
    expect(onChange).toHaveBeenLastCalledWith("neutral");
    expect(screen.getByRole("radio", { name: "Neutral" }).getAttribute("aria-checked")).toBe("true");
  });
  it("disabled: every radio is disabled and nothing changes", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness disabled onChange={onChange} />);
    for (const r of screen.getAllByRole("radio")) expect(r).toHaveProperty("disabled", true);
    await user.click(screen.getByRole("radio", { name: "Lower is better" }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("SegmentedControl labelEnd", () => {
  it("renders after the label, outside the radiogroup", () => {
    render(<SegmentedControl label="Which change is good" options={OPTIONS} value="neutral" onChange={() => undefined} labelEnd={<button type="button">Pin</button>} />);
    const group = screen.getByRole("radiogroup", { name: "Which change is good" });
    const pin = screen.getByRole("button", { name: "Pin" });
    expect(group.contains(pin)).toBe(false);
    expect(pin.previousElementSibling?.textContent).toBe("Which change is good");
  });
});

describe("the SegmentedControl stylesheet", () => {
  const css = readStyle("segmented.css");
  it("uses only token variables for colour, size and radius, with the shared ring", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsl/);
    expect(css).toContain("--pl-ring: 0 0 0 2px var(--ring-offset, var(--color-surface-canvas)), 0 0 0 4px var(--color-text-default)");
    expect(css).toContain("box-shadow: var(--pl-ring)");
    expect(css).toContain("var(--size-control-m)");
    expect(css).toContain("var(--radius-control)");
  });
  it("fills the width of its field, the segments sharing it", () => {
    expect(css).toMatch(/\.pl-segmented__group \{[^}]*width: 100%/);
    expect(css).toMatch(/\.pl-segmented__option \{[^}]*flex: 1 1 0/);
  });
  it("the selected segment has the accent-wash fill and no border of its own", () => {
    const m = /\.pl-segmented__option\[aria-checked="true"\] \{([^}]*)\}/.exec(css);
    expect(m?.[1]).toContain("background: var(--color-accent-wash)");
    expect(m?.[1]).not.toContain("border");
  });
});

describe("SegmentedControl hideLabel", () => {
  it("does not draw the label but keeps it as the group's name", () => {
    render(<SegmentedControl hideLabel label="Theme" value="a" onChange={() => undefined} options={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} />);
    expect(screen.getByRole("radiogroup", { name: "Theme" })).toBeTruthy();
    expect(document.querySelector(".pl-segmented__label")?.classList.contains("pl-sr")).toBe(true);
  });
});
