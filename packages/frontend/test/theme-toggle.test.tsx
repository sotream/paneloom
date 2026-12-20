import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeApi, renderApp, SRC } from "./helpers.js";
import { initTheme, resetTheme } from "../src/theme.js";

function api() {
  const a = fakeApi();
  a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  a.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
  return a;
}
const root = () => document.documentElement;

function media(dark: boolean) {
  window.matchMedia = ((q: string) => ({ matches: dark && q.includes("prefers-color-scheme: dark"), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
}

describe("theme toggle", () => {
  const real = window.matchMedia;
  beforeEach(() => media(false));
  afterEach(() => {
    window.matchMedia = real;
    vi.restoreAllMocks();
  });

  it("is a moon in the light theme and says what it does; pressing it stores Dark and sets data-theme", async () => {
    const { user } = renderApp(api(), { hash: "#/dashboards" });
    const b = await screen.findByRole("button", { name: "Switch to dark theme" });
    expect(b.querySelector("svg.lucide-moon")).not.toBeNull();
    expect(root().hasAttribute("data-theme")).toBe(false);
    await user.click(b);
    expect(root().getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem("paneloom.theme")).toBe("dark");
    const back = screen.getByRole("button", { name: "Switch to light theme" });
    expect(back.querySelector("svg.lucide-sun")).not.toBeNull();
    await user.click(back);
    expect(root().getAttribute("data-theme")).toBe("light");
    expect(window.localStorage.getItem("paneloom.theme")).toBe("light");
  });

  it("first visit in a browser that prefers dark: no stored choice, the toggle offers light", async () => {
    media(true);
    renderApp(api(), { hash: "#/dashboards" });
    expect(window.localStorage.getItem("paneloom.theme")).toBeNull();
    expect(await screen.findByRole("button", { name: "Switch to light theme" })).toBeTruthy();
  });

  it("a stored choice is applied before the first paint", () => {
    window.localStorage.setItem("paneloom.theme", "dark");
    resetTheme();
    initTheme();
    expect(root().getAttribute("data-theme")).toBe("dark");
  });

  it("blocked storage: the toggle still works and shows no error", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    resetTheme();
    const { user } = renderApp(api(), { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Switch to dark theme" }));
    expect(root().getAttribute("data-theme")).toBe("dark");
    expect(screen.getByRole("button", { name: "Switch to light theme" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("cross-fades with a View Transition where there is one, also with reduced motion (the duration is the fast token in ui.css)", async () => {
    const start = vi.fn((cb: () => void) => cb());
    (document as unknown as { startViewTransition: typeof start }).startViewTransition = start;
    try {
      const { user } = renderApp(api(), { hash: "#/dashboards" });
      await user.click(await screen.findByRole("button", { name: "Switch to dark theme" }));
      expect(start).toHaveBeenCalledTimes(1);
      expect(root().getAttribute("data-theme")).toBe("dark");
      window.matchMedia = ((q: string) => ({ matches: q.includes("prefers-reduced-motion"), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
      await user.click(screen.getByRole("button", { name: "Switch to light theme" }));
      expect(start).toHaveBeenCalledTimes(2);
      expect(root().getAttribute("data-theme")).toBe("light");
    } finally {
      delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
    }
  });
});
