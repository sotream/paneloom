import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { TabAction, Tabs } from "../src/index.js";
import { readStyle, declarations } from "./helpers.js";

const items = [{ id: "a", label: "One" }, { id: "b", label: "Two" }];
function Box({ onAction }: { onAction: () => void }) {
  const [v, setV] = useState("a");
  return (
    <Tabs label="Demo" items={items} value={v} onChange={setV} action={<TabAction label="New thing" onClick={onAction} />}>
      panel
    </Tabs>
  );
}

describe("Tabs action (app-navigation 'The tab bar action and narrow screens')", () => {
  it("is drawn after the tablist, outside it, named by its label, and the arrow keys wrap between the tabs only", async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(<Box onAction={onAction} />);
    const list = screen.getByRole("tablist");
    const button = screen.getByRole("button", { name: "New thing" });
    expect(list.contains(button)).toBe(false);
    expect(list.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button.className).toContain("pl-button--secondary");
    expect(button.className).toContain("pl-button--m");
    expect(button.querySelector("svg")).not.toBeNull();
    screen.getByRole("tab", { name: "One" }).focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "One" }));
    await user.tab();
    expect(document.activeElement).toBe(button);
    await user.keyboard("{Enter}");
    expect(onAction).toHaveBeenCalledOnce();
  });

  it("below 640 px the tabs scroll and the action is the 32 px square secondary button with the plus icon only", () => {
    const css = readStyle("inspector.css");
    const narrow = css.slice(css.indexOf("@media (max-width: 639px)"));
    expect(narrow).toMatch(/\.pl-tabs__list \{[^}]*overflow-x: auto/);
    expect(narrow).toMatch(/\.pl-tabs__action-label \{ display: none; \}/);
    expect(narrow).toMatch(/\.pl-tabs__action-button \{ width: var\(--size-control-m\);[^}]*padding: 0;/);
    expect(declarations("inspector.css", ".pl-tabs__action")).toContain("border-bottom: 1px solid var(--color-border-default)");
  });
});
