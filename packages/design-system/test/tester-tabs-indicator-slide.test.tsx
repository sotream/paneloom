import { fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Tabs } from "../src/index.js";

/*
 * Black-box tests of tabs-indicator-slide, written by the tester from the spec only (widget-inspector "Tabs").
 * jsdom has no layout, so only the structure is checked here: roles, keys, ARIA unchanged, and exactly one indicator
 * for the row. The indicator is found without class names: a descendant of the tablist that is aria-hidden, is not a tab
 * and is not inside a tab. Geometry, transitions and reduced motion are in packages/storybook/test/tester-storybook-checks.test.ts.
 */
const items = [{ id: "a", label: "Short" }, { id: "b", label: "A much longer tab" }, { id: "c", label: "Mid tab" }];
function Box() {
  const [v, setV] = useState("a");
  return <Tabs label="Demo" items={items} value={v} onChange={setV}>{`panel ${v}`}</Tabs>;
}
const indicators = () => {
  const list = screen.getByRole("tablist");
  return [...list.querySelectorAll<HTMLElement>('[aria-hidden="true"]')].filter((e) => !e.closest('[role="tab"]'));
};

describe("Tabs indicator (tabs-indicator-slide)", () => {
  it("has exactly one aria-hidden, non-focusable indicator element for the whole row", () => {
    render(<Box />);
    const found = indicators();
    expect(found).toHaveLength(1);
    expect(found[0]!.getAttribute("role")).toBeNull();
    expect(found[0]!.hasAttribute("tabindex")).toBe(false);
    expect(found[0]!.querySelector("button,a,input,[tabindex]")).toBeNull();
  });

  it("still one indicator, same element, after the selection changes by click and by key", async () => {
    render(<Box />);
    const first = indicators()[0]!;
    fireEvent.click(screen.getByRole("tab", { name: "A much longer tab" }));
    screen.getByRole("tab", { name: "A much longer tab" }).focus(); // jsdom's click does not move focus
    expect(indicators()).toEqual([first]);
    await userEvent.keyboard("{ArrowRight}");
    expect(indicators()).toEqual([first]);
    expect(screen.getByRole("tab", { name: "Mid tab" }).getAttribute("aria-selected")).toBe("true");
  });

  it("roles, ids and ARIA are unchanged: the indicator is not a tab and tabs are still the only tabs", () => {
    render(<Box />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(3);
    expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["true", "false", "false"]);
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    const panel = screen.getByRole("tabpanel");
    expect(panel.getAttribute("aria-labelledby")).toBe(tabs[0]!.id);
    expect(tabs[0]!.getAttribute("aria-controls")).toBe(panel.id);
  });

  it("each rapid ArrowRight press activates its tab at once, wraps, and Home/End work", async () => {
    render(<Box />);
    await userEvent.tab();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Mid tab" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel").textContent).toBe("panel c");
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Short" }).getAttribute("aria-selected")).toBe("true");
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Mid tab" }).getAttribute("aria-selected")).toBe("true");
    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: "Short" }).getAttribute("aria-selected")).toBe("true");
    expect(indicators()).toHaveLength(1);
  });
});
