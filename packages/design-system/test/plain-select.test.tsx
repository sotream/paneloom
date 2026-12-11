import { cleanup, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { SearchableSelect } from "../src/index.js";
import { readStyle } from "./helpers.js";

afterEach(cleanup);
const css = readStyle("combobox.css");
const OPTIONS = ["All events", "Generated", "Edited", "Exported", "Deleted", "Chat", "Query", "Report", "Access", "Settings", "Alert", "File", "Notification", "Other"].map((label) => ({ value: label.toLowerCase(), label }));

function Plain({ onChange = () => undefined }: { onChange?: (v: string) => void }) {
  const [value, setValue] = useState("all events");
  return <SearchableSelect search={false} label="Event" options={OPTIONS} value={value} onChange={(v) => (setValue(v), onChange(v))} />;
}

describe("the plain select (search false)", () => {
  it("shows every row with no search row or divider and no 8-row cap, in a ScrollArea; the selected row has the check on the right", async () => {
    const user = userEvent.setup();
    render(<Plain />);
    await user.click(screen.getByRole("button", { name: "Event All events" }));
    const list = screen.getByRole("listbox", { name: "Event" });
    expect(within(list).getAllByRole("option")).toHaveLength(14);
    expect(list.className).toContain("pl-scroll__view");
    expect(list.parentElement?.className).toBe("pl-scroll");
    const menu = list.closest(".pl-select-menu")!;
    expect(menu.className).toContain("pl-select-menu--plain");
    expect(menu.querySelector(".pl-menu-divider")).toBeNull();
    expect(menu.querySelector(".pl-select-menu__search.pl-sr")).not.toBeNull();
    const selected = list.querySelector('[aria-selected="true"]')!;
    expect(selected.textContent).toBe("All events");
    expect(selected.lastElementChild?.className).toBe("pl-option__check");
    expect(css).toMatch(/\.pl-select-menu--plain \.pl-select-menu__list \{[^}]*max-height: none/);
  });

  it("typing jumps to the row that starts with it and never filters; Enter chooses; Escape closes and gives focus back", async () => {
    const user = userEvent.setup();
    const picked: string[] = [];
    render(<Plain onChange={(v) => picked.push(v)} />);
    const trigger = screen.getByRole("button", { name: "Event All events" });
    await user.click(trigger);
    await user.keyboard("ex");
    expect(screen.getAllByRole("option")).toHaveLength(14);
    const active = screen.getByRole("combobox").getAttribute("aria-activedescendant");
    expect(document.getElementById(active!)?.textContent).toBe("Exported");
    await user.keyboard("{Enter}");
    expect(picked).toEqual(["exported"]);
    expect(trigger.textContent).toContain("Exported");
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("arrows, Home and End move the active row; the selected value is what the trigger says", async () => {
    const user = userEvent.setup();
    render(<Plain />);
    await user.click(screen.getByRole("button", { name: "Event All events" }));
    const input = screen.getByRole("combobox");
    const now = () => document.getElementById(input.getAttribute("aria-activedescendant")!)?.textContent;
    expect(now()).toBe("All events");
    await user.keyboard("{ArrowDown}");
    expect(now()).toBe("Generated");
    await user.keyboard("{End}");
    expect(now()).toBe("Other");
    await user.keyboard("{Home}");
    expect(now()).toBe("All events");
  });

  it("the typed text expires after 700 ms: a space after a pause chooses the active row instead of being typed", async () => {
    const user = userEvent.setup();
    const picked: string[] = [];
    render(<Plain onChange={(v) => picked.push(v)} />);
    await user.click(screen.getByRole("button", { name: "Event All events" }));
    await user.keyboard("g");
    await new Promise((r) => setTimeout(r, 750));
    await user.keyboard(" ");
    expect(picked).toEqual(["generated"]);
  });
});
