import { act, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { RUN, viewport } from "./canvas-helpers.js";

/*
 * Black-box tests of nav-count-badge (app-navigation "The Alerts item and tabs count what needs attention"), written by the tester from the specs only.
 * The fake API filters like the real one (`enabled`, `state`, `limit`), so a request without the filters would count wrong.
 */
const REC = {
  id: "d1",
  sourceId: "s1",
  title: "CRM overview",
  version: 3,
  updatedAt: "2026-10-01T10:00:00.000Z",
  dashboard: D,
};
const JOBS = {
  email: { available: true, allowedDomains: [] },
  webhooks: { available: true, allowedHosts: [] },
  minPeriodMinutes: 5,
};
const alert = (o: Record<string, unknown> = {}) => ({
  id: "a1",
  name: "Leads low",
  enabled: true,
  disabledReason: null,
  dashboardId: "d1",
  widgetId: "leads-total",
  condition: { operator: "lt", threshold: 100 },
  schedule: { everyMinutes: 15 },
  forChecks: 1,
  cooldownMinutes: 60,
  renotifyMinutes: 0,
  onNoData: "error",
  recipients: ["ops@example.test"],
  webhookIds: [],
  state: "ok",
  stateSince: "2026-11-19T08:00:00.000Z",
  lastCheckedAt: "2026-11-19T08:00:00.000Z",
  lastValue: 30,
  lastErrorClass: null,
  nextRunAt: null,
  createdAt: "",
  updatedAt: "",
  warnings: [],
  failedChecks: 0,
  dashboardTitle: "CRM overview",
  widget: {
    title: "Leads",
    component: "KpiCard",
    display: { format: "number", decimals: null, unit: null, currency: null },
  },
  ...o,
});
const report = (o: Record<string, unknown> = {}) => ({
  id: "r1",
  name: "Weekly",
  enabled: true,
  disabledReason: null,
  dashboardId: "d1",
  widgetIds: null,
  schedule: { frequency: "daily", time: "08:00" },
  timezone: "UTC",
  recipients: ["a@x.test"],
  webhookIds: [],
  state: "ok",
  stateSince: "",
  lastErrorClass: null,
  nextRunAt: null,
  warnings: [],
  ...o,
});
type Rec = Record<string, unknown>;
const many = (n: number, make: (o: Rec) => Rec, o: Rec) =>
  Array.from({ length: n }, (_, i) => make({ id: `${o["state"]}-${i}`, name: `J${i}`, ...o }));

function setup(o: { role?: string; alerts?: Rec[]; reports?: Rec[] } = {}) {
  const st = { alerts: o.alerts ?? [], reports: o.reports ?? [], fail: false };
  const api = fakeApi();
  const list = (key: "alerts" | "reports") => (c: { query: URLSearchParams }) => {
    if (st.fail && c.query.has("state")) return { status: 500, body: { error: "internal" } };
    const limit = Number(c.query.get("limit") ?? 50);
    const items = st[key]
      .filter(
        (j) =>
          (!c.query.has("enabled") || String(j["enabled"]) === c.query.get("enabled")) &&
          (!c.query.has("state") || j["state"] === c.query.get("state")),
      )
      .slice(0, limit);
    return { body: { [key]: items, next: null } };
  };
  api.on("GET", "/api/v1/session", {
    body: { version: "1", actor: { kind: "user", role: o.role ?? "editor", label: "Ada" } },
  });
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/dashboards", {
    body: { dashboards: [{ ...REC, level: "edit", layout: [], widgetCount: 4 }] },
  });
  api.on("GET", "/api/v1/dashboards/d1", { body: REC });
  api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 3, messages: [] } });
  for (const id of Object.keys(RUN))
    api.on("POST", `/api/v1/dashboards/d1/widgets/${id}/run`, { body: RUN[id] });
  api.on("GET", "/api/v1/alerts", list("alerts"));
  api.on("GET", "/api/v1/reports", list("reports"));
  api.on("GET", "/api/v1/webhooks", { body: { webhooks: [] } });
  api.on("GET", "/api/v1/settings", {
    body: {
      includeSamples: false,
      redactColumns: [],
      categoryValues: false,
      model: {
        provider: "ollama",
        location: "local",
        target: "x",
        categories: {},
        allowRemote: false,
        model: "m",
      },
      jobs: JOBS,
    },
  });
  /** The count reads: GET /alerts or /reports with a `state` filter. */
  const reads = () =>
    api.calls.filter(
      (c) =>
        c.method === "GET" &&
        (c.path === "/api/v1/alerts" || c.path === "/api/v1/reports") &&
        c.query.has("state"),
    );
  return { api, st, reads };
}

const nav = () => within(screen.getByRole("navigation", { name: "Main" }));
const badge = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent === text);
// the app reads GET /session before it shows the nav, so wait for the nav too
const link = async (name: string | RegExp) =>
  within(await screen.findByRole("navigation", { name: "Main" })).findByRole("link", { name });

beforeEach(() => viewport(1440));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

function visibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  Object.defineProperty(document, "hidden", { value: state === "hidden", configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}
afterEach(() => {
  Reflect.deleteProperty(document, "visibilityState");
  Reflect.deleteProperty(document, "hidden");
});
const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

const MIX = () => ({
  alerts: [
    ...many(2, alert, { state: "triggered" }),
    alert({ id: "e1", state: "error" }),
    alert({ id: "p1", state: "triggered", enabled: false, disabledReason: "manual" }),
    alert({ id: "p2", state: "error", enabled: false, disabledReason: "manual" }),
    alert({ id: "ok1", state: "ok" }),
  ],
  reports: [
    report({ id: "re1", state: "error" }),
    report({ id: "re2", state: "ok" }),
    report({ id: "re3", state: "error", enabled: false, disabledReason: "manual" }),
  ],
});

describe("the Alerts item and tabs count what needs attention", () => {
  it("2 triggered + 1 error + a paused triggered + 1 error report: the item shows 4 ('Monitoring, 4 need attention'), the tabs 3 and 1", async () => {
    const { api, reads } = setup(MIX());
    renderApp(api, { hash: "#/dashboards/d1" });
    const a = await link("Monitoring, 4 need attention");
    expect(a.textContent).toContain("Monitoring");
    expect(badge(a as HTMLElement, "4")).toBeTruthy();
    // three requests with the list filters
    const q = reads()
      .map(
        (c) =>
          `${c.path}?${[...c.query.entries()]
            .sort()
            .map(([k, v]) => `${k}=${v}`)
            .join("&")}`,
      )
      .sort();
    expect(q).toEqual([
      "/api/v1/alerts?enabled=true&limit=100&state=error",
      "/api/v1/alerts?enabled=true&limit=100&state=triggered",
      "/api/v1/reports?enabled=true&limit=100&state=error",
    ]);
    window.location.hash = "#/alerts";
    expect(await screen.findByRole("tab", { name: "Alerts, 3 need attention" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Reports, 1 needs attention" })).toBeTruthy();
    expect(badge(screen.getByRole("tablist"), "3")).toBeTruthy();
    expect(badge(screen.getByRole("tablist"), "1")).toBeTruthy();
  });

  it("the badge is not in the accessibility tree: the digit is only inside aria-hidden", async () => {
    const { api } = setup(MIX());
    renderApp(api, { hash: "#/dashboards/d1" });
    const a = await link("Monitoring, 4 need attention");
    expect(badge(a as HTMLElement, "4")!.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("exactly one: 'Monitoring, 1 needs attention'; a lone report error counts for the item and the Reports tab only", async () => {
    const { api } = setup({ reports: [report({ state: "error" })] });
    renderApp(api, { hash: "#/alerts" });
    expect(await link("Monitoring, 1 needs attention")).toBeTruthy();
    expect(await screen.findByRole("tab", { name: "Reports, 1 needs attention" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Alerts" })).toBeTruthy();
  });

  it("a paused triggered alert is not counted: no badge", async () => {
    const { api, reads } = setup({
      alerts: [alert({ state: "triggered", enabled: false, disabledReason: "manual" })],
    });
    renderApp(api, { hash: "#/dashboards/d1" });
    await link("Monitoring");
    await vi.waitFor(() => expect(reads().length).toBeGreaterThanOrEqual(3));
    expect(screen.queryByRole("link", { name: /need/ })).toBeNull();
    expect(nav().getByRole("link", { name: "Monitoring" }).textContent).toBe("Monitoring");
  });

  it("all OK (ok, paused, a partial or skipped report): no badge on the item or on either tab", async () => {
    const { api, reads } = setup({
      alerts: [alert(), alert({ id: "p", enabled: false, state: "error" })],
      reports: [
        report(),
        report({ id: "r2", state: "partial" }),
        report({ id: "r3", state: "skipped" }),
      ],
    });
    renderApp(api, { hash: "#/alerts" });
    await screen.findByRole("tab", { name: "Alerts" });
    await vi.waitFor(() => expect(reads().length).toBeGreaterThanOrEqual(3));
    expect(nav().getByRole("link", { name: "Monitoring" }).textContent).toBe("Monitoring");
    expect(screen.getByRole("tab", { name: "Reports" }).textContent).toBe("Reports");
    expect(screen.getByRole("tab", { name: "Alerts" }).textContent).toBe("Alerts");
  });

  it("99 shows 99 and 100 shows 99+ (one page of 100 is enough)", async () => {
    const a = setup({ alerts: many(99, alert, { state: "triggered" }) });
    const v = renderApp(a.api, { hash: "#/dashboards/d1" });
    const l99 = await link("Monitoring, 99 need attention");
    expect(badge(l99 as HTMLElement, "99")).toBeTruthy();
    v.unmount();
    const b = setup({ alerts: many(100, alert, { state: "triggered" }) });
    renderApp(b.api, { hash: "#/dashboards/d1" });
    const l100 = await link(/^Monitoring, \d+ need attention$/);
    expect(badge(l100 as HTMLElement, "99+")).toBeTruthy();
    expect(badge(l100 as HTMLElement, "100")).toBeFalsy();
  });

  it("a viewer: no Monitoring item and no request for the counts", async () => {
    const { api } = setup({ role: "viewer", ...MIX() });
    renderApp(api, { hash: "#/dashboards/d1" });
    await within(await screen.findByRole("region", { name: "Leads" })).findByText("30");
    expect(nav().queryByRole("link", { name: /Monitoring/ })).toBeNull();
    expect(api.calls.filter((c) => /\/(alerts|reports)/.test(c.path))).toEqual([]);
  });

  it("the narrow menu: the Monitoring item carries the count too", async () => {
    viewport(600);
    const { api } = setup(MIX());
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    // nav-count-badge-narrow: with attention the Menu button is named "Menu, <countLabel>"
    await user.click(await screen.findByRole("button", { name: "Menu, 4 need attention" }));
    expect(await screen.findByRole("link", { name: "Monitoring, 4 need attention" })).toBeTruthy();
  });
});

describe("the counts refresh", () => {
  it("visible 60 s: read again at the minute (not before); hidden 5 min: nothing; visible again: read at once", async () => {
    vi.useFakeTimers();
    const { api, st, reads } = setup({});
    renderApp(api, { hash: "#/dashboards/d1" });
    await tick(1000);
    const n0 = reads().length;
    expect(n0).toBe(3);
    st.alerts = [alert({ state: "triggered" })];
    await tick(57_000); // 58 s since the open
    expect(reads().length).toBe(n0);
    await tick(3000); // past 60 s
    expect(reads().length).toBe(n0 + 3);
    expect(screen.getByRole("link", { name: "Monitoring, 1 needs attention" })).toBeTruthy();
    visibility("hidden");
    const n1 = reads().length;
    await tick(5 * 60_000);
    expect(reads().length).toBe(n1);
    st.alerts = [alert({ state: "triggered" }), alert({ id: "b", state: "error" })];
    visibility("visible");
    await tick(1000);
    expect(reads().length).toBeGreaterThanOrEqual(n1 + 3);
    expect(screen.getByRole("link", { name: "Monitoring, 2 need attention" })).toBeTruthy();
  });

  it("a failed read keeps the last counts", async () => {
    vi.useFakeTimers();
    const { api, st, reads } = setup(MIX());
    renderApp(api, { hash: "#/dashboards/d1" });
    await tick(1000);
    expect(screen.getByRole("link", { name: "Monitoring, 4 need attention" })).toBeTruthy();
    st.fail = true;
    const n = reads().length;
    await tick(61_000);
    expect(reads().length).toBeGreaterThan(n);
    expect(screen.getByRole("link", { name: "Monitoring, 4 need attention" })).toBeTruthy();
    st.fail = false;
    st.alerts = [];
    st.reports = [];
    await tick(61_000);
    expect(screen.getByRole("link", { name: "Monitoring" })).toBeTruthy();
  });

  it("after Run now on the Alerts page the counts are read again", async () => {
    const { api, reads } = setup({
      alerts: [alert({ id: "t1", name: "Hot", state: "triggered" })],
    });
    api.on("POST", "/api/v1/alerts/t1/run", { body: { state: "triggered" } });
    const { user } = renderApp(api, { hash: "#/alerts" });
    await user.click(await screen.findByRole("button", { name: "Actions for Hot" }));
    await vi.waitFor(() => expect(reads().length).toBeGreaterThanOrEqual(3));
    const n = reads().length;
    await user.click(screen.getByRole("menuitem", { name: "Run now" }));
    await vi.waitFor(() => expect(reads().length).toBeGreaterThan(n));
  });
});
