import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { viewport } from "./canvas-helpers.js";
import { atLeast } from "../src/types.js";
import { ApiError, createApi } from "../src/api.js";
import { memoryStorage } from "./helpers.js";

beforeEach(() => viewport(1440));
afterEach(() => window.localStorage.clear());

const REC = { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: D };

function setup(o: { role?: string; level?: string; sources?: unknown[] } = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: o.role ?? "editor", label: "Ada" } } });
  api.on("GET", "/api/v1/sources", { body: { sources: o.sources ?? [SRC] } });
  api.on("GET", "/api/v1/dashboards/d1", { body: o.level ? { ...REC, access: { mode: "restricted", level: o.level } } : REC });
  api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 3, messages: [] } });
  for (const w of D.widgets) api.on("POST", `/api/v1/dashboards/d1/widgets/${w.id}/run`, { body: { columns: [], rows: [], rowCount: 0, truncated: false, durationMs: 1, sql: "SELECT 1", params: [] } });
  return api;
}
const menu = async (user: ReturnType<typeof renderApp>["user"]) => {
  await user.click(await screen.findByRole("button", { name: "Dashboard actions" }));
  return screen.getAllByRole("menuitem").map((i) => i.textContent);
};

describe("atLeast", () => {
  it("ranks view, edit, manage; an answer with no access counts as reaching", () => {
    expect(atLeast({ level: "view" }, "edit")).toBe(false);
    expect(atLeast({ level: "edit" }, "edit")).toBe(true);
    expect(atLeast({ level: "manage" }, "edit")).toBe(true);
    expect(atLeast({ level: "edit" }, "manage")).toBe(false);
    expect(atLeast(undefined, "manage")).toBe(true);
  });
});

describe("controls follow the level on the dashboard", () => {
  it("view: no Rename, Duplicate-less edit controls, no Delete, no message box", async () => {
    const { user } = renderApp(setup({ level: "view" }), { hash: "#/dashboards/d1" });
    // Duplicate stays: it makes a new dashboard on a source the person may use
    expect(await menu(user)).toEqual(["Copy link", "Copy for AI", "Duplicate", "Version history"]);
    expect(screen.queryByLabelText("Message to Ask AI")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Edit / })).toBeNull();
  });

  it.each(["edit", "manage"])("%s: Rename and Delete, the message box and the edit buttons", async (level) => {
    const { user } = renderApp(setup({ level }), { hash: "#/dashboards/d1" });
    // Share… is for `manage` only (a person's session)
    expect(await menu(user)).toEqual(level === "manage" ? ["Copy link", "Copy for AI", "Share…", "Email report…", "Rename", "Duplicate", "Version history", "Delete dashboard"] : ["Copy link", "Copy for AI", "Email report…", "Rename", "Duplicate", "Version history", "Delete dashboard"]);
    expect(screen.getByLabelText("Message to Ask AI")).toBeTruthy();
  });

  it("no access object (all open, an older server): the role decides, as before", async () => {
    const { user } = renderApp(setup(), { hash: "#/dashboards/d1" });
    expect(await menu(user)).toContain("Delete dashboard");
    expect(screen.getByLabelText("Message to Ask AI")).toBeTruthy();
  });

  it("the role stays the ceiling: a viewer with a manage level has no edit controls", async () => {
    const { user } = renderApp(setup({ role: "viewer", level: "manage" }), { hash: "#/dashboards/d1" });
    expect(await menu(user)).toEqual(["Copy link", "Copy for AI", "Version history"]);
  });

  it("edit without use of the source: no message box (no generate, no edit with AI) and no Duplicate; the rest stays", async () => {
    const { user } = renderApp(setup({ level: "edit", sources: [] }), { hash: "#/dashboards/d1" });
    expect(await menu(user)).toEqual(["Copy link", "Copy for AI", "Email report…", "Rename", "Version history", "Delete dashboard"]);
    expect(screen.queryByLabelText("Message to Ask AI")).toBeNull();
  });

  it("writes no grant list and no group name to the URL or localStorage", async () => {
    window.localStorage.clear();
    const { store } = renderApp(setup({ level: "manage" }), { hash: "#/dashboards/d1" });
    await screen.findByRole("button", { name: "Dashboard actions" });
    expect(window.location.hash).toBe("#/dashboards/d1");
    expect(JSON.stringify([window.localStorage, store.getItem("x")])).not.toMatch(/grant|group/i);
    expect(Object.keys(window.localStorage).join()).not.toMatch(/grant|group|access/i);
  });
});

describe("a dashboard whose source is not visible", () => {
  it("the page shows the title and a neutral source label", async () => {
    renderApp(setup({ level: "view", sources: [] }), { hash: "#/dashboards/d1" });
    await screen.findByRole("heading", { level: 1, name: "CRM overview" });
    await waitFor(() => expect(document.querySelector(".pl-page-header__meta")!.textContent).toMatch(/^Another source · /));
    expect(document.body.textContent).not.toContain("CRM ·");
  });

  it("the list card shows the title and the neutral label, with no source name", async () => {
    const api = setup({ sources: [] });
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [{ id: "d1", sourceId: "hidden", title: "HR pay", version: 1, updatedAt: "2026-10-01T10:00:00.000Z", layout: [], widgetCount: 0, restricted: true }] } });
    renderApp(api, { hash: "#/dashboards" });
    expect(await screen.findByText("HR pay")).toBeTruthy();
    expect(document.body.textContent).toContain("Another source · No widgets yet");
    expect(screen.getByRole("main").querySelector('a[href^="#/sources"]')).toBeNull();
  });
});

describe("a 404 of the dashboard on screen", () => {
  it("returns to the list through the not-found screen", async () => {
    const api = setup({ level: "edit" });
    api.on("POST", `/api/v1/dashboards/d1/widgets/${D.widgets[0]!.id}/run`, { status: 404, body: { error: "dashboard_not_found" } });
    renderApp(api, { hash: "#/dashboards/d1" });
    expect(await screen.findByRole("heading", { level: 1, name: "Can’t open this dashboard" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to dashboards" }).getAttribute("href")).toBe("#/dashboards");
  });

  it("a widget_not_found 404 does not leave the dashboard", async () => {
    const api = setup({ level: "edit" });
    api.on("POST", `/api/v1/dashboards/d1/widgets/${D.widgets[0]!.id}/run`, { status: 404, body: { error: "widget_not_found" } });
    renderApp(api, { hash: "#/dashboards/d1" });
    expect(await screen.findByRole("heading", { level: 1, name: "CRM overview" })).toBeTruthy();
    expect(screen.queryByText("Page not found")).toBeNull();
  });
});

describe("the api", () => {
  it("403 keeps its status and code, the new routes use the documented paths", async () => {
    const a = fakeApi();
    a.on("GET", "/api/v1/dashboards/d1/grants", { status: 403, body: { error: "forbidden" } });
    a.on("POST", "/api/v1/sources/s1/grants", { body: {} });
    a.on("PATCH", "/api/v1/sources/s1/access", { body: {} });
    a.on("GET", "/api/v1/people", { body: { people: [] } });
    const api = createApi({ fetch: a.fetch, storage: memoryStorage({ "paneloom.token": "t" }), onUnauthorized: () => {} });
    await expect(api.getDashboardGrants("d1")).rejects.toMatchObject({ status: 403, code: "forbidden" });
    expect(new ApiError(403, "forbidden").code).toBe("forbidden");
    await api.grantSource("s1", { kind: "group", id: "g" });
    await api.setSourceAccess("s1", "restricted", true);
    await api.listPeople("ad");
    expect(a.callsTo("POST", "/api/v1/sources/s1/grants")[0]!.body).toEqual({ principal: { kind: "group", id: "g" }, level: "use" });
    expect(a.callsTo("PATCH", "/api/v1/sources/s1/access")[0]!.body).toEqual({ mode: "restricted", restrictDashboards: true });
    expect(a.callsTo("GET", "/api/v1/people")[0]!.query.get("q")).toBe("ad");
  });
});
