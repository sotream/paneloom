import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { viewport } from "./canvas-helpers.js";
import { forgetDraftMemory } from "../src/new-dashboard.js";

const REC = { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: D };
const CARD_REC = { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "x", dashboard: { version: 2, title: "CRM overview", widgets: [] } };
const DASHBOARDS = [{ id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-02T10:00:00.000Z", widgetCount: 0, layout: [] }];

beforeEach(() => viewport(1440));
afterEach(() => {
  window.localStorage.clear();
  forgetDraftMemory();
});

function setup(o: { role?: string; level?: string; dashboards?: boolean } = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: o.role ?? "editor", label: "Ada" } } });
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/dashboards/d1", { body: o.level ? { ...REC, access: { mode: "restricted", level: o.level } } : REC });
  api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 3, messages: [] } });
  for (const w of D.widgets) api.on("POST", `/api/v1/dashboards/d1/widgets/${w.id}/run`, { body: { columns: [], rows: [], rowCount: 0, truncated: false, durationMs: 1, sql: "SELECT 1", params: [] } });
  api.on("PUT", "/api/v1/dashboards/d1", (c) => ({ body: { ...REC, version: 4, dashboard: (c.body as { dashboard: unknown }).dashboard } }));
  if (o.dashboards) {
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: DASHBOARDS } });
    api.on("GET", "/api/v1/dashboards/d1", { body: CARD_REC });
  }
  return api;
}

const titleInput = () => screen.getByLabelText("Dashboard title") as HTMLInputElement;

describe("the header's pencil button", () => {
  it("is an always-visible button named and tooltipped 'Rename dashboard', right of the title and before the ⋯ button", async () => {
    renderApp(setup(), { hash: "#/dashboards/d1" });
    const pencil = await screen.findByRole("button", { name: "Rename dashboard" });
    expect(pencil.querySelector(".pl-gesture--pencil")).toBeTruthy();
    expect(pencil.closest(".pl-page-header__side")).toBeTruthy();
    const side = pencil.closest(".pl-page-header__side")!;
    // the pencil (inside its tooltip anchor) first, then the menu
    const [first, second] = [...side.children];
    expect(first!.contains(pencil)).toBe(true);
    expect(second!.className).toContain("pl-menu");
  });

  it("is shown for an editor, and not for a viewer or a view-level dashboard", async () => {
    const editor = renderApp(setup(), { hash: "#/dashboards/d1" });
    await screen.findByRole("button", { name: "Rename dashboard" });
    editor.unmount();

    const viewer = renderApp(setup({ role: "viewer" }), { hash: "#/dashboards/d1" });
    await screen.findByRole("heading", { level: 1, name: "CRM overview" });
    expect(screen.queryByRole("button", { name: "Rename dashboard" })).toBeNull();
    viewer.unmount();

    renderApp(setup({ level: "view" }), { hash: "#/dashboards/d1" });
    await screen.findByRole("heading", { level: 1, name: "CRM overview" });
    expect(screen.queryByRole("button", { name: "Rename dashboard" })).toBeNull();
  });

  it("opens the same field as the menu's Rename, all text selected, and hides itself while open", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    const input = titleInput();
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, "CRM overview".length]);
    expect(screen.queryByRole("button", { name: "Rename dashboard" })).toBeNull();
  });

  it("Enter saves one new version with PUT, then focus is on the title", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.keyboard("Sales{Enter}");
    expect(await screen.findByRole("heading", { level: 1, name: "Sales" })).toBeTruthy();
    const calls = await api.waitForCalls("PUT", "/api/v1/dashboards/d1", 1);
    expect(calls[0]!.body).toMatchObject({ baseVersion: 3, dashboard: { title: "Sales" } });
    await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"));
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(1);
  });

  it("leaving the field saves, and Enter followed by the blur it causes saves once", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.keyboard("Sales");
    await user.tab();
    await waitFor(() => expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(1));
    expect(await screen.findByRole("heading", { level: 1, name: "Sales" })).toBeTruthy();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(1);
  });

  it("Escape cancels: nothing is saved and the title is the previous one", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.keyboard("Sales{Escape}");
    expect(screen.queryByLabelText("Dashboard title")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "CRM overview" })).toBeTruthy();
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
  });

  it("an empty or an unchanged value saves nothing, on Enter and on leaving the field", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.clear(titleInput());
    await user.keyboard("{Enter}");
    expect(screen.getByRole("heading", { level: 1, name: "CRM overview" })).toBeTruthy();
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.keyboard("{Enter}");
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.tab();
    expect(screen.queryByLabelText("Dashboard title")).toBeNull();
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
  });

  it("the menu's Rename opens the same field with all the text selected", async () => {
    const { user } = renderApp(setup(), { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Dashboard actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const input = titleInput();
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, "CRM overview".length]);
  });
});

describe("the header on a narrow width", () => {
  it("the title is one line with an ellipsis and the pencil and ⋯ buttons sit in the side row that does not shrink", async () => {
    viewport(360);
    renderApp(setup(), { hash: "#/dashboards/d1" });
    const h1 = await screen.findByRole("heading", { level: 1, name: "CRM overview" });
    expect(h1.closest(".pl-page-header--nested")).toBeTruthy();
    expect(h1.className).toContain("pl-page-header__title");
    expect(screen.getByRole("button", { name: "Rename dashboard" }).closest(".pl-page-header__side")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Dashboard actions" }).closest(".pl-page-header__side")).toBeTruthy();
  });
});

describe("the pencil on a draft", () => {
  it("focuses the draft's title field with its text selected, and sends nothing", async () => {
    const api = setup();
    api.on("POST", "/api/v1/dashboards", { body: { id: "x", version: 1, title: "x", dashboard: D } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await user.type(await screen.findByLabelText("Dashboard title"), "Sales");
    await user.click(screen.getByRole("button", { name: "Rename dashboard" }));
    const input = titleInput();
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, "Sales".length]);
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Dashboard actions" })).toBeNull();
  });
});

describe("the dashboard card's Rename", () => {
  it("leaving the field saves one PUT with the typed title", async () => {
    const api = setup({ dashboards: true });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.clear(await screen.findByLabelText("Dashboard title"));
    await user.type(screen.getByLabelText("Dashboard title"), "Sales");
    await user.tab();
    expect(await screen.findByRole("link", { name: "Sales" })).toBeTruthy();
    await waitFor(() => expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(1));
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")[0]!.body).toMatchObject({ baseVersion: 3, dashboard: { title: "Sales" } });
  });

  it("an empty or unchanged value on leaving the field sends no PUT", async () => {
    const api = setup({ dashboards: true });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.clear(await screen.findByLabelText("Dashboard title"));
    await user.tab();
    expect(await screen.findByRole("link", { name: "CRM overview" })).toBeTruthy();
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
  });
});
