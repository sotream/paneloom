import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import * as ds from "../src/index.js";
import { Tabs } from "../src/index.js";
import { readStyle, declarations } from "./helpers.js";

const items = [{ id: "a", label: "One" }, { id: "b", label: "Two" }];
function Box() {
  const [v, setV] = useState("a");
  return (
    <Tabs label="Demo" items={items} value={v} onChange={setV} page>
      panel
    </Tabs>
  );
}

describe("The tab bar holds the tabs only (app-navigation 'The tab bar holds the tabs only')", () => {
  it("has no action slot and no TabAction: the bar holds the tablist, and the arrow keys and the one tab stop are the tabs'", async () => {
    expect("TabAction" in ds).toBe(false);
    const user = userEvent.setup();
    render(<Box />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(document.querySelector(".pl-tabs__action")).toBeNull();
    screen.getByRole("tab", { name: "One" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Two" }));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "One" }));
    // one tab stop: Tab leaves the tablist (nothing else in the bar to stop at)
    await user.tab();
    expect(document.activeElement?.getAttribute("role")).not.toBe("tab");
  });

  it("draws the bar's line across the full width, drops the first tab's left padding and has no action rules; below 640 px the tabs scroll", () => {
    const css = readStyle("inspector.css");
    expect(declarations("inspector.css", ".pl-tabs__list")).toContain("border-bottom: 1px solid var(--color-border-default)");
    expect(declarations("inspector.css", ".pl-tabs--page .pl-tabs__tab:first-of-type")).toContain("padding-left: 0");
    expect(css).not.toContain("pl-tabs__action");
    const narrow = css.slice(css.indexOf("@media (max-width: 639px)"));
    expect(narrow).toMatch(/\.pl-tabs__list \{[^}]*overflow-x: auto/);
  });
});
