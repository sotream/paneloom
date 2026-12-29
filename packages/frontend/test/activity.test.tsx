import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { byText, eventLines, eventTitle, kindText, statusView, tookText, whereCell } from "../src/activity-texts.js";
import { fakeApi, renderApp } from "./helpers.js";
import { optionTexts, pick } from "./plain-select.js";

describe("activity texts", () => {
  it("the kinds in words, an unknown kind as it is", () => {
    expect(["generate", "edit", "run", "delete", "chat", "replace", "export", "alert", "report", "notify", "job", "access", "settings", "other"].map(kindText)).toEqual([
      "Generated", "Edited", "Query", "Deleted", "Chat", "File replaced", "Exported", "Alert check", "Report", "Notification", "Alert or report changed", "Access", "Settings changed", "other",
    ]);
  });
  it("By", () => {
    expect(byText({ kind: "token", label: "Grafana sync" })).toBe('Token "Grafana sync"');
    expect(byText({ kind: "job", label: "x" })).toBe("scheduler");
    expect(byText({ kind: "user", label: "Ariel" })).toBe("Ariel");
    expect(byText({ kind: "static", label: "Static token" })).toBe("Server token");
    expect(byText(null)).toBe("—");
  });
  it("Status: which are red", () => {
    const s = (status: string, reason?: string) => statusView({ status, ...(reason && { reason }) });
    for (const [st, text] of [["error", "Error"], ["failed", "Failed"], ["timeout", "Timeout"], ["unreachable", "Unreachable"], ["refused", "Refused"]] as const) expect(s(st)).toEqual({ text, error: true });
    expect(s("ok")).toEqual({ text: "OK", error: false });
    expect(s("partial")).toEqual({ text: "Partial", error: false });
    expect(s("clarification")).toEqual({ text: "Clarification", error: false });
    expect(s("rejected")).toEqual({ text: "Rejected", error: false });
    expect(s("rejected", "budget_exceeded")).toEqual({ text: "Rejected: source budget used up", error: false });
    expect(s("rejected", "query_rejected")).toEqual({ text: "Rejected: query refused", error: false });
    expect(s("some_new_status").text).toBe("Some new status");
  });
  it("Took", () => {
    expect([340, 6200, 999, 1000, 0, undefined].map(tookText)).toEqual(["340 ms", "6.2 s", "999 ms", "1.0 s", "—", "—"]);
  });
  it("line 1 says what happened to what", () => {
    expect(eventTitle({ kind: "delete", dashboardId: "d1", sourceId: "s1" })).toBe("Dashboard deleted");
    expect(eventTitle({ kind: "delete", dashboardId: null, sourceId: "s1" })).toBe("Source deleted");
    expect(eventTitle({ kind: "settings", dashboardId: "d1", sourceId: "s1" })).toBe("Source changed");
    expect(eventTitle({ kind: "settings", dashboardId: null, sourceId: "s1", text: "Added source Shop (CSV)" })).toBe("Source added");
    expect(eventTitle({ kind: "settings", dashboardId: null, sourceId: null })).toBe("Settings changed");
    expect(eventTitle({ kind: "run", dashboardId: "d1", sourceId: "s1" })).toBe("Query");
  });
  it("line 2 drops what line 1 and Where say", () => {
    const line2 = (kind: string, text: string) => eventLines({ id: "1", at: "", kind, status: "ok", durationMs: 1, dashboardId: null, actor: null, text }).subtitle;
    for (const [kind, text, out] of [
      ["delete", "Deleted dashboard Sales", undefined],
      ["delete", "Deleted dashboard Sales, and 2 alerts and reports", "With 2 alerts and reports"],
      ["delete", "Deleted source Shop with 0 dashboards", undefined],
      ["delete", "Deleted source Shop with 1 dashboard", "With 1 dashboard"],
      ["delete", "Deleting source Shop failed", "Deleting source Shop failed"],
      ["settings", "Added source Shop (PostgreSQL)", "PostgreSQL"],
      ["settings", "Value rule removed (3 spellings) in “channel” (Shop orders)", "Value rule removed (3 spellings) in “channel”"],
      ["settings", "Renamed source Shop to Store", "Renamed Shop to Store"],
      ["settings", "Value rule removed in “channel” (Shop orders)", "Value rule removed in “channel”"],
      ["settings", "Value rules added: 2 groups, 5 spellings in “city” (Shop (old)) (suggested by AI)", "Value rules added: 2 groups, 5 spellings in “city” (suggested by AI)"],
      ["settings", "Kept separate: 2 groups in “city” (Shop)", "Kept separate: 2 groups in “city”"],
      ["settings", "Sample values: on", "Sample values: on"],
      ["replace", "Replaced the file of Shop (2025) (3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets)", "3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets"],
      ["generate", "Deleted dashboard names, please", "Deleted dashboard names, please"],
    ] as const)
      expect(line2(kind, text)).toBe(out);
    const e = { id: "1", at: "", kind: "run", status: "ok", durationMs: 1, dashboardId: "d1", actor: null };
    expect(eventLines({ ...e, widgetTitle: "Leads" })).toEqual({ title: "Query", subtitle: "Leads" });
    expect(eventLines(e)).toEqual({ title: "Query" });
  });
  it("the Where cell", () => {
    const titles = new Map([["d1", "Shop sales"]]);
    const sources = new Map([["s1", "Shop orders"]]);
    const cell = (kind: string, dashboardId: string | null, sourceId: string | null, text?: string) => whereCell({ kind, dashboardId, sourceId, ...(text && { text }) }, titles, sources);
    expect(cell("run", "d1", "s1")).toEqual({ text: "Shop sales" });
    expect(cell("settings", "d1", "s1")).toEqual({ text: "Shop orders" });
    expect(cell("replace", null, "s1")).toEqual({ text: "Shop orders" });
    expect(cell("chat", null, "s1")).toEqual({ text: "Shop orders" });
    expect(cell("settings", null, null)).toEqual({ text: "—" });
    expect(cell("run", "gone", "s1")).toEqual({ text: "Deleted dashboard", muted: true });
    expect(cell("settings", null, "gone")).toEqual({ text: "Deleted source", muted: true });
    expect(cell("delete", "gone", "s1", "Deleted dashboard Sales, and 2 alerts and reports")).toEqual({ text: "Sales" });
    expect(cell("delete", null, "gone", "Deleted source Old with 1 dashboard")).toEqual({ text: "Old" });
  });
});

const at = (d: number, h: number, m: number) => new Date(2026, 10, d, h, m).toISOString();
const NOW = () => new Date(2026, 10, 25, 12, 0).getTime();
const SECRET = "tok-activity-secret";
const DASHBOARDS = [{ id: "d1", title: "Shop sales" }, { id: "d2", title: "Leads" }];
const SOURCES = [{ id: "s1", name: "Shop orders", key: "shop", type: "postgres", createdAt: at(1, 0, 0) }, { id: "s2", name: "Leads", key: "leads", type: "csv", createdAt: at(1, 0, 0) }];
const ENTRIES = [
  { id: "e1", at: at(25, 9, 12), kind: "run", status: "ok", durationMs: 340, dashboardId: "d1", widgetId: "w1", widgetTitle: "Leads this month", displaySql: "SELECT 1\nFROM t", copySql: "SELECT 1 FROM t WHERE a = 'a'", params: ["a", 2], traceId: "trace-1", actor: { id: SECRET, kind: "token", label: "Grafana sync" } },
  { id: "e2", at: at(25, 9, 3), kind: "generate", status: "ok", durationMs: 6200, dashboardId: null, text: "Show leads", model: "m1", promptIds: ["p1", "p2"], actor: { id: "u1", kind: "user", label: "Ariel" } },
  { id: "e3", at: at(24, 8, 45), kind: "alert", status: "timeout", durationMs: 0, dashboardId: "gone", actor: { id: "job", kind: "job", label: "scheduler" } },
  { id: "e4", at: at(20, 7, 0), kind: "run", status: "rejected", reason: "budget_exceeded", durationMs: 0, dashboardId: "d2", actor: null },
];

function setup(role = "admin", runs: (q: URLSearchParams) => unknown = () => ({ runs: ENTRIES, next: null })) {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role, label: "Ada" } } });
  api.on("GET", "/api/v1/dashboards", { body: { dashboards: DASHBOARDS, next: null } });
  api.on("GET", "/api/v1/sources", { body: { sources: SOURCES } });
  api.on("GET", "/api/v1/runs", (c) => ({ body: runs(c.query) }));
  return api;
}

describe("the Activity tab", () => {
  it("lists the entries by day with the cells of the spec, and the tab is last", async () => {
    const api = setup();
    renderApp(api, { hash: "#/alerts/activity", now: NOW });
    const table = await screen.findByRole("table", { name: "Activity" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Time", "Event", "By", "Where", "Status", "Took"]);
    expect(within(table).getAllByRole("rowheader").map((h) => h.textContent)).toEqual(["Today", "Yesterday", "20 Nov"]);
    const rows = within(table).getAllByRole("row").filter((r) => r.classList.contains("pl-activity__row"));
    const cells = (r: HTMLElement) => within(r).getAllByRole("cell").map((c) => c.textContent);
    expect(cells(rows[0]!)).toEqual(["09:12", "QueryLeads this month", 'Token "Grafana sync"', "Shop sales", "OK", "340 ms", ""]);
    expect(cells(rows[1]!)).toEqual(["09:03", "GeneratedShow leads", "Ariel", "—", "OK", "6.2 s", ""]);
    expect(cells(rows[2]!)).toEqual(["08:45", "Alert check", "scheduler", "Deleted dashboard", "Timeout", "—", ""]);
    expect(cells(rows[3]!)).toEqual(["07:00", "Query", "—", "Leads", "Rejected: source budget used up", "—", ""]);
    expect(screen.getByText("Timeout").getAttribute("data-error")).toBe("true");
    expect(screen.getByText("Rejected: source budget used up").getAttribute("data-error")).toBeNull();
    expect(screen.getByText("Deleted dashboard").getAttribute("data-muted")).toBe("true");
    expect(api.callsTo("GET", "/api/v1/runs")[0]!.query.get("limit")).toBe("50");
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs[tabs.length - 1]).toBe("Activity");
  });

  it("shows the details of a row, copies displaySql, and never the actor id", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/alerts/activity", now: NOW });
    await user.click(await screen.findByRole("button", { name: "Details of the 09:12 Query" }));
    const table = screen.getByRole("table", { name: "Activity" });
    for (const t of ["Parameters", "Widget", "Trace id"]) expect(within(table).getByText(t)).toBeTruthy();
    expect(within(table).queryByText("SQL")).toBeNull();
    expect(within(table).getByText("$1 = a")).toBeTruthy();
    expect(within(table).getByText("$2 = 2")).toBeTruthy();
    expect(within(table).getByText("trace-1")).toBeTruthy();
    expect(within(table).getAllByText("Leads this month").length).toBeGreaterThanOrEqual(1);
    await user.click(screen.getByRole("button", { name: "Copy SQL" }));
    await waitFor(async () => expect(await navigator.clipboard.readText()).toBe("SELECT 1 FROM t WHERE a = 'a'"));
    await user.click(screen.getByRole("button", { name: "Details of the 09:03 Generated" }));
    expect(within(table).getByText("Model")).toBeTruthy();
    expect(within(table).getByText("p1, p2")).toBeTruthy();
    expect(document.body.textContent).toContain("Grafana sync");
    expect(document.body.textContent).not.toContain(SECRET);
  });

  it("a click anywhere on the row toggles it, the chevron once", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/alerts/activity", now: NOW });
    const chevron = await screen.findByRole("button", { name: "Details of the 09:12 Query" });
    expect(chevron.getAttribute("aria-expanded")).toBe("false");
    await user.click(screen.getByText("09:12"));
    expect(chevron.getAttribute("aria-expanded")).toBe("true");
    await user.click(screen.getByText("340 ms"));
    expect(chevron.getAttribute("aria-expanded")).toBe("false");
    await user.click(chevron);
    expect(chevron.getAttribute("aria-expanded")).toBe("true");
    chevron.focus();
    await user.keyboard("{Enter}");
    expect(chevron.getAttribute("aria-expanded")).toBe("false");
  });

  it("a static token is Server token, old label included", () => {
    expect(byText({ kind: "static", label: "static token" })).toBe("Server token");
    expect(byText({ kind: "static", label: "Ops" })).toBe("Server token");
    expect(byText({ kind: "user", label: "Ariel" })).toBe("Ariel");
  });

  it("filters send kind and dashboardId and start again from the first page; Clear filters resets", async () => {
    const api = setup("admin", (q) => (q.get("kind") === "export" ? { runs: [], next: null } : { runs: ENTRIES, next: null }));
    const { user } = renderApp(api, { hash: "#/alerts/activity", now: NOW });
    await screen.findByRole("table", { name: "Activity" });
    const dash = () => screen.getByRole("button", { name: /^Where/ });
    await pick(user, screen.getByRole("button", { name: /^Event/ }), "Exported");
    expect(await screen.findByText("No events match these filters")).toBeTruthy();
    expect(api.callsTo("GET", "/api/v1/runs").at(-1)!.query.get("kind")).toBe("export");
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await screen.findByRole("table", { name: "Activity" });
    expect(screen.getByRole("button", { name: /^Event/ }).textContent).toBe("All events");
    await pick(user, screen.getByRole("button", { name: /^Event/ }), "Alert check");
    await user.click(dash());
    await user.click(screen.getByRole("option", { name: /Shop sales/ }));
    await waitFor(() => {
      const q = api.callsTo("GET", "/api/v1/runs").at(-1)!.query;
      expect([q.get("kind"), q.get("dashboardId"), q.get("limit"), q.get("before")]).toEqual(["alert", "d1", "50", null]);
    });
    expect(await optionTexts(user, screen.getByRole("button", { name: /^Event/ }))).toEqual([
      "All events", "Generated", "Edited", "Query", "Deleted", "Chat", "File replaced", "Exported", "Alert check", "Report", "Notification", "Alert or report changed", "Access", "Settings changed",
    ]);
  });

  it("duplicate dashboard titles show their creation date as secondary text; a unique title shows none", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards", {
      body: { dashboards: [{ id: "a", title: "Sales overview", createdAt: "2026-03-04T10:00:00.000Z" }, { id: "b", title: "Sales overview", createdAt: "2026-04-09T10:00:00.000Z" }, { id: "c", title: "Shop sales", createdAt: "2026-05-01T10:00:00.000Z" }], next: null },
    });
    const { user } = renderApp(api, { hash: "#/alerts/activity", now: NOW });
    await screen.findByRole("table", { name: "Activity" });
    await user.click(screen.getByRole("button", { name: /^Where/ }));
    const menu = within(screen.getByRole("listbox", { name: "Where" }));
    const text = (name: RegExp) => menu.getByRole("option", { name }).textContent?.replace(/\s+/g, " ").trim();
    expect(menu.getAllByRole("option").map((o) => o.textContent?.replace(/\s+/g, " ").trim())).toEqual(["Everywhere", "Sales overview4 Mar 2026", "Sales overview9 Apr 2026", "Shop sales", "Leads", "Shop orders"]);
    expect(text(/Shop sales/)).toBe("Shop sales");
  });

  it("pages with before, keeps the filters, and drops the button on the last page", async () => {
    const page = (n: number, next: string | null) => ({ runs: [{ id: `p${n}`, at: at(25, 10, n), kind: "chat", status: "ok", durationMs: 5, dashboardId: null, actor: null }], next });
    const api = setup("admin", (q) => (q.get("before") === "p1" ? page(2, "p2") : q.get("before") === "p2" ? page(3, null) : page(1, "p1")));
    const { user } = renderApp(api, { hash: "#/alerts/activity", now: NOW });
    await user.click(await screen.findByRole("button", { name: "Load older events" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^Details of/ })).toHaveLength(2));
    await user.click(screen.getByRole("button", { name: "Load older events" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^Details of/ })).toHaveLength(3));
    expect(screen.queryByRole("button", { name: "Load older events" })).toBeNull();
    expect(api.callsTo("GET", "/api/v1/runs").map((c) => [c.query.get("limit"), c.query.get("before")])).toEqual([["50", null], ["50", "p1"], ["50", "p2"]]);
  });

  it("says so when there is no entry, and when the read fails", async () => {
    const empty = setup("admin", () => ({ runs: [], next: null }));
    renderApp(empty, { hash: "#/alerts/activity", now: NOW });
    expect(await screen.findByText("No events yet.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });

  it("a failed read is a Notice with Try again", async () => {
    const api = setup();
    let fail = true;
    api.on("GET", "/api/v1/runs", () => (fail ? { status: 500, body: {} } : { body: { runs: ENTRIES, next: null } }));
    const { user } = renderApp(api, { hash: "#/alerts/activity", now: NOW });
    expect((await screen.findByRole("alert")).textContent).toBe("The activity could not be loaded.");
    fail = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table", { name: "Activity" })).toBeTruthy();
  });

  it("?source= sets Where once, sends sourceId without dashboardId, and leaves the address", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/alerts/activity?source=s1", now: NOW });
    await screen.findByRole("table", { name: "Activity" });
    await waitFor(() => expect(window.location.hash).toBe("#/alerts/activity"));
    expect(screen.getByRole("button", { name: /^Where/ }).textContent).toBe("Shop orders");
    for (const c of api.callsTo("GET", "/api/v1/runs")) expect([c.query.get("sourceId"), c.query.get("dashboardId")]).toEqual(["s1", null]);
    await user.click(screen.getByRole("button", { name: /^Where/ }));
    const menu = within(screen.getByRole("listbox", { name: "Where" }));
    // a source named like a dashboard says what it is
    expect(menu.getAllByRole("option").map((o) => o.textContent)).toEqual(["Everywhere", "Leads", "Shop sales", "LeadsSource", "Shop orders"]);
    expect(menu.getAllByRole("group").map((g) => g.firstElementChild?.textContent)).toEqual(["Dashboards", "Sources"]);
  });

  it("with no dashboard the only group is Sources", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [], next: null } });
    const { user } = renderApp(api, { hash: "#/alerts/activity", now: NOW });
    await screen.findByRole("table", { name: "Activity" });
    await user.click(screen.getByRole("button", { name: /^Where/ }));
    expect(within(screen.getByRole("listbox", { name: "Where" })).getAllByRole("group").map((g) => g.firstElementChild?.textContent)).toEqual(["Sources"]);
  });

  it("is the last Monitoring tab, reads no alerts, and #/settings/activity redirects to it", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/settings/activity", now: NOW });
    await screen.findByRole("table", { name: "Activity" });
    expect(window.location.hash).toBe("#/alerts/activity");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Alerts", "Reports", "Activity"]);
    expect(api.callsTo("GET", "/api/v1/webhooks")).toHaveLength(0);
    await user.click(screen.getByRole("tab", { name: "Alerts" }));
    await waitFor(() => expect(window.location.hash).toBe("#/alerts"));
  });

  for (const role of ["editor", "viewer"])
    it(`a ${role} gets the not-found screen at #/alerts/activity, with no /runs request`, async () => {
      const api = setup(role);
      renderApp(api, { hash: "#/alerts/activity", now: NOW });
      expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeTruthy();
      expect(screen.queryByRole("tab", { name: "Activity" })).toBeNull();
      expect(document.querySelector(".topbar [aria-current='page']")).toBeNull();
      expect(api.callsTo("GET", "/api/v1/runs")).toHaveLength(0);
    });
});
