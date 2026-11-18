import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC } from "./helpers.js";

const css = readFileSync(resolve(import.meta.dirname, "../src/ui/ui.css"), "utf8");

function api() {
  const a = fakeApi();
  a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  a.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
  return a;
}

const nav = readFileSync(resolve(import.meta.dirname, "../../design-system/src/styles/app-nav.css"), "utf8");

describe("page transition", () => {
  afterEach(() => {
    document.documentElement.style.removeProperty("--motion-duration-fast");
    document.documentElement.style.removeProperty("--motion-duration-base");
  });

  it("the old content exits over fast, the new one enters over base; the bar does not change", async () => {
    document.documentElement.style.setProperty("--motion-duration-fast", "400ms");
    document.documentElement.style.setProperty("--motion-duration-base", "400ms");
    const { user } = renderApp(api(), { hash: "#/dashboards" });
    const view = document.querySelector(".route-view")!;
    // long phases: under load the exit must still be there to see; the waits are generous for the same reason
    await screen.findByRole("heading", { level: 1, name: "Dashboards" }, { timeout: 5000 });
    expect(view.getAttribute("data-phase")).toBe("idle");
    const header = document.querySelector(".topbar > header");
    await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Sources" }));
    await waitFor(() => expect(view.getAttribute("data-phase")).toBe("exit"), { timeout: 5000 });
    // while it fades out, the old page is still the one shown
    expect(screen.getByRole("heading", { level: 1, name: "Dashboards" })).toBeTruthy();
    await waitFor(() => expect(view.getAttribute("data-phase")).toBe("enter"), { timeout: 5000 });
    expect(screen.getByRole("heading", { level: 1, name: "Sources" })).toBeTruthy();
    await waitFor(() => expect(view.getAttribute("data-phase")).toBe("idle"), { timeout: 5000 });
    expect(document.querySelector(".topbar > header")).toBe(header);
  });

  it("a dashboard that was just built becomes its own page without a fade", async () => {
    document.documentElement.style.setProperty("--motion-duration-fast", "60ms");
    renderApp(api(), { hash: "#/dashboards/new" });
    await screen.findByRole("heading", { name: "New dashboard" });
    window.history.replaceState(null, "", "#/dashboards/d9");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(document.querySelector(".route-view")!.getAttribute("data-phase")).toBe("idle");
  });

  it("with reduced motion the nav line fades out where it was, then fades in at the new link, and never slides", async () => {
    const mm = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes("prefers-reduced-motion"), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      const { user } = renderApp(api(), { hash: "#/dashboards" });
      await screen.findByRole("heading", { name: "Dashboards" });
      const line = () => document.querySelector<HTMLElement>(".pl-appnav__line")!;
      expect(line().getAttribute("data-fading")).toBe("false");
      const a = document.querySelector<HTMLElement>('a[aria-current="page"]')!;
      Object.defineProperty(HTMLElement.prototype, "offsetLeft", { configurable: true, get() { return this === a ? 0 : 120; } });
      await user.click(screen.getByRole("link", { name: "Sources" }));
      await waitFor(() => expect(line().getAttribute("data-fading")).toBe("true"));
      expect(line().style.transform).toBe("translateX(0px)"); // still at the old place
      // React listens to the prefixed name in jsdom, to `animationend` in a browser: send both
      for (const type of ["animationend", "webkitAnimationEnd"]) fireEvent(line(), new Event(type, { bubbles: true }));
      await waitFor(() => expect(line().getAttribute("data-fading")).toBe("false"));
      expect(line().style.transform).toBe("translateX(120px)");
    } finally {
      window.matchMedia = mm;
      delete (HTMLElement.prototype as unknown as { offsetLeft?: unknown }).offsetLeft;
    }
  });

  it("the CSS: exit over fast, enter over base with the 4 px rise of the design system, the line over fast; reduced motion is a fade over fast with no rise", () => {
    expect(css).toMatch(/\[data-phase="exit"\] \{[^}]*animation: pl-out-fade var\(--motion-duration-fast\)/);
    expect(css).toMatch(/\[data-phase="enter"\] \{ animation: pl-in-rise var\(--motion-duration-base\)/);
    const motion = readFileSync(resolve(import.meta.dirname, "../../design-system/src/styles/motion.css"), "utf8");
    expect(motion).toMatch(/@keyframes pl-in-rise \{ from \{ opacity: 0; transform: translateY\(var\(--pl-enter-y, 4px\)\); \}/);
    expect(nav).toMatch(/\.pl-appnav__line\[data-ready="true"\] \{[^}]*transition: transform var\(--motion-duration-fast\)[^}]*width var\(--motion-duration-fast\)/);
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce) {\n  .route-view"));
    expect(reduced).toMatch(/animation: pl-in-fade var\(--motion-duration-fast\)/);
    expect(reduced.split("}")[0]).not.toContain("rise");
    expect(css).toMatch(/::view-transition-group\(root\) \{ animation-duration: var\(--motion-duration-base\)/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ ::view-transition-group\(root\) \{ animation-duration: var\(--motion-duration-fast\)/);
  });

  it("the CSS under reduced motion: the line does not slide (opacity only), and these hover and focus selectors carry a token transition", () => {
    // the line of AppNav (design system): no transition of transform or width under reduced motion, a fade out and in over fast (keyframes of motion.css)
    expect(nav).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.pl-appnav__line\[data-ready="true"\] \{ transition: none; \}/);
    expect(nav).toMatch(/\.pl-appnav__line\[data-fading="true"\] \{ animation: pl-out-fade var\(--motion-duration-fast\)/);
    expect(nav).toMatch(/\.pl-nav-item \{[^}]*transition: color var\(--motion-duration-fast\) var\(--motion-ease-standard\)/);
    const canvas = readFileSync(resolve(import.meta.dirname, "../src/canvas/canvas.css"), "utf8");
    expect(canvas).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.canvas-layout, \.canvas-layout--push \{ transition: none; \} \}/);
  });

  it("a card lifts only without a reduced-motion preference, and its colour and shadow changes stay (the design system's cards)", () => {
    const cards = readFileSync(resolve(import.meta.dirname, "../../design-system/src/styles/cards.css"), "utf8");
    expect(cards).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{[^@]*\.pl-dcard:hover \{ transform: translateY\(-2px\)/);
    expect(cards).toMatch(/\.pl-dcard \.pl-thumb \{ transition: border-color var\(--motion-duration-fast\) var\(--motion-ease-standard\), box-shadow/);
    expect(css).not.toContain(".dcard");
  });
});
