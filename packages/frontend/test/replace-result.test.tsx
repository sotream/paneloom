import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { answerAll, viewport } from "./canvas-helpers.js";

const S = "/api/v1/sources";
afterEach(() => vi.unstubAllGlobals());
const CSVSRC = { id: "s2", key: "shop", name: "Shop orders", type: "csv", createdAt: "x", dashboardCount: 2, dataset: { table: "shop", rowCount: 10, columns: [{}, {}] } };
const NEW = { ...CSVSRC, dataset: { table: "shop", rowCount: 4112, columns: new Array(15).fill({}) } };
const file = () => new File(["a,b\n1,2\n"], "orders.csv", { type: "text/csv" });
const BROKEN = [
  { id: "d1", title: "Shop sales", widgets: [{ id: "rev", title: "Revenue", type: "KpiCard", columns: [{ name: "x", problem: "missing" }] }, { id: "cat", title: "Revenue by category", type: "BarChart", columns: [{ name: "x", problem: "missing" }] }] },
  { id: "d2", title: "Delivery time", widgets: [{ id: "del", title: "Days", type: "KpiCard", columns: [{ name: "x", problem: "missing" }] }] },
];
const preview = (dashboards: unknown[], affected: number) => ({ rows: 4112, previousRows: 10, columns: { kept: ["a", "b"], retyped: [], added: [], removed: [] }, dashboards, affected });

function setup() {
  const api = fakeApi();
  api.on("GET", S, { body: { sources: [CSVSRC] } });
  api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
  api.on("GET", "/api/v1/session", { body: { actor: { kind: "token", role: "admin", label: "A" } } });
  return api;
}

/** Replaces the file: the preview answers `p`, the PUT answers `put`. */
async function replace(api: ReturnType<typeof fakeApi>, p: unknown, put: unknown) {
  api.on("POST", `${S}/s2/csv/preview`, { body: p });
  api.on("PUT", `${S}/s2/csv`, { body: put });
  const r = renderApp(api, { hash: "#/sources" });
  await r.user.click(await screen.findByRole("button", { name: "Actions for Shop orders" }));
  await r.user.click(screen.getByRole("menuitem", { name: "Replace file" }));
  await screen.findByRole("dialog");
  await r.user.upload(screen.getByLabelText("CSV file", { selector: "input" }), file());
  const alert = await screen.findByRole("alertdialog");
  await r.user.click(within(alert).getByRole("button", { name: /^Replace file/ }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  return r;
}
const goTo = (user: ReturnType<typeof renderApp>["user"], name: string) => user.click(screen.getAllByRole("link", { name })[0]!);
const okPut = { source: NEW, changes: { rows: 4112, previousRows: 10, columnsKept: 15, columnsRetyped: 0, columnsAdded: 0, columnsRemoved: 0, widgetsAffected: 0 }, dashboards: [] };
const brokenPut = { source: NEW, changes: { ...okPut.changes, widgetsAffected: 3 }, dashboards: BROKEN };

describe("the result of a replacement", () => {
  it("nothing broke: a success notice with the counts, no close button, gone after leaving the page", async () => {
    const { user } = await replace(setup(), preview([], 0), okPut);
    const notice = (await screen.findByText("Replaced the file of Shop orders. 4,112 rows, 15 columns.")).closest(".pl-notice")!;
    expect(notice.getAttribute("role")).toBe("status");
    expect(notice.className).toContain("pl-notice--success");
    expect(within(notice as HTMLElement).queryByRole("button")).toBeNull();
    await goTo(user, "Dashboards");
    await screen.findByRole("heading", { name: "Dashboards" });
    await goTo(user, "Sources");
    await screen.findByText("Shop orders");
    expect(screen.queryByText(/^Replaced the file of/)).toBeNull();
  });

  it("widgets broke: a warning with a link per dashboard to its first broken widget, kept after a visit, gone after a reload", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s2", title: "Shop sales", version: 1, updatedAt: "2026-11-16T10:00:00.000Z", dashboard: { version: 2, title: "Shop sales", widgets: [] } } });
    const { user, unmount } = await replace(api, preview(BROKEN, 3), brokenPut);
    const title = await screen.findByText("File replaced. 3 widgets stopped working");
    const notice = title.closest(".pl-notice") as HTMLElement;
    expect(notice.getAttribute("role")).toBe("status");
    expect(notice.className).toContain("pl-notice--warning");
    expect(within(notice).getByText("Open a dashboard to fix them:")).toBeTruthy();
    expect(within(notice).queryByRole("button")).toBeNull();
    const lines = within(notice).getByRole("list", { name: "Dashboards with widgets to fix" });
    expect(within(lines).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Shop sales: Revenue, Revenue by category", "Delivery time: Days"]);
    expect(within(lines).getByRole("link", { name: "Shop sales" }).getAttribute("href")).toBe("#/dashboards/d1?widget=rev");
    expect(within(lines).getByRole("link", { name: "Delivery time" }).getAttribute("href")).toBe("#/dashboards/d2?widget=del");
    // a visit to a dashboard (the Dashboards page) and back: still there
    await goTo(user, "Dashboards");
    await screen.findByRole("heading", { name: "Dashboards" });
    await goTo(user, "Sources");
    expect(await screen.findByText("File replaced. 3 widgets stopped working")).toBeTruthy();
    // a reload is a new app: no notice
    unmount();
    const fresh = setup();
    renderApp(fresh, { hash: "#/sources" });
    await screen.findByText("Shop orders");
    expect(screen.queryByText(/stopped working/)).toBeNull();
  });

  it("signing out clears the warning: the next person on the tab does not see its titles", async () => {
    const api = setup();
    api.on("GET", "/auth/config", { body: { mode: "token" } });
    const { user } = await replace(api, preview(BROKEN, 3), brokenPut);
    expect(await screen.findByText("File replaced. 3 widgets stopped working")).toBeTruthy();
    api.on("POST", "/auth/logout", { status: 302, headers: { location: "/" } });
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    await user.click(document.querySelector<HTMLElement>(".pl-account")!);
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
    expect(screen.queryByText(/stopped working/)).toBeNull();
    expect(screen.queryByText("Shop sales")).toBeNull();
  });

  it("says '1 widget stopped working' for one, and the next result replaces the warning", async () => {
    const one = [{ ...BROKEN[1]! }];
    const api = setup();
    const { user } = await replace(api, preview(one, 1), { ...brokenPut, changes: { ...okPut.changes, widgetsAffected: 1 }, dashboards: one });
    expect(await screen.findByText("File replaced. 1 widget stopped working")).toBeTruthy();
    api.on("POST", `${S}/s2/csv/preview`, { body: preview([], 0) });
    api.on("PUT", `${S}/s2/csv`, { body: okPut });
    await user.click(screen.getByRole("button", { name: "Actions for Shop orders" }));
    await user.click(screen.getByRole("menuitem", { name: "Replace file" }));
    await user.upload(screen.getByLabelText("CSV file", { selector: "input" }), file());
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Replace file" }));
    expect(await screen.findByText("Replaced the file of Shop orders. 4,112 rows, 15 columns.")).toBeTruthy();
    expect(screen.queryByText(/stopped working/)).toBeNull();
  });
});

describe("a link opens a dashboard at a widget", () => {
  const real = window.matchMedia;
  beforeEach(() => viewport(1440));
  const had = HTMLElement.prototype.scrollIntoView;
  afterEach(() => {
    window.matchMedia = real;
    HTMLElement.prototype.scrollIntoView = had;
    vi.restoreAllMocks();
  });
  const open = (hash: string) => {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    api.on("GET", "/api/v1/dashboards/d9", { body: { id: "d9", sourceId: "s1", title: "Overview", version: 3, updatedAt: "2026-11-16T10:00:00.000Z", dashboard: D } });
    api.on("GET", "/api/v1/dashboards/d9/chat", { body: { version: 3, messages: [] } });
    answerAll(api, "d9");
    return renderApp(api, { hash });
  };

  it("scrolls to the widget, holds its peek for about 1 s without selecting it, and cleans the address", async () => {
    const spy = vi.fn();
    HTMLElement.prototype.scrollIntoView = spy;
    open("#/dashboards/d9?widget=leads-by-stage");
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.contexts[0]).toBe(document.querySelector('[data-widget-id="leads-by-stage"]'));
    expect(spy.mock.calls[0]![0]).toMatchObject({ block: "nearest" });
    const shell = () => document.querySelector('[data-widget-id="leads-by-stage"] .pl-shell')!;
    await waitFor(() => expect(shell().classList.contains("pl-shell--peek")).toBe(true));
    expect(shell().classList.contains("pl-shell--selected")).toBe(false);
    await waitFor(() => expect(window.location.hash).toBe("#/dashboards/d9"));
    await waitFor(() => expect(shell().classList.contains("pl-shell--peek")).toBe(false), { timeout: 2500 });
  });

  it("ignores a widget that is not on the dashboard: no scroll, no error, the address cleaned", async () => {
    const spy = vi.fn();
    HTMLElement.prototype.scrollIntoView = spy;
    open("#/dashboards/d9?widget=nope");
    await screen.findByRole("region", { name: "Leads" });
    await waitFor(() => expect(window.location.hash).toBe("#/dashboards/d9"));
    expect(spy).not.toHaveBeenCalled();
    expect(document.querySelector(".pl-shell--peek")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

