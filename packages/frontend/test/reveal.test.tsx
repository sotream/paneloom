// @vitest-environment jsdom
// The canvas scrolls to what an answer changed, and the wash waits until the widget is in view.
import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerAll, viewport } from "./canvas-helpers.js";
import { D, fakeApi } from "./helpers.js";
import { DashboardCanvas } from "../src/canvas/index.js";
import { createApi } from "../src/api.js";
import { EnvContext } from "../src/env.js";
import { render } from "@testing-library/react";

const had = HTMLElement.prototype.scrollIntoView;
let scrolled: { id: string | null; arg: unknown }[] = [];
beforeEach(() => {
  viewport(1440);
  // that helper answers "matches" to any other query: here motion is not reduced
  window.matchMedia = ((q: string) => ({ matches: q.includes("min-width"), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  scrolled = [];
  HTMLElement.prototype.scrollIntoView = function (this: HTMLElement, arg?: unknown) {
    scrolled.push({ id: this.getAttribute("data-widget-id"), arg });
  };
});
afterEach(() => {
  HTMLElement.prototype.scrollIntoView = had;
  vi.unstubAllGlobals();
});

function canvas() {
  const api = fakeApi();
  answerAll(api);
  const env = { api: createApi({ fetch: api.fetch, onUnauthorized: () => {} }), now: () => 0, navigate: () => {}, replace: () => {} };
  const tree = (washed?: { ids: string[]; scrolled?: boolean }, covered = false) => (
    <EnvContext.Provider value={env}>
      <input aria-label="message" />
      <DashboardCanvas record={{ id: "d1", version: 3, dashboard: D }} washed={washed} covered={covered} />
    </EnvContext.Provider>
  );
  const r = render(tree());
  return { set: (washed?: { ids: string[]; scrolled?: boolean }, covered = false) => r.rerender(tree(washed, covered)) };
}

const wash = (name: string) => screen.getByRole("region", { name }).querySelector(".pl-shell__wash");

describe("the scroll after an answer", () => {
  it("jumps under reduced motion", async () => {
    window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    const c = canvas();
    await screen.findByRole("region", { name: "Leads" });
    c.set({ ids: ["recent-leads"] });
    expect(scrolled).toEqual([{ id: "recent-leads", arg: { block: "nearest", behavior: "auto" } }]);
  });

  it("goes to the topmost changed widget, once, and leaves the focus where it was", async () => {
    const c = canvas();
    await within(await screen.findByRole("region", { name: "Leads" })).findByText("30");
    screen.getByRole("textbox", { name: "message" }).focus();
    const washed = { ids: ["recent-leads", "leads-by-stage", "gone"] };
    c.set(washed);
    c.set(washed);
    expect(scrolled).toEqual([{ id: "leads-by-stage", arg: { block: "nearest", behavior: "smooth" } }]);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "message" }));
  });

  it("does not scroll when the person scrolled, or with nothing washed (undo, restore)", async () => {
    const c = canvas();
    await screen.findByRole("region", { name: "Leads" });
    c.set({ ids: ["recent-leads"], scrolled: true });
    c.set(undefined);
    expect(scrolled).toEqual([]);
  });

  it("holds the wash until the widget is half in view and the sheet is closed", async () => {
    const seen = new Map<Element, (ratio: number) => void>();
    vi.stubGlobal("IntersectionObserver", class {
      constructor(private cb: (e: { intersectionRatio: number }[]) => void) {}
      observe(el: Element) {
        seen.set(el, (intersectionRatio) => this.cb([{ intersectionRatio }]));
      }
      disconnect() {}
    });
    const c = canvas();
    const leads = await screen.findByRole("region", { name: "Leads" });
    await within(leads).findByText("30");
    c.set({ ids: ["leads-total"] }, true);
    act(() => seen.get(leads)!(0.3));
    expect(wash("Leads")).toBeNull();
    act(() => seen.get(leads)!(1));
    expect(wash("Leads")).toBeNull();
    c.set({ ids: ["leads-total"] }, false);
    await waitFor(() => expect(wash("Leads")).not.toBeNull());
  });
});
