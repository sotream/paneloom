import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { act, fireEvent, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { HIGHLIGHT_HOLD_MS, MAX_STAGGER_STEP, staggerSteps, useDrawOnce, useEnter, useHighlight } from "../src/canvas/motion.js";
import { D, fakeApi } from "./helpers.js";
import { answerAll, ok, renderCanvas, viewport } from "./canvas-helpers.js";

/** React listens to the prefixed name in jsdom, to `animationend` in a browser: send both. */
const animationEnd = (el: Element) => {
  for (const type of ["animationend", "webkitAnimationEnd"]) fireEvent(el, new Event(type, { bubbles: true }));
};
/** jsdom has no stylesheet: say that every element has an animation attached, as it has in the browser. */
const withAnimations = () => {
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
    const style = real(el, pseudo);
    return new Proxy(style, { get: (t, k) => (k === "animationName" ? "pl-out-fade" : typeof Reflect.get(t, k, t) === "function" ? (Reflect.get(t, k, t) as () => unknown).bind(t) : Reflect.get(t, k, t)) });
  });
};
const realMedia = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = realMedia;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("staggerSteps", () => {
  it("six widgets ready together: 0, 1, 2, 3, 4, then 4 (at most 240 ms)", () => {
    const ids = ["a", "b", "c", "d", "e", "f"];
    expect([...staggerSteps(ids, new Map()).values()]).toEqual([0, 1, 2, 3, 4, 4]);
    expect(MAX_STAGGER_STEP).toBe(4);
  });

  it("goes by the order given (layout order), not by id", () => {
    const steps = staggerSteps(["z", "a"], new Map());
    expect(steps.get("z")).toBe(0);
    expect(steps.get("a")).toBe(1);
  });

  it("a widget keeps its step, and one that becomes ready later starts at 0", () => {
    const first = staggerSteps(["a", "b", "c"], new Map());
    const later = staggerSteps(["a", "b", "c", "d"], first);
    expect(later.get("c")).toBe(2);
    expect(later.get("d")).toBe(0);
  });

  it("two that become ready later together take 0 and 1", () => {
    const later = staggerSteps(["a", "b", "c"], new Map([["a", 0]]));
    expect([later.get("b"), later.get("c")]).toEqual([0, 1]);
  });

  it("nothing ready gives nothing", () => {
    expect(staggerSteps([], new Map()).size).toBe(0);
  });
});

describe("useEnter", () => {
  it("rises the first time there is data, and holds it while the data stays", () => {
    const { result, rerender } = renderHook(({ shown }) => useEnter(shown), { initialProps: { shown: false } });
    expect(result.current).toBeUndefined();
    rerender({ shown: true });
    expect(result.current).toBe("rise");
    rerender({ shown: true });
    expect(result.current).toBe("rise");
  });

  it("fades when it has data again after a new query", () => {
    const { result, rerender } = renderHook(({ shown }) => useEnter(shown), { initialProps: { shown: true } });
    rerender({ shown: false });
    expect(result.current).toBeUndefined();
    rerender({ shown: true });
    expect(result.current).toBe("fade");
    rerender({ shown: true });
    expect(result.current).toBe("fade");
  });
});

describe("useDrawOnce: the first-draw flag", () => {
  const setup = (shown: boolean) => {
    const drawn = { current: false };
    const hook = renderHook(({ shown }) => useDrawOnce(drawn, shown), { initialProps: { shown } });
    return { drawn, ...hook };
  };

  it("draws the first chart that has data, and keeps drawing through re-renders (a resize does not cut it short)", () => {
    const { result, rerender, drawn } = setup(true);
    expect(result.current).toBe(true);
    expect(drawn.current).toBe(true);
    rerender({ shown: true });
    expect(result.current).toBe(true);
  });

  it("does not draw when the chart comes back (chart to table and back, or a new query)", () => {
    const { result, rerender } = setup(true);
    rerender({ shown: false });
    rerender({ shown: true });
    expect(result.current).toBe(false);
  });

  it("does not draw a chart that mounts when the flag is already set", () => {
    const drawn = { current: true };
    const { result } = renderHook(() => useDrawOnce(drawn, true));
    expect(result.current).toBe(false);
  });

  it("does not set the flag while the chart is not shown", () => {
    const { result, drawn } = setup(false);
    expect(result.current).toBe(false);
    expect(drawn.current).toBe(false);
  });
});

describe("useHighlight", () => {
  beforeEach(() => vi.useFakeTimers());

  it("in, held for 1200 ms after the fade-in, out, then nothing", () => {
    const { result, rerender } = renderHook(({ n, ready }) => useHighlight(n, ready), { initialProps: { n: 0, ready: true } });
    expect(result.current.phase).toBeUndefined();
    rerender({ n: 1, ready: true });
    expect(result.current.phase).toBe("in");
    act(() => result.current.onEnd("in"));
    act(() => void vi.advanceTimersByTime(HIGHLIGHT_HOLD_MS - 1));
    expect(result.current.phase).toBe("in");
    act(() => void vi.advanceTimersByTime(1));
    expect(result.current.phase).toBe("out");
    act(() => result.current.onEnd("out"));
    expect(result.current.phase).toBeUndefined();
  });

  it("waits for the new data: the wash starts when the widget is ready", () => {
    const { result, rerender } = renderHook(({ n, ready }) => useHighlight(n, ready), { initialProps: { n: 1, ready: false } });
    expect(result.current.phase).toBeUndefined();
    rerender({ n: 1, ready: true });
    expect(result.current.phase).toBe("in");
  });

  it("held (a hovered summary row): stays in after the fade-in, and fades out when the pointer leaves, not by the timer", () => {
    const { result, rerender } = renderHook(({ held }) => useHighlight(1, true, held), { initialProps: { held: true } });
    expect(result.current.phase).toBe("in");
    act(() => result.current.onEnd("in"));
    act(() => void vi.advanceTimersByTime(HIGHLIGHT_HOLD_MS * 3));
    expect(result.current.phase).toBe("in");
    rerender({ held: false });
    expect(result.current.phase).toBe("out");
    act(() => result.current.onEnd("out"));
    expect(result.current.phase).toBeUndefined();
  });

  it("held: leaving before the fade-in ends fades out once it has ended", () => {
    const { result, rerender } = renderHook(({ held }) => useHighlight(1, true, held), { initialProps: { held: true } });
    rerender({ held: false });
    expect(result.current.phase).toBe("in");
    act(() => result.current.onEnd("in"));
    act(() => void vi.advanceTimersByTime(HIGHLIGHT_HOLD_MS));
    expect(result.current.phase).toBe("out");
  });

  it("plays once per change", () => {
    const { result, rerender } = renderHook(({ n, ready }) => useHighlight(n, ready), { initialProps: { n: 1, ready: true } });
    act(() => result.current.onEnd("in"));
    act(() => void vi.advanceTimersByTime(HIGHLIGHT_HOLD_MS));
    act(() => result.current.onEnd("out"));
    rerender({ n: 1, ready: false });
    rerender({ n: 1, ready: true });
    expect(result.current.phase).toBeUndefined();
  });
});

describe("the canvas animates", () => {
  const run = (id: string) => `/api/v1/dashboards/d1/widgets/${id}/run`;
  const slot = (name: string) => screen.getByRole("region", { name }).querySelector<HTMLElement>(".pl-shell__slot")!;

  it("widgets ready together rise with steps 0, 1, 2, 3 in layout order; the content is not held back", async () => {
    const api = fakeApi();
    answerAll(api);
    renderCanvas(api);
    await within(screen.getByRole("region", { name: "Recent leads" })).findByRole("table");
    const steps = ["Leads", "Leads per month", "Leads by stage", "Recent leads"].map((n) => slot(n).style.getPropertyValue("--stagger-index"));
    expect(steps.every((s, i) => s === (i === 0 ? "" : String(i)))).toBe(true); // step 0 sets no variable: the stylesheet default is 0
    for (const n of ["Leads", "Leads per month", "Leads by stage", "Recent leads"]) expect(slot(n).className).toContain("pl-appear");
  });

  it("a widget that becomes ready later starts at 0", async () => {
    const api = fakeApi();
    let release: () => void = () => {};
    for (const id of ["leads-total", "leads-per-month", "leads-by-stage"]) api.on("POST", run(id), () => ok(id));
    api.on("POST", run("recent-leads"), () => new Promise((resolve) => (release = () => resolve(ok("recent-leads")))));
    renderCanvas(api);
    await within(screen.getByRole("region", { name: "Leads by stage" })).findByText(/qualified/);
    release();
    await within(screen.getByRole("region", { name: "Recent leads" })).findByRole("table");
    expect(slot("Recent leads").style.getPropertyValue("--stagger-index")).toBe("");
  });

  it("charts draw the first time; a new query fades the data in without a redraw", async () => {
    const api = fakeApi();
    answerAll(api);
    const view = renderCanvas(api);
    const line = () => screen.getByRole("region", { name: "Leads per month" });
    const bars = () => screen.getByRole("region", { name: "Leads by stage" });
    await waitFor(() => expect(bars().querySelector(".pl-bar-chart--grow")).not.toBeNull());
    await waitFor(() => expect(line().querySelector(".pl-lc--draw")).not.toBeNull());
    // a refined query: the same widget runs again
    const changed: Dashboard = JSON.parse(JSON.stringify(D));
    for (const w of changed.widgets) w.query = { ...w.query, limit: 7 } as typeof w.query;
    view.update({ dashboard: changed, version: 4 });
    await waitFor(() => expect(slot("Leads by stage").className).toContain("pl-appear--fade"));
    expect(bars().querySelector(".pl-bar-chart--grow")).toBeNull();
    expect(bars().querySelector(".pl-bar-row")).not.toBeNull();
    await waitFor(() => expect(slot("Leads per month").className).toContain("pl-appear--fade"));
    expect(line().querySelector(".pl-lc--draw")).toBeNull();
    expect(slot("Leads by stage").style.getPropertyValue("--stagger-index")).toBe("");
  });

  it("chart to table and back cross-fades and never draws again", async () => {
    const api = fakeApi();
    answerAll(api);
    const { user } = renderCanvas(api);
    const bars = () => screen.getByRole("region", { name: "Leads by stage" });
    await waitFor(() => expect(bars().querySelector(".pl-bar-chart--grow")).not.toBeNull());
    withAnimations();
    await user.click(within(bars()).getByRole("button", { name: "Show as table" }));
    expect(within(bars()).getByRole("table")).toBeTruthy();
    const ghost = bars().querySelector<HTMLElement>(".pl-leave")!;
    expect(ghost).not.toBeNull();
    expect(ghost.getAttribute("aria-hidden")).toBe("true");
    expect(ghost.hasAttribute("inert")).toBe(true);
    expect(ghost.querySelector(".pl-bar-chart")).not.toBeNull(); // the chart is what leaves
    expect(bars().querySelector(".view-swap__view.pl-appear--fade table")).not.toBeNull();
    animationEnd(ghost);
    expect(bars().querySelector(".pl-leave")).toBeNull();
    await user.click(within(bars()).getByRole("button", { name: "Show as chart" }));
    expect(bars().querySelector(".pl-bar-chart")).not.toBeNull();
    expect(bars().querySelector(".pl-bar-chart--grow")).toBeNull(); // no redraw
  });

  it("the inspector stays, inert, while it leaves, and goes when its exit has ended; focus returns at once", async () => {
    const api = fakeApi();
    answerAll(api);
    const { user, container } = renderCanvas(api);
    await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
    withAnimations();
    const opener = screen.getByRole("button", { name: "Show query of Leads" });
    await user.click(opener);
    const slotEl = container.querySelector<HTMLElement>(".inspector-slot")!;
    expect(slotEl.getAttribute("data-state")).toBe("open");
    await user.click(screen.getByRole("button", { name: /^Close/ }));
    expect(slotEl.getAttribute("data-state")).toBe("closed");
    expect(slotEl.hasAttribute("inert")).toBe(true);
    expect(container.querySelector(".inspector-slot")).toBe(slotEl);
    await waitFor(() => expect(document.activeElement).toBe(opener));
    animationEnd(slotEl);
    expect(container.querySelector(".inspector-slot")).toBeNull();
  });
});

describe("no literal duration or curve in the frontend stylesheets either", () => {
  const dir = join(import.meta.dirname, "../src");
  const sheets = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sheets(join(d, e.name)) : e.name.endsWith(".css") ? [join(d, e.name)] : []));
  // The designer's logo carries its own durations and curves (no motion token expresses a logo's choreography): one file, by path.
  const EXCEPTIONS = ["ui/paneloom-p.css"];
  it("the exception list is exactly the logo's stylesheet", () => {
    expect(EXCEPTIONS).toEqual(["ui/paneloom-p.css"]);
  });
  it("every transition and animation takes its time from a token (a loop that never ends is ambient)", () => {
    for (const f of sheets(dir)) {
      if (EXCEPTIONS.includes(relative(dir, f).split(sep).join("/"))) continue;
      const css = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      for (const decl of css.match(/(?:^|[;{\s])(?:transition|animation)\s*:[^;}]+/g) ?? []) {
        if (/\binfinite\b/.test(decl) || /:\s*none\b/.test(decl)) continue;
        expect(decl, f).toMatch(/var\(--motion-duration-/);
        expect(decl, f).not.toMatch(/cubic-bezier\(|\d(?:ms|s)\b/);
      }
    }
  });
});

describe("the exit of a dialog is in the stylesheet", () => {
  const css = readFileSync(join(import.meta.dirname, "../src/ui/ui.css"), "utf8");
  it("fades over fast with the exit curve (the same fade under reduced motion), and the dialog does not scale again", () => {
    expect(css).toMatch(/\.backdrop\[data-state="closed"\]\s*\{[^}]*animation: pl-out-fade var\(--motion-duration-fast\) var\(--motion-ease-exit\) forwards/);
    expect(css).toMatch(/\.backdrop\[data-state="closed"\] \.dialog\s*\{\s*animation: none/);
    expect(css.indexOf('.backdrop[data-state="closed"] .dialog')).toBeGreaterThan(-1);
  });
});
