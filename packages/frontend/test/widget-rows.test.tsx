import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { D, fakeApi } from "./helpers.js";
import { answerAll, renderCanvas, viewport } from "./canvas-helpers.js";
import { dropPlaces, keyTarget, placeText } from "../src/canvas/arrange.js";
import { layoutRows } from "@paneloom/catalog/rows";
import { thumbnailRows } from "../src/thumbnail-rows.js";

// widget-rows (#922): moving and resizing by keyboard and pointer, saving into the current version, conflicts and failures
const realMedia = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  cleanup();
  window.matchMedia = realMedia;
  vi.useRealTimers();
});

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
/** Leads (a KPI card) beside Leads per month in one row of 4, Recent leads alone in a row of 5: in row form, so the canvas draws it as stored. */
const ROWS: Dashboard = (() => {
  const d = clone(D);
  const at = (id: string, layout: object) => ({ ...d.widgets.find((w) => w.id === id)!, layout });
  return { ...d, widgets: [at("leads-total", { col: 0, row: 0, w: 3, h: 4 }), at("leads-per-month", { col: 3, row: 0, w: 9, h: 4 }), at("recent-leads", { col: 0, row: 4, w: 12, h: 5 })] } as Dashboard;
})();
const LAYOUT = "/api/v1/dashboards/d1/layout";
const order = () => [...document.querySelectorAll(".canvas-grid > .widget")].map((e) => e.getAttribute("aria-label"));
const saved = (layout: Record<string, object>, revision = 1) => ({
  body: { id: "d1", sourceId: "s1", title: ROWS.title, version: 3, layoutRevision: revision, updatedAt: "2026-12-08T10:00:00.000Z", dashboard: { ...ROWS, widgets: ROWS.widgets.map((w) => ({ ...w, layout: layout[w.id] })) } },
});

describe("moving by keyboard", () => {
  it("Right, then Down: after the chart, then a row of its own; the focus stays, the live region says where, one save after 500 ms", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("PUT", LAYOUT, (c) => saved((c.body as { layout: Record<string, object> }).layout));
    const { user } = renderCanvas(api, { dashboard: ROWS });
    const grip = screen.getByRole("button", { name: "Move Leads" });
    grip.focus();
    await user.keyboard("{ArrowRight}");
    expect(order()).toEqual(["Leads per month", "Leads", "Recent leads"]);
    await user.keyboard("{ArrowDown}");
    expect(order()).toEqual(["Leads per month", "Leads", "Recent leads"]);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Move Leads");
    expect(screen.getByText("Leads: row 2, place 1 of 1.")).toBeTruthy();
    expect(api.callsTo("PUT", LAYOUT)).toHaveLength(0);
    const [call] = await api.waitForCalls("PUT", LAYOUT);
    expect(call!.body).toEqual({
      baseVersion: 3,
      layoutRevision: 0,
      layout: { "leads-total": { col: 0, row: 4, w: 12, h: 2 }, "leads-per-month": { col: 0, row: 0, w: 12, h: 4 }, "recent-leads": { col: 0, row: 6, w: 12, h: 5 } },
    });
    await act(() => new Promise((r) => setTimeout(r, 600)));
    expect(api.callsTo("PUT", LAYOUT)).toHaveLength(1);
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
  });

  it("a widget alone in its row gets no flat drop line right above or below its row", () => {
    const rows = layoutRows(ROWS.widgets.filter((w) => w.component !== "Filter"));
    const box = () => ({ left: 0, top: 0, right: 10, bottom: 10 });
    const keys = (id: string) => dropPlaces(rows, rows.map((r, row) => ({ row, ids: r.ids })), box, box(), id).filter((d) => "newRow" in d.target).map((d) => (d.target as { newRow: number }).newRow);
    expect(keys("recent-leads")).toEqual([0]);
    expect(keys("leads-total")).toEqual([0, 1, 2]);
  });

  it("the arrow rules: nothing at the ends; Up and Down make a new row or join the next one", () => {
    const rows = layoutRows(ROWS.widgets.filter((w) => w.component !== "Filter"));
    expect(keyTarget(rows, "leads-total", "ArrowLeft")).toBeUndefined();
    expect(keyTarget(rows, "leads-per-month", "ArrowRight")).toBeUndefined();
    expect(keyTarget(rows, "leads-total", "ArrowUp")).toEqual({ newRow: 0 });
    expect(keyTarget(rows, "recent-leads", "ArrowUp")).toEqual({ row: 0 });
    expect(keyTarget(rows, "recent-leads", "ArrowDown")).toBeUndefined();
    expect(placeText(rows, "leads-per-month", "Leads per month")).toBe("Leads per month: row 1, place 2 of 2.");
  });
});

describe("resizing by keyboard", () => {
  it("the width separator says its columns and moves by one; Enter gives the default; the height separator by rows", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("PUT", LAYOUT, (c) => saved((c.body as { layout: Record<string, object> }).layout));
    const { user } = renderCanvas(api, { dashboard: ROWS });
    const width = screen.getByRole("separator", { name: "Width of Leads and Leads per month" });
    expect([width.getAttribute("aria-orientation"), width.getAttribute("aria-valuetext"), width.getAttribute("aria-valuemin"), width.getAttribute("aria-valuemax")]).toEqual(["vertical", "3 of 12 columns", "2", "9"]);
    width.focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByRole("separator", { name: "Width of Leads and Leads per month" }).getAttribute("aria-valuetext")).toBe("5 of 12 columns");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("separator", { name: "Width of Leads and Leads per month" }).getAttribute("aria-valuetext")).toBe("3 of 12 columns");
    const height = screen.getByRole("separator", { name: "Height of row 1" });
    expect([height.getAttribute("aria-orientation"), height.getAttribute("aria-valuetext")]).toEqual(["horizontal", "4 rows"]);
    height.focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("separator", { name: "Height of row 1" }).getAttribute("aria-valuetext")).toBe("5 rows");
    expect(screen.getByRole("region", { name: "Leads" }).style.height).toBe("calc(var(--layout-row-unit) * 5 + var(--layout-gutter) * 4)");
    await api.waitForCalls("PUT", LAYOUT);
  });

  it("a viewer, and a canvas under 600 px, have no grip and no separator", () => {
    const api = fakeApi();
    answerAll(api);
    renderCanvas(api, { dashboard: ROWS, role: "viewer" });
    expect(screen.queryByRole("button", { name: /^Move / })).toBeNull();
    expect(screen.queryAllByRole("separator").filter((s) => s.classList.contains("canvas-gutter"))).toHaveLength(0);
    cleanup();
    viewport(500);
    renderCanvas(api, { dashboard: ROWS });
    expect(screen.queryByRole("button", { name: /^Move / })).toBeNull();
    expect(document.querySelectorAll(".canvas-gutter")).toHaveLength(0);
  });

  it("a row in two lines has no width separator", () => {
    viewport(700);
    const api = fakeApi();
    answerAll(api);
    const four = { ...ROWS, widgets: [0, 1, 2, 3].map((i) => ({ ...clone(ROWS.widgets[0]!), id: `k${i}`, props: { title: `K${i}` }, layout: { col: i * 3, row: 0, w: 3, h: 2 } })) } as Dashboard;
    renderCanvas(api, { dashboard: four });
    expect(document.querySelectorAll(".canvas-gutter--w")).toHaveLength(0);
    expect(screen.getByRole("separator", { name: "Height of row 1" })).toBeTruthy();
  });
});

describe("saving", () => {
  it("a conflict loads the dashboard again and says so; nothing of the change stays", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("PUT", LAYOUT, { status: 409, body: { error: "version_conflict", currentVersion: 3, currentLayoutRevision: 1 } });
    api.on("GET", "/api/v1/dashboards/d1", saved(Object.fromEntries(ROWS.widgets.map((w) => [w.id, w.layout]))));
    const { user } = renderCanvas(api, { dashboard: ROWS });
    screen.getByRole("button", { name: "Move Leads" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(await screen.findByText("The dashboard changed in the meantime, so your change was not saved. Try again.")).toBeTruthy();
    await waitFor(() => expect(order()).toEqual(["Leads", "Leads per month", "Recent leads"]));
  });

  it("any other failure goes back to the last saved layout and says the layout was not saved", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("PUT", LAYOUT, { status: 500, body: { error: "internal" } });
    const { user } = renderCanvas(api, { dashboard: ROWS });
    screen.getByRole("button", { name: "Move Leads" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(order()).toEqual(["Leads per month", "Leads", "Recent leads"]);
    expect(await screen.findByText("The layout wasn’t saved. Try again.")).toBeTruthy();
    expect(order()).toEqual(["Leads", "Leads per month", "Recent leads"]);
  });
});

describe("moving by pointer", () => {
  it("Escape while dragging puts the widget back and sends nothing; a press on Show query starts no drag", async () => {
    const api = fakeApi();
    answerAll(api);
    renderCanvas(api, { dashboard: ROWS });
    const header = within(screen.getByRole("region", { name: "Leads" })).getByRole("heading", { name: "Leads" });
    fireEvent.pointerDown(header, { button: 0, pointerType: "mouse", clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { clientX: 40, clientY: 40 });
    expect(document.querySelector(".widget--placeholder")?.getAttribute("aria-label")).toBe("Leads");
    expect(document.querySelector(".pl-drag-chip")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.pointerUp(window);
    expect(document.querySelector(".widget--placeholder")).toBeNull();
    expect(document.querySelector(".pl-drag-chip")).toBeNull();
    const show = screen.getByRole("button", { name: "Show query for Leads" });
    fireEvent.pointerDown(show, { button: 0, pointerType: "mouse", clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { clientX: 40, clientY: 40 });
    expect(document.querySelector(".widget--placeholder")).toBeNull();
    fireEvent.pointerUp(window);
    await act(() => new Promise((r) => setTimeout(r, 600)));
    expect(api.callsTo("PUT", LAYOUT)).toHaveLength(0);
  });
});

describe("the thumbnail draws rows", () => {
  it("a row the model sized is drawn at its default sizes", () => {
    const cells = thumbnailRows([
      { x: 0, y: 0, w: 3, h: 2, type: "KpiCard" },
      { x: 3, y: 0, w: 9, h: 3, type: "LineChart" },
      { x: 0, y: 0, w: 3, h: 1, type: "Filter" },
    ]);
    expect(cells.map((c) => [c.type, c.x, c.y, c.w, c.h])).toEqual([["KpiCard", 0, 0, 3, 4], ["LineChart", 3, 0, 9, 4]]);
  });
});

describe("review fixes (#982)", () => {
  const swapped = (): Dashboard => ({
    ...ROWS,
    widgets: ROWS.widgets.map((w) => (w.id === "leads-total" ? { ...w, layout: { col: 9, row: 0, w: 3, h: 4 } } : w.id === "leads-per-month" ? { ...w, layout: { col: 0, row: 0, w: 9, h: 4 } } : w)),
  });

  it("another editor's layout of the same version, read again by the page, replaces the canvas; the next move is based on it and sends its revision", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("PUT", LAYOUT, (c) => saved((c.body as { layout: Record<string, object> }).layout, 2));
    const { user, update } = renderCanvas(api, { dashboard: ROWS, layoutRevision: 0 });
    expect(order()).toEqual(["Leads", "Leads per month", "Recent leads"]);
    // the page read the dashboard again (a chat turn answered version_changed): the same version at revision 1, with the other editor's layout
    update({ dashboard: swapped(), layoutRevision: 1 });
    expect(order()).toEqual(["Leads per month", "Leads", "Recent leads"]);
    screen.getByRole("button", { name: "Move Leads" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(order()).toEqual(["Leads", "Leads per month", "Recent leads"]);
    const [call] = await api.waitForCalls("PUT", LAYOUT);
    expect(call!.body).toMatchObject({ baseVersion: 3, layoutRevision: 1 });
  });

  it("a slow save does not step the layout back while a keyboard change waits for its 500 ms", async () => {
    const api = fakeApi();
    answerAll(api);
    let release: () => void = () => {};
    let n = 0;
    api.on("PUT", LAYOUT, (c) => {
      const layout = (c.body as { layout: Record<string, object> }).layout;
      n++;
      return n === 1 ? new Promise((r) => (release = () => r(saved(layout)))) : saved(layout, 2);
    });
    const { user } = renderCanvas(api, { dashboard: ROWS, layoutRevision: 0 });
    screen.getByRole("button", { name: "Move Leads" }).focus();
    await user.keyboard("{ArrowRight}");
    await api.waitForCalls("PUT", LAYOUT);
    // a second step while the first save is on its way
    await user.keyboard("{ArrowDown}");
    const grows = () => [...document.querySelectorAll(".canvas-grid > .widget")].map((e) => `${e.getAttribute("aria-label")}:${(e as HTMLElement).style.flexGrow}`);
    const drawn = grows();
    await act(async () => release());
    expect(grows()).toEqual(drawn);
    await api.waitForCalls("PUT", LAYOUT, 2);
    expect(grows()).toEqual(drawn);
  });

  it("a press on a gutter reaches the document, so an open popover or menu closes on it", () => {
    const api = fakeApi();
    answerAll(api);
    renderCanvas(api, { dashboard: ROWS });
    const away = vi.fn();
    document.addEventListener("pointerdown", away);
    fireEvent.pointerDown(screen.getByRole("separator", { name: "Height of row 1" }), { button: 0, pointerType: "mouse" });
    fireEvent.pointerUp(window);
    document.removeEventListener("pointerdown", away);
    expect(away).toHaveBeenCalledTimes(1);
  });

  it("a press on a gutter with no movement is a click: it clears the selection as the empty canvas does", async () => {
    const api = fakeApi();
    answerAll(api);
    const { user } = renderCanvas(api, { dashboard: ROWS });
    await user.click(screen.getByRole("button", { name: "Show query for Leads" }));
    expect(screen.getByRole("complementary")).toBeTruthy();
    const gutter = screen.getByRole("separator", { name: "Height of row 1" });
    fireEvent.pointerDown(gutter, { button: 0, pointerType: "mouse", clientX: 100, clientY: 100 });
    fireEvent.pointerUp(window, { clientX: 100, clientY: 100 });
    fireEvent.click(gutter);
    await waitFor(() => expect(screen.queryByRole("complementary")).toBeNull());
  });
});
