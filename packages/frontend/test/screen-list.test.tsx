import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { NavigatedContext, Screen } from "../src/ui/index.js";

afterEach(cleanup);

describe("Screen in list mode", () => {
  it("has a visually hidden h1 that takes focus after a navigation, and draws no page title", () => {
    const { container } = render(
      <NavigatedContext.Provider value={{ current: true }}>
        <Screen title="Sources" list>
          <p>content</p>
        </Screen>
      </NavigatedContext.Provider>,
    );
    const h1 = screen.getByRole("heading", { level: 1, name: "Sources" });
    expect(h1.className).toContain("pl-sr");
    expect(document.activeElement).toBe(h1);
    expect(container.querySelector(".pl-page-header")).toBeNull();
    expect(container.querySelector(".screen-toolbar")).toBeNull();
  });
  it("draws the toolbar row only when it has a part", () => {
    const { container, rerender } = render(<Screen title="T" list toolbar={{ right: false }}>x</Screen>);
    expect(container.querySelector(".screen-toolbar")).toBeNull();
    rerender(<Screen title="T" list toolbar={{ right: <button>Go</button> }}>x</Screen>);
    expect(container.querySelector(".screen-toolbar button")).not.toBeNull();
  });
});
