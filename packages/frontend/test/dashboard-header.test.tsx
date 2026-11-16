import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { copyTitle } from "../src/screens/dashboard-header.js";

const REC = { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: D };
const NOW = Date.parse("2026-10-03T10:00:00.000Z");

function setup(role = "editor") {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role, label: "Ada" } } });
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/dashboards/d1", { body: REC });
  for (const w of D.widgets) {
    api.on("POST", `/api/v1/dashboards/d1/widgets/${w.id}/run`, { body: { columns: [], rows: [], rowCount: 0, truncated: false, durationMs: 1, sql: "SELECT 1", params: [] } });
  }
  return api;
}

const open = async (user: ReturnType<typeof renderApp>["user"]) => {
  await user.click(await screen.findByRole("button", { name: "Dashboard actions" }));
};

describe("the dashboard page header", () => {
  it("has the back link, the title, the metadata row and the menu", async () => {
    renderApp(setup(), { hash: "#/dashboards/d1", now: () => NOW });
    const h1 = await screen.findByRole("heading", { level: 1, name: "CRM overview" });
    expect(screen.getByRole("link", { name: "‹ Dashboards" }).getAttribute("href")).toBe("#/dashboards");
    const meta = h1.closest("main")!.querySelector(".screen-meta")!;
    expect(meta.textContent).toBe(`CRM · ${D.widgets.length} widgets · Updated 2 d ago`);
  });

  it("the menu, in order: Rename, Duplicate, Copy link, Copy for AI, Version history, a divider, Delete dashboard", async () => {
    const { user } = renderApp(setup());
    window.location.hash = "#/dashboards/d1";
    await open(user);
    const items = screen.getAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual(["Rename", "Duplicate", "Copy link", "Copy for AI", "Version history", "Delete dashboard"]);
    expect(items[5]!.className).toContain("pl-menu-item--danger");
    const kids = [...screen.getByRole("menu").children];
    expect(kids[kids.length - 2]!.getAttribute("role")).toBe("separator");
    expect(kids[kids.length - 1]).toBe(items[5]);
  });

  it("a viewer's menu has Copy link, Copy for AI and Version history only: no Rename, Duplicate, divider or Delete", async () => {
    const { user } = renderApp(setup("viewer"), { hash: "#/dashboards/d1" });
    await open(user);
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Copy link", "Copy for AI", "Version history"]);
    expect(screen.getByRole("menu").querySelector('[role="separator"]')).toBeNull();
  });

  it("Rename: Enter saves a new version with PUT, Escape cancels", async () => {
    const api = setup();
    api.on("PUT", "/api/v1/dashboards/d1", (c) => ({ body: { ...REC, version: 4, title: (c.body as { dashboard: { title: string } }).dashboard.title, dashboard: (c.body as { dashboard: unknown }).dashboard } }));
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const input = (await screen.findByLabelText("Dashboard title")) as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Dashboard title")).toBeNull();
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.clear(await screen.findByLabelText("Dashboard title"));
    await user.type(screen.getByLabelText("Dashboard title"), "Sales{Enter}");
    expect(await screen.findByRole("heading", { level: 1, name: "Sales" })).toBeTruthy();
    const call = api.callsTo("PUT", "/api/v1/dashboards/d1")[0]!;
    expect(call.body).toMatchObject({ baseVersion: 3, dashboard: { title: "Sales" } });
  });

  it("Duplicate: stores a copy with the same source and content, titled '<title> (copy)', and opens it", async () => {
    const api = setup();
    api.on("POST", "/api/v1/dashboards", (c) => ({ status: 201, body: { ...REC, id: "d2", version: 1, title: (c.body as { dashboard: { title: string } }).dashboard.title } }));
    api.on("GET", "/api/v1/dashboards/d2", { body: { ...REC, id: "d2", version: 1, title: "CRM overview (copy)", dashboard: { ...D, title: "CRM overview (copy)" } } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Duplicate" }));
    await waitFor(() => expect(window.location.hash).toBe("#/dashboards/d2"));
    const call = api.callsTo("POST", "/api/v1/dashboards")[0]!;
    expect(call.body).toEqual({ sourceId: "s1", dashboard: { ...D, title: "CRM overview (copy)" } });
    expect(await screen.findByRole("heading", { level: 1, name: "CRM overview (copy)" })).toBeTruthy();
  });

  it("the copy's title is cut to the title limit", () => {
    expect(copyTitle("a".repeat(120))).toBe(`${"a".repeat(113)} (copy)`);
    expect(copyTitle("Shop sales")).toBe("Shop sales (copy)");
  });

  it("Copy link says Copied in the item; Copy for AI copies each widget's text", async () => {
    const api = setup();
    for (const w of D.widgets) api.on("POST", `/api/v1/dashboards/d1/widgets/${w.id}/copy`, { body: { forAi: `text of ${w.id}`, sql: "SELECT 1" } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    let written = "";
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => void (written = t) } });
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Copy link" }));
    expect(await screen.findByRole("menuitem", { name: "Copied" })).toBeTruthy();
    expect(written).toMatch(/#\/dashboards\/d1$/);
    await user.click(screen.getByRole("menuitem", { name: "Copy for AI" }));
    await waitFor(() => expect(written).toContain("text of"));
    expect(written.split("\n\n---\n\n")).toHaveLength(D.widgets.filter((w) => w.component !== "Filter").length);
  });

  it("Version history lists the versions, newest first", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards/d1/versions", { body: { versions: [{ version: 3, reason: "save", createdAt: "2026-10-02T10:00:00.000Z", widgetId: null, change: null }, { version: 1, reason: "generate", createdAt: "2026-10-01T10:00:00.000Z", widgetId: null, change: null, request: "Leads per month" }] } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Version history" }));
    const d = await screen.findByRole("dialog", { name: "Version history" });
    expect(within(d).getAllByRole("listitem").map((l) => l.firstChild?.textContent)).toEqual(["Version 3: Saved", 'Version 1: Created from "Leads per month"']);
  });

  it("Delete dashboard asks, deletes and goes to the list", async () => {
    const api = setup();
    api.on("DELETE", "/api/v1/dashboards/d1", { status: 204 });
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Delete dashboard" }));
    const d = screen.getByRole("alertdialog", { name: "Delete CRM overview?" });
    await user.click(within(d).getByRole("button", { name: "Delete dashboard" }));
    await waitFor(() => expect(window.location.hash).toBe("#/dashboards"));
    expect(api.callsTo("DELETE", "/api/v1/dashboards/d1")).toHaveLength(1);
  });
});
