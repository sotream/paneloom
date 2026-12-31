import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC } from "./helpers.js";

const DS = [
  {
    id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-02T10:00:00.000Z", widgetCount: 2,
    layout: [{ x: 0, y: 0, w: 3, h: 2, type: "KpiCard" }, { x: 0, y: 2, w: 12, h: 4, type: "LineChart" }],
  },
  { id: "d2", sourceId: "s1", title: "Pipeline", version: 1, updatedAt: "2026-10-01T09:30:00.000Z", widgetCount: 1, layout: [{ x: 0, y: 0, w: 6, h: 4, type: "DataTable" }] },
];

function setup(dashboards: unknown[] = DS, sources: unknown[] = [SRC]) {
  const api = fakeApi();
  api.on("GET", "/api/v1/dashboards", { body: { dashboards } });
  api.on("GET", "/api/v1/sources", { body: { sources } });
  return api;
}

describe("dashboards page", () => {
  it("shows a card per dashboard: thumbnail, title, source, widget count, update time", async () => {
    renderApp(setup(), { hash: "#/dashboards" });
    const a = await screen.findByRole("link", { name: "CRM overview" });
    expect(a.getAttribute("href")).toBe("#/dashboards/d1");
    expect(screen.getByRole("link", { name: "Pipeline" }).getAttribute("href")).toBe("#/dashboards/d2");
    const card = a.closest("li")!;
    // the source and the widget count on the second line, the update time on the first
    expect(card.querySelector(".pl-dcard__source")!.textContent).toBe("CRM");
    expect(card.querySelector(".pl-dcard__count")!.textContent).toBe("2 widgets");
    expect(screen.getByRole("link", { name: "Pipeline" }).closest("li")!.querySelector(".pl-dcard__count")!.textContent).toBe("1 widget");
    expect(card.querySelector("time")!.getAttribute("title")).toBeNull();
    expect(document.getElementById(card.querySelector("a")!.getAttribute("aria-describedby")!)!.textContent).toMatch(/^Updated .+, CRM$/);
    expect(card.querySelector("time")!.textContent).toMatch(/^Updated /);
    expect(card.querySelector("time")?.getAttribute("datetime")).toBe("2026-10-02T10:00:00.000Z");
    // the thumbnail: a rectangle per widget, hidden from assistive technology, no text
    const thumb = card.querySelector(".pl-thumb")!;
    expect(thumb.getAttribute("aria-hidden")).toBe("true");
    expect(thumb.querySelectorAll("rect.pl-thumb__cell")).toHaveLength(2);
    expect(thumb.textContent).toBe("");
  });

  it("puts the menu button beside the link, never inside it", async () => {
    renderApp(setup(), { hash: "#/dashboards" });
    const link = await screen.findByRole("link", { name: "CRM overview" });
    const button = screen.getByRole("button", { name: "Actions for CRM overview" });
    expect(link.contains(button)).toBe(false);
    expect(link.closest("li")!.contains(button)).toBe(true);
    expect(link.querySelector("button")).toBeNull();
  });

  it("deletes through the card's menu and the confirmation", async () => {
    const api = setup();
    api.on("DELETE", "/api/v1/dashboards/d1", { status: 204 });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    const items = screen.getAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual(["Rename", "Duplicate", "Copy link", "Delete dashboard"]);
    // Delete is last, after a divider, in the danger tone
    expect(items[3]!.className).toContain("pl-menu-item--danger");
    expect(screen.getByRole("menu").querySelector('[role="separator"]')).toBeTruthy();
    await user.click(items[3]!);
    const d = screen.getByRole("alertdialog", { name: "Delete “CRM overview”?" });
    expect(document.getElementById(d.getAttribute("aria-describedby")!)!.textContent).toBe("The dashboard and its version history will be deleted. This can’t be undone.");
    expect(within(d).getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual(["Close", "Cancel", "Delete dashboard"]);
    expect(document.activeElement).toBe(within(d).getByRole("button", { name: "Cancel" }));
    expect(within(d).getByRole("button", { name: "Delete dashboard" }).className).toContain("pl-button--danger");
    await user.click(within(d).getByRole("button", { name: "Delete dashboard" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "CRM overview" })).toBeNull());
    await waitFor(() => expect(api.callsTo("DELETE", "/api/v1/dashboards/d1")).toHaveLength(1));
    expect(screen.getByRole("link", { name: "Pipeline" })).toBeTruthy();
  });

  const REC = { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "x", dashboard: { version: 2, title: "CRM overview", widgets: [] } };

  it("Rename on the card edits the title in place and saves a new version; Escape cancels", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards/d1", { body: REC });
    api.on("PUT", "/api/v1/dashboards/d1", (c) => ({ body: { ...REC, version: 4, dashboard: (c.body as { dashboard: unknown }).dashboard } }));
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const input = (await screen.findByLabelText("Dashboard title")) as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Dashboard title")).toBeNull();
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Actions for CRM overview" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.clear(await screen.findByLabelText("Dashboard title"));
    await user.type(screen.getByLabelText("Dashboard title"), "Sales{Enter}");
    expect(await screen.findByRole("link", { name: "Sales" })).toBeTruthy();
    expect((await api.waitForCalls("PUT", "/api/v1/dashboards/d1", 1))[0]!.body).toMatchObject({ baseVersion: 3, dashboard: { title: "Sales" } });
  });

  it("Duplicate on the card stores a copy on the same source and opens it", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards/d1", { body: REC });
    api.on("POST", "/api/v1/dashboards", { status: 201, body: { ...REC, id: "d9", version: 1, title: "CRM overview (copy)" } });
    api.on("GET", "/api/v1/dashboards/d9", { body: { ...REC, id: "d9", version: 1, title: "CRM overview (copy)" } });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    await user.click(screen.getByRole("menuitem", { name: "Duplicate" }));
    await waitFor(() => expect(window.location.hash).toBe("#/dashboards/d9"));
    expect((await api.waitForCalls("POST", "/api/v1/dashboards", 1))[0]!.body).toEqual({ sourceId: "s1", dashboard: { ...REC.dashboard, title: "CRM overview (copy)" } });
  });

  it("a viewer's card menu has no Rename or Duplicate", async () => {
    const api = setup();
    api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: "viewer", label: "Ada" } } });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Copy link"]);
  });

  it("an editor on a row below edit keeps Duplicate and Copy link but not Rename or Delete", async () => {
    const { user } = renderApp(setup([{ ...DS[0], level: "view" }, { ...DS[1], level: "edit" }]), { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Duplicate", "Copy link"]);
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Actions for Pipeline" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Rename", "Duplicate", "Copy link", "Delete dashboard"]);
  });

  it("a viewer's row with level manage still has no Rename or Delete: the role is the ceiling", async () => {
    const api = setup([{ ...DS[0], level: "manage" }]);
    api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: "viewer", label: "Ada" } } });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Copy link"]);
  });

  it("copies the link of a dashboard and says Copied in the item", async () => {
    let written = "";
    const { user } = renderApp(setup(), { hash: "#/dashboards" });
    // after userEvent.setup(), which installs its own clipboard
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => void (written = t) } });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    await user.click(screen.getByRole("menuitem", { name: "Copy link" }));
    expect(await screen.findByRole("menuitem", { name: "Copied" })).toBeTruthy();
    expect(written).toMatch(/#\/dashboards\/d1$/);
    expect(screen.getByRole("menu")).toBeTruthy();
  });

  it("shows a fixed sentence for 429 and never server text", async () => {
    const api = setup();
    api.on("DELETE", "/api/v1/dashboards/d1", { status: 429, body: { error: "rate_limited", message: "CANARY" } });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete dashboard" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete dashboard" }));
    expect(await screen.findByText("Too many requests. Wait a moment and try again.")).toBeTruthy();
    expect(screen.queryByText(/CANARY/)).toBeNull();
    await waitFor(() => expect(api.callsTo("DELETE", "/api/v1/dashboards/d1")).toHaveLength(1));
  });

  it("empty, with a source: the empty state asks an editor to build the first dashboard, with New dashboard", async () => {
    renderApp(setup([]), { hash: "#/dashboards" });
    expect(await screen.findByRole("heading", { level: 2, name: "Build your first dashboard" })).toBeTruthy();
    expect(screen.getByText("Describe what you want to see. Paneloom picks the widgets and shows the query behind every number.")).toBeTruthy();
    const state = document.querySelector<HTMLElement>(".pl-empty")!;
    expect(state.querySelector(".pl-illustration svg")).toBeTruthy();
    expect(state.querySelector(".pl-empty__tile")).toBeNull();
    const b = within(state).getByRole("link", { name: "New dashboard" });
    expect(b.getAttribute("href")).toBe("#/dashboards/new");
    expect(b.className).toContain("pl-button--primary");
    // the bar's button and the state's: the same button
    expect(screen.getAllByRole("link", { name: "New dashboard" })).toHaveLength(2);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("empty for a viewer: the heading and a line, no button", async () => {
    const api = setup([]);
    api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: "viewer", label: "Ada" } } });
    renderApp(api, { hash: "#/dashboards" });
    expect(await screen.findByRole("heading", { level: 2, name: "No dashboards yet" })).toBeTruthy();
    expect(screen.getByText("Dashboards your team creates will appear here.")).toBeTruthy();
    expect(document.querySelector(".pl-empty__actions")).toBeNull();
    expect(screen.queryByRole("link", { name: "New dashboard" })).toBeNull();
  });

  it("empty with no sources, an editor who is not an admin: No data yet, ask an admin, no button", async () => {
    const api = setup([], []);
    api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: "editor", label: "Ed" } } });
    renderApp(api, { hash: "#/dashboards" });
    expect(await screen.findByRole("heading", { level: 2, name: "No data yet" })).toBeTruthy();
    expect(document.querySelector(".pl-empty > .pl-illustration svg")).not.toBeNull();
    expect(document.querySelector(".pl-empty__tile")).toBeNull();
    expect(screen.getByText("Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here.")).toBeTruthy();
    expect(document.querySelector(".pl-empty__actions")).toBeNull();
    expect(screen.queryByRole("link", { name: "Add your data" })).toBeNull();
  });

  it("empty with no sources: Add your data, a button to Sources, and no card", async () => {
    renderApp(setup([], []), { hash: "#/dashboards" });
    expect(await screen.findByRole("heading", { level: 2, name: "Add your data" })).toBeTruthy();
    expect(screen.getByText("Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.")).toBeTruthy();
    const state = document.querySelector<HTMLElement>(".pl-empty")!;
    const b = within(state).getByRole("link", { name: "Add your data" });
    expect(b.getAttribute("href")).toBe("#/sources");
    expect(b.className).toContain("pl-button--primary");
    expect(document.querySelector(".pl-dcard")).toBeNull();
  });

  it("a dashboard with no widget is the dashed card: the thumbnail says so", async () => {
    renderApp(setup([{ id: "d3", sourceId: "s1", title: "Untitled dashboard", version: 1, updatedAt: "2026-10-03T10:00:00.000Z", widgetCount: 0, layout: [] }]), { hash: "#/dashboards" });
    const link = await screen.findByRole("link", { name: "Untitled dashboard" });
    const card = link.closest(".pl-dcard")!;
    expect(card.querySelector(".pl-thumb--empty")).toBeTruthy();
    expect(card.querySelector(".pl-dcard__source")!.textContent).toBe("CRM");
    expect(card.querySelector(".pl-dcard__count")).toBeNull();
  });

  it("the cards are one list in the page's grid, and the whole card is one link", async () => {
    renderApp(setup(), { hash: "#/dashboards" });
    await screen.findByRole("link", { name: "CRM overview" });
    const list = screen.getByRole("list");
    expect(list.className).toBe("pl-card-grid pl-card-grid--dashboards");
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getAllByRole("link").map((l) => l.textContent)).toEqual(["CRM overview", "Pipeline"]);
    expect(screen.getByRole("main").className).toContain("screen--wide");
  });

  it("load fails", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/dashboards", { status: 500 });
    api.on("GET", "/api/v1/sources", { body: { sources: [] } });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    expect((await screen.findByRole("alert")).textContent).toBe("The dashboards could not be loaded.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(api.callsTo("GET", "/api/v1/dashboards")).toHaveLength(2));
  });
});

describe("the card marker", () => {
  const rows = (b: Record<string, number | undefined>) => DS.map((d) => ({ ...d, ...(b[d.id] !== undefined && { brokenWidgets: b[d.id] }) }));
  it("shows '2 of 2 need editing' and '1 of 2 needs editing' in place of the count, and nothing for 0 or none", async () => {
    renderApp(setup(rows({ d1: 2, d2: 0 })), { hash: "#/dashboards" });
    const card = (await screen.findByRole("link", { name: "CRM overview" })).closest("li")!;
    const line = card.querySelector(".pl-dcard__fix")!;
    expect(line.textContent).toBe("2 of 2 need editing");
    expect(card.querySelector(".pl-dcard__count")).toBeNull();
    expect(line.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("link", { name: "Pipeline" }).closest("li")!.querySelector(".pl-dcard__fix")).toBeNull();
  });

  it("says '1 of 2 needs editing', and a row without brokenWidgets (a viewer) has no line", async () => {
    renderApp(setup(rows({ d1: 1 })), { hash: "#/dashboards" });
    const card = (await screen.findByRole("link", { name: "CRM overview" })).closest("li")!;
    expect(card.querySelector(".pl-dcard__fix")!.textContent).toBe("1 of 2 needs editing");
    expect(screen.getByRole("link", { name: "Pipeline" }).closest("li")!.querySelector(".pl-dcard__fix")).toBeNull();
  });
});
