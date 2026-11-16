import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC } from "./helpers.js";

const css = readFileSync(resolve(import.meta.dirname, "../src/ui/ui.css"), "utf8");

function api() {
  const a = fakeApi();
  a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  a.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
  return a;
}

describe("page transition", () => {
  afterEach(() => {
    document.documentElement.style.removeProperty("--motion-duration-fast");
    document.documentElement.style.removeProperty("--motion-duration-base");
  });

  it("the old content exits over fast, the new one enters over base; the bar does not change", async () => {
    document.documentElement.style.setProperty("--motion-duration-fast", "60ms");
    document.documentElement.style.setProperty("--motion-duration-base", "80ms");
    const { user } = renderApp(api(), { hash: "#/dashboards" });
    const view = document.querySelector(".route-view")!;
    await screen.findByRole("heading", { level: 1, name: "Dashboards" });
    expect(view.getAttribute("data-phase")).toBe("idle");
    const header = document.querySelector("header.topbar");
    await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Sources" }));
    await waitFor(() => expect(view.getAttribute("data-phase")).toBe("exit"));
    // while it fades out, the old page is still the one shown
    expect(screen.getByRole("heading", { level: 1, name: "Dashboards" })).toBeTruthy();
    await waitFor(() => expect(view.getAttribute("data-phase")).toBe("enter"));
    expect(screen.getByRole("heading", { level: 1, name: "Sources" })).toBeTruthy();
    await waitFor(() => expect(view.getAttribute("data-phase")).toBe("idle"));
    expect(document.querySelector("header.topbar")).toBe(header);
  });

  it("a dashboard that was just built becomes its own page without a fade", async () => {
    document.documentElement.style.setProperty("--motion-duration-fast", "60ms");
    renderApp(api(), { hash: "#/dashboards/new" });
    await screen.findByRole("heading", { name: "New dashboard" });
    window.history.replaceState(null, "", "#/dashboards/d9");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(document.querySelector(".route-view")!.getAttribute("data-phase")).toBe("idle");
  });

  it("the CSS: exit over fast, enter over base with a 4 px rise, the line over fast; reduced motion is a fade over fast with no rise", () => {
    expect(css).toMatch(/\[data-phase="exit"\] \{ animation: route-out var\(--motion-duration-fast\)/);
    expect(css).toMatch(/\[data-phase="enter"\] \{ animation: route-in var\(--motion-duration-base\)/);
    expect(css).toMatch(/@keyframes route-in \{ from \{ opacity: 0; transform: translateY\(4px\); \}/);
    expect(css).toMatch(/\.nav-line\[data-ready="true"\] \{[^}]*transition: transform var\(--motion-duration-fast\)[^}]*width var\(--motion-duration-fast\)/);
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce) {\n  .route-view"));
    expect(reduced).toMatch(/animation: route-fade var\(--motion-duration-fast\) linear/);
    expect(reduced.split("}")[0]).not.toContain("translate");
    expect(css).toMatch(/::view-transition-group\(root\) \{ animation-duration: var\(--motion-duration-base\)/);
  });

  it("with reduced motion a card does not lift", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.dcard:hover \{ transform: none; \} \}/);
    expect(css).toMatch(/\.dcard:hover \{ border-color: var\(--color-border-strong\); box-shadow: var\(--effect-shadow-popover\); transform: translateY\(-2px\); \}/);
  });
});
