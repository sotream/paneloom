import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { byText, dashboardCell, eventLines, kindText, statusView, tookText } from "../src/activity-texts.js";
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
  it("Dashboard and the second line of Event", () => {
    const titles = new Map([["d1", "Shop sales"]]);
    expect(dashboardCell({ dashboardId: "d1" }, titles)).toEqual({ text: "Shop sales" });
    expect(dashboardCell({ dashboardId: "gone" }, titles)).toEqual({ text: "Deleted dashboard", muted: true });
    expect(dashboardCell({ dashboardId: null }, titles)).toEqual({ text: "—" });
    const e = { id: "1", at: "", kind: "run", status: "ok", durationMs: 1, dashboardId: "d1", actor: null };
    expect(eventLines({ ...e, widgetTitle: "Leads" }, titles)).toEqual({ title: "Query", subtitle: "Leads" });
    expect(eventLines(e, titles)).toEqual({ title: "Query", subtitle: "Shop sales" });
    expect(eventLines({ ...e, text: "Replaced the file", widgetTitle: "Leads" }, titles)).toEqual({ title: "Query", subtitle: "Replaced the file" });
    expect(eventLines({ ...e, dashboardId: null }, titles)).toEqual({ title: "Query" });
  });
});

const at = (d: number, h: number, m: number) => new Date(2026, 10, d, h, m).toISOString();
const NOW = () => new Date(2026, 10, 25, 12, 0).getTime();
const SECRET = "tok-activity-secret";
const DASHBOARDS = [{ id: "d1", title: "Shop sales" }, { id: "d2", title: "Leads" }];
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
  api.on("GET", "/api/v1/runs", (c) => ({ body: runs(c.query) }));
  return api;
}

describe("the Activity tab", () => {
  it("lists the entries by day with the cells of the spec, and the tab is last", async () => {
    const api = setup();
    renderApp(api, { hash: "#/settings/activity", now: NOW });
    const table = await screen.findByRole("table", { name: "Activity" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Time", "Event", "By", "Dashboard", "Status", "Took"]);
    expect(within(table).getAllByRole("rowheader").map((h) => h.textContent)).toEqual(["Today", "Yesterday", "20 Nov"]);
    const rows = within(table).getAllByRole("row").filter((r) => r.classList.contains("pl-activity__row"));
    const cells = (r: HTMLElement) => within(r).getAllByRole("cell").map((c) => c.textContent);
    expect(cells(rows[0]!)).toEqual(["09:12", "QueryLeads this month", 'Token "Grafana sync"', "Shop sales", "OK", "340 ms", ""]);
    expect(cells(rows[1]!)).toEqual(["09:03", "GeneratedShow leads", "Ariel", "—", "OK", "6.2 s", ""]);
    expect(cells(rows[2]!)).toEqual(["08:45", "Alert check", "scheduler", "Deleted dashboard", "Timeout", "—", ""]);
    expect(cells(rows[3]!)).toEqual(["07:00", "QueryLeads", "—", "Leads", "Rejected: source budget used up", "—", ""]);
    expect(screen.getByText("Timeout").getAttribute("data-error")).toBe("true");
    expect(screen.getByText("Rejected: source budget used up").getAttribute("data-error")).toBeNull();
    expect(screen.getByText("Deleted dashboard").getAttribute("data-muted")).toBe("true");
    expect(api.callsTo("GET", "/api/v1/runs")[0]!.query.get("limit")).toBe("50");
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs[tabs.length - 1]).toBe("Activity");
  });

  it("shows the details of a row, copies displaySql, and never the actor id", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/settings/activity", now: NOW });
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
    const { user } = renderApp(api, { hash: "#/settings/activity", now: NOW });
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
    const { user } = renderApp(api, { hash: "#/settings/activity", now: NOW });
    await screen.findByRole("table", { name: "Activity" });
    const dash = () => screen.getByRole("button", { name: /^Dashboard/ });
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
    const { user } = renderApp(api, { hash: "#/settings/activity", now: NOW });
    await screen.findByRole("table", { name: "Activity" });
    await user.click(screen.getByRole("button", { name: /^Dashboard/ }));
    const menu = within(screen.getByRole("listbox", { name: "Dashboard" }));
    const text = (name: RegExp) => menu.getByRole("option", { name }).textContent?.replace(/\s+/g, " ").trim();
    expect(menu.getAllByRole("option").map((o) => o.textContent?.replace(/\s+/g, " ").trim())).toEqual(["All dashboards", "Sales overview4 Mar 2026", "Sales overview9 Apr 2026", "Shop sales"]);
    expect(text(/Shop sales/)).toBe("Shop sales");
  });

  it("pages with before, keeps the filters, and drops the button on the last page", async () => {
    const page = (n: number, next: string | null) => ({ runs: [{ id: `p${n}`, at: at(25, 10, n), kind: "chat", status: "ok", durationMs: 5, dashboardId: null, actor: null }], next });
    const api = setup("admin", (q) => (q.get("before") === "p1" ? page(2, "p2") : q.get("before") === "p2" ? page(3, null) : page(1, "p1")));
    const { user } = renderApp(api, { hash: "#/settings/activity", now: NOW });
    await user.click(await screen.findByRole("button", { name: "Load older events" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^Details of/ })).toHaveLength(2));
    await user.click(screen.getByRole("button", { name: "Load older events" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^Details of/ })).toHaveLength(3));
    expect(screen.queryByRole("button", { name: "Load older events" })).toBeNull();
    expect(api.callsTo("GET", "/api/v1/runs").map((c) => [c.query.get("limit"), c.query.get("before")])).toEqual([["50", null], ["50", "p1"], ["50", "p2"]]);
  });

  it("says so when there is no entry, and when the read fails", async () => {
    const empty = setup("admin", () => ({ runs: [], next: null }));
    renderApp(empty, { hash: "#/settings/activity", now: NOW });
    expect(await screen.findByText("No events yet.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });

  it("a failed read is a Notice with Try again", async () => {
    const api = setup();
    let fail = true;
    api.on("GET", "/api/v1/runs", () => (fail ? { status: 500, body: {} } : { body: { runs: ENTRIES, next: null } }));
    const { user } = renderApp(api, { hash: "#/settings/activity", now: NOW });
    expect((await screen.findByRole("alert")).textContent).toBe("The activity could not be loaded.");
    fail = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table", { name: "Activity" })).toBeTruthy();
  });

  for (const role of ["editor", "viewer"])
    it(`a ${role} has no Activity tab and #/settings/activity is not found, with no /runs request`, async () => {
      const api = setup(role);
      api.on("GET", "/api/v1/settings", { body: { includeSamples: false, redactColumns: [], categoryValues: true, qualitySignals: true } });
      renderApp(api, { hash: "#/settings/general", now: NOW });
      await screen.findAllByRole("tab");
      expect(screen.queryByRole("tab", { name: "Activity" })).toBeNull();
      window.location.hash = "#/settings/activity";
      await waitFor(() => expect(screen.queryByRole("table", { name: "Activity" })).toBeNull());
      expect(api.callsTo("GET", "/api/v1/runs")).toHaveLength(0);
    });
});
