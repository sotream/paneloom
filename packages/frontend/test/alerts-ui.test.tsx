import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { RUN, viewport } from "./canvas-helpers.js";
import { ApiError } from "../src/api.js";
import { DISABLED_REASON_TEXT, ERROR_CLASS_TEXT, bellOf, checkOptions, conditionText, lastSentCell, retryText, scheduleText, serverErrors, toStored, toTyped, usedByText } from "../src/job-texts.js";

beforeEach(() => viewport(1440));
afterEach(() => window.localStorage.clear());

const REC = { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: D };
const JOBS = { email: { available: true, allowedDomains: [] }, webhooks: { available: true, allowedHosts: ["hooks.example.test"] }, minPeriodMinutes: 5 };
const alert = (o: Record<string, unknown> = {}) => ({
  id: "a1", name: "Leads low", enabled: true, disabledReason: null, dashboardId: "d1", widgetId: "leads-total", condition: { operator: "lt", threshold: 100 }, schedule: { everyMinutes: 15 },
  forChecks: 1, cooldownMinutes: 60, renotifyMinutes: 0, onNoData: "error", recipients: ["ops@example.test"], webhookIds: [], state: "ok", stateSince: "2026-11-19T08:00:00.000Z",
  lastCheckedAt: "2026-11-19T08:00:00.000Z", lastValue: 30, lastErrorClass: null, nextRunAt: null, createdAt: "", updatedAt: "", warnings: [], failedChecks: 0, dashboardTitle: "CRM overview",
  widget: { title: "Leads", component: "KpiCard", display: { format: "number", decimals: null, unit: null, currency: null } }, ...o,
});

function setup(o: { role?: string; alerts?: unknown[]; reports?: unknown[]; webhooks?: unknown[]; jobs?: unknown } = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: o.role ?? "editor", label: "Ada" } } });
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/dashboards", { body: { dashboards: [{ ...REC, level: "edit", layout: [], widgetCount: 4 }] } });
  api.on("GET", "/api/v1/dashboards/d1", { body: REC });
  api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 3, messages: [] } });
  for (const id of Object.keys(RUN)) api.on("POST", `/api/v1/dashboards/d1/widgets/${id}/run`, { body: RUN[id] });
  api.on("GET", "/api/v1/alerts", { body: { alerts: o.alerts ?? [], next: null } });
  api.on("GET", "/api/v1/reports", { body: { reports: o.reports ?? [], next: null } });
  api.on("GET", "/api/v1/webhooks", { body: { webhooks: o.webhooks ?? [] } });
  api.on("GET", "/api/v1/settings", { body: { includeSamples: false, redactColumns: [], categoryValues: false, model: { provider: "ollama", location: "local", target: "x", categories: {}, allowRemote: false, model: "m" }, ...(o.jobs !== null && { jobs: o.jobs ?? JOBS }) } });
  return api;
}

describe("job-texts", () => {
  it("has a text for every error class and pause reason; the drawn one is exact", () => {
    const classes = ["source_unreachable", "query_timeout", "budget_exceeded", "busy", "column_hidden", "query_rejected", "query_too_expensive", "widget_gone", "not_alertable", "not_reportable", "measure_gone", "not_numeric", "truncated", "no_widgets", "no_data", "timeout", "internal"];
    expect(Object.keys(ERROR_CLASS_TEXT).sort()).toEqual([...classes].sort());
    expect(ERROR_CLASS_TEXT["source_unreachable"]).toBe("Source unreachable");
    expect(Object.keys(DISABLED_REASON_TEXT).sort()).toEqual(["access_lost", "creator_token_revoked", "invalid_schedule", "manual"]);
  });

  it("percent is a fraction: 3 is sent as 0.03 and shown as 3", () => {
    expect(toStored(3, { format: "percent" })).toBe(0.03);
    expect(toTyped(0.03, { format: "percent" })).toBe(3);
    expect(toStored(3, { format: "number" })).toBe(3);
  });

  it("words of conditions, schedules, Used by and the bell", () => {
    expect(conditionText("Revenue", { condition: { operator: "lt", threshold: 5000 }, point: "previous" }, undefined)).toBe("Revenue (previous point) < 5,000");
    expect(scheduleText({ frequency: "weekly", time: "08:30", weekdays: [1, 2, 3, 4, 5] })).toBe("Mon–Fri at 08:30");
    expect(scheduleText({ frequency: "weekly", time: "08:30", weekdays: [1] })).toBe("Mondays at 08:30");
    expect(scheduleText({ frequency: "monthly", time: "09:00", dayOfMonth: 1 })).toBe("On the 1st at 09:00");
    expect(scheduleText({ frequency: "monthly", time: "18:00", dayOfMonth: "last" })).toBe("Last day of the month at 18:00");
    expect(usedByText({ alerts: 2, reports: 1 })).toBe("2 alerts, 1 report");
    expect(usedByText({ alerts: 1, reports: 0 })).toBe("1 alert");
    expect(usedByText({ alerts: 0, reports: 0 })).toBe("Not used");
    expect(bellOf([{ enabled: true, state: "ok" }, { enabled: true, state: "triggered" }])).toEqual({ state: "triggered", label: "Alerts: 1 triggered" });
    expect(bellOf([{ enabled: false, state: "error" }])).toEqual({ state: "ok", label: "Alerts: all OK" });
    expect(bellOf([{ enabled: true, state: "error" }])?.label).toBe("Alerts: 1 can't be checked");
    expect(checkOptions(15, 45).map(([m]) => m)).toEqual([15, 30, 45, 60, 360, 1440]);
  });

  it("Last sent counts the run's own cards", () => {
    const r = { timezone: "UTC", lastRun: { status: "partial", scheduledFor: "2026-11-17T08:30:00.000Z", finishedAt: "2026-11-17T08:30:05.000Z", cards: { ok: 11, noData: 0, unavailable: 1 }, skipReason: null }, cards: 4 } as never;
    expect(lastSentCell(r, Date.parse("2026-11-19T10:00:00Z")).secondary).toBe("11 of 12 cards");
    expect(lastSentCell({ timezone: "UTC", lastRun: { status: "skipped", scheduledFor: "2026-11-17T08:30:00.000Z", finishedAt: null, cards: null, skipReason: "missed" } } as never, 0).primary).toBe("Skipped: the service was down");
  });

  it("a 429 says when to try again; issues go under their fields", () => {
    expect(retryText(new ApiError(429, "rate_limited", {}, 30))).toBe("Too many runs and tests. Try again in 30 seconds.");
    const e = serverErrors(new ApiError(400, "invalid_request", { issues: [{ path: "/renotifyMinutes", message: "x" }] }), "alert");
    expect(Object.keys(e.fields)).toEqual(["renotifyMinutes"]);
    expect(serverErrors(new ApiError(422, "webhook_blocked", { reason: "host_not_allowed" }), "webhook").fields["url"]).toBeTruthy();
    expect(serverErrors(new ApiError(409, "jobs_limit"), "alert").notice?.tone).toBe("error");
  });
});

describe("who sees alerts", () => {
  it("a viewer: no Alerts in the bar, no bell, no call to /alerts, and #/alerts is not found", async () => {
    const api = setup({ role: "viewer", alerts: [alert()] });
    renderApp(api, { hash: "#/dashboards/d1" });
    await within(await screen.findByRole("region", { name: "Leads" })).findByText("30");
    expect(within(screen.getByRole("navigation", { name: "Main" })).queryByRole("link", { name: "Alerts" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Alerts:/ })).toBeNull();
    window.location.hash = "#/alerts";
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeTruthy();
    expect(api.calls.filter((c) => /\/(alerts|reports|webhooks)/.test(c.path))).toEqual([]);
  });

  it("an editor: Alerts in the bar, current on #/alerts/reports with the Reports tab", async () => {
    renderApp(setup(), { hash: "#/alerts/reports" });
    expect(await screen.findByRole("heading", { name: "No reports yet" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Alerts" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("tab", { name: "Reports", selected: true })).toBeTruthy();
  });
});

describe("the dashboard and the Alerts tab", () => {
  it("the bell has the worst state; it opens the Alerts tab pressed; a new KPI alert posts no measure and no point", async () => {
    const api = setup({ alerts: [alert(), alert({ id: "a2", name: "Leads high", state: "triggered", condition: { operator: "gt", threshold: 10 } })] });
    api.on("POST", "/api/v1/alerts", (c) => ({ status: 201, body: alert({ id: "a3", ...(c.body as object) }) }));
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const bell = await screen.findByRole("button", { name: "Alerts: 1 triggered" });
    expect(screen.queryAllByRole("button", { name: /^Alerts:/ })).toHaveLength(1);
    await user.click(bell);
    expect(screen.getByRole("tab", { name: "Alerts", selected: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Alerts: 1 triggered" }).getAttribute("aria-pressed")).toBe("true");
    const panel = screen.getByRole("complementary", { name: "Leads" });
    expect(within(panel).getAllByText(/Leads (low|high)/).map((e) => e.textContent)).toEqual(["Leads high", "Leads low"]);
    await user.click(within(panel).getByRole("button", { name: "New alert" }));
    expect(within(panel).queryByRole("button", { name: "Run now" })).toBeNull();
    expect(api.callsTo("POST", "/api/v1/alerts/a1/run")).toHaveLength(0);
    await user.selectOptions(within(panel).getByLabelText("Operator"), "lt");
    await user.type(within(panel).getByLabelText("Threshold"), "100");
    await user.type(within(panel).getByPlaceholderText("Add email address"), "ops@example.test{Enter}");
    await user.click(within(panel).getByRole("button", { name: "Create alert" }));
    const [post] = await api.waitForCalls("POST", "/api/v1/alerts");
    const body = post!.body as Record<string, unknown>;
    expect(body).toMatchObject({ dashboardId: "d1", widgetId: "leads-total", condition: { operator: "lt", threshold: 100 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"], name: "Leads below 100" });
    expect("measure" in body || "point" in body).toBe(false);
  });

  it("a 400 at /renotifyMinutes opens Advanced and shows the message there", async () => {
    const api = setup();
    api.on("POST", "/api/v1/alerts", { status: 400, body: { error: "invalid_request", issues: [{ path: "/renotifyMinutes", message: "server words" }] } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1/alerts/leads-total" });
    const panel = await screen.findByRole("complementary", { name: "Leads" });
    await user.click(await within(panel).findByRole("button", { name: "New alert" }));
    await user.type(within(panel).getByLabelText("Threshold"), "5");
    await user.click(within(panel).getByRole("button", { name: "Create alert" }));
    expect(await within(panel).findByText("Choose a reminder that isn't shorter than the quiet time.")).toBeTruthy();
    expect(within(panel).getByRole("button", { name: /Advanced/ }).getAttribute("aria-expanded")).toBe("true");
    expect(within(panel).queryByText("server words")).toBeNull();
  });

  it("a deep link opens that alert's form; an alert of another widget opens the list; Run now runs only on the button", async () => {
    const api = setup({ alerts: [alert(), alert({ id: "x1", name: "Monthly", widgetId: "leads-per-month" })] });
    api.on("POST", "/api/v1/alerts/a1/run", { body: { status: "ok", value: 30, formatted: "30", conditionMet: true } });
    const { user, unmount } = renderApp(api, { hash: "#/dashboards/d1/alerts/leads-total/a1" });
    const panel = await screen.findByRole("complementary", { name: "Leads" });
    expect(await within(panel).findByRole("heading", { name: /Leads low/ })).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/alerts/a1/run")).toHaveLength(0);
    await user.click(within(panel).getByRole("button", { name: "Run now" }));
    expect(await within(panel).findByText("Leads is 30. The condition is met. Nothing was sent: this was a dry run.")).toBeTruthy();
    unmount();
    renderApp(api, { hash: "#/dashboards/d1/alerts/leads-total/x1" });
    const again = await screen.findByRole("complementary", { name: "Leads" });
    expect(await within(again).findByRole("button", { name: "New alert" })).toBeTruthy();
    expect(within(again).queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("percent: a typed 3 is sent as 0.03", async () => {
    const pct = { ...D, widgets: D.widgets.map((w) => (w.id === "leads-total" ? { ...w, props: { ...w.props, format: "percent" } } : w)) } as typeof D;
    const api = setup();
    api.on("GET", "/api/v1/dashboards/d1", { body: { ...REC, dashboard: pct } });
    api.on("POST", "/api/v1/alerts", { status: 201, body: alert() });
    const { user } = renderApp(api, { hash: "#/dashboards/d1/alerts/leads-total" });
    const panel = await screen.findByRole("complementary", { name: "Leads" });
    await user.click(await within(panel).findByRole("button", { name: "New alert" }));
    await user.type(within(panel).getByLabelText("Threshold"), "3");
    await user.click(within(panel).getByRole("button", { name: "Create alert" }));
    const [post] = await api.waitForCalls("POST", "/api/v1/alerts");
    expect((post!.body as { condition: { threshold: number } }).condition.threshold).toBe(0.03);
  });

  it("email off: the field is the Notice", async () => {
    const { user } = renderApp(setup({ jobs: { ...JOBS, email: { available: false, allowedDomains: [] } } }), { hash: "#/dashboards/d1/alerts/leads-total" });
    const panel = await screen.findByRole("complementary", { name: "Leads" });
    await user.click(await within(panel).findByRole("button", { name: "New alert" }));
    expect(within(panel).getByText("Email isn't set up on this server. An admin can turn it on.")).toBeTruthy();
    expect(within(panel).queryByPlaceholderText("Add email address")).toBeNull();
  });
});

describe("the Alerts page", () => {
  it("rows in state order; the error row; the row links to the widget's alert", async () => {
    const alerts = [
      alert({ id: "p", name: "Paused one", enabled: false, disabledReason: "manual" }),
      alert({ id: "e", name: "Broken", state: "error", lastErrorClass: "source_unreachable", failedChecks: 3 }),
      alert({ id: "o", name: "Fine" }),
      alert({ id: "t", name: "Hot", state: "triggered" }),
    ];
    renderApp(setup({ alerts }), { hash: "#/alerts" });
    const table = await screen.findByRole("table", { name: "Alerts" });
    const links = within(table).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Hot", "Broken", "Fine", "Paused one"]);
    expect(links[1]!.getAttribute("href")).toBe("#/dashboards/d1/alerts/leads-total/e");
    expect(within(table).getByText("Source unreachable (3×)")).toBeTruthy();
    expect(within(table).getByText("Couldn't check")).toBeTruthy();
  });

  it("with nothing: EmptyState page=alerts", async () => {
    renderApp(setup(), { hash: "#/alerts" });
    expect(await screen.findByRole("heading", { name: "No alerts or reports yet" })).toBeTruthy();
  });
});

describe("the report dialog", () => {
  const report = {
    id: "r1", name: "Monday KPIs", enabled: true, disabledReason: null, dashboardId: "d1", widgetIds: null, schedule: { frequency: "weekly", time: "08:30", weekdays: [1, 2, 3, 4, 5] }, timezone: "Europe/Kyiv",
    recipients: ["ops@example.test"], webhookIds: [], state: "ok", stateSince: "", lastRunAt: null, lastStatus: null, lastErrorClass: null, nextRunAt: null, createdAt: "", updatedAt: "", warnings: [],
    dashboardTitle: "CRM overview", cards: 1, lastRun: null,
  };
  it("opening Edit report runs nothing; Preview email runs once and shows the subject", async () => {
    const api = setup({ reports: [report] });
    api.on("POST", "/api/v1/reports/r1/run", { body: { status: "ok", items: [], subject: "[Paneloom] Report: Monday KPIs", text: "Leads: 30" } });
    const { user } = renderApp(api, { hash: "#/alerts/reports" });
    const table = await screen.findByRole("table", { name: "Reports" });
    expect(within(table).getByText("Mon–Fri at 08:30")).toBeTruthy();
    await user.click(within(table).getByRole("button", { name: "Monday KPIs" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit report" });
    expect(api.callsTo("POST", "/api/v1/reports/r1/run")).toHaveLength(0);
    expect(api.callsTo("POST", "/api/v1/reports/r1/test")).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Preview email" }));
    expect(await within(dialog).findByText(/Subject: \[Paneloom\] Report: Monday KPIs/)).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/reports/r1/run")).toHaveLength(1);
  });

  it("New report: Email report, Cancel and Create report, no preview; a weekly report posts its schedule and time zone", async () => {
    const api = setup();
    api.on("POST", "/api/v1/reports", { status: 201, body: report });
    const { user } = renderApp(api, { hash: "#/alerts/reports" });
    await user.click(await screen.findByRole("button", { name: "New report" }));
    const dialog = await screen.findByRole("dialog", { name: "Email report" });
    expect(within(dialog).queryByRole("button", { name: "Preview email" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Send test" })).toBeNull();
    await user.type(within(dialog).getByLabelText("Name"), "Monday KPIs");
    await user.click(within(dialog).getByRole("radio", { name: "Weekly" }));
    for (const d of ["Tuesday", "Wednesday", "Thursday", "Friday"]) await user.click(within(dialog).getByRole("button", { name: d }));
    const time = within(dialog).getByLabelText("Time");
    await user.clear(time);
    await user.type(time, "08:30");
    await user.selectOptions(within(dialog).getByLabelText("Time zone"), "Europe/Berlin");
    await user.type(within(dialog).getByPlaceholderText("Add email address"), "ops@example.test{Enter}");
    await user.click(within(dialog).getByRole("button", { name: "Create report" }));
    const [post] = await api.waitForCalls("POST", "/api/v1/reports");
    expect(post!.body).toMatchObject({ name: "Monday KPIs", dashboardId: "d1", widgetIds: null, schedule: { frequency: "weekly", time: "08:30", weekdays: [1, 2, 3, 4, 5] }, timezone: "Europe/Berlin" });
  });
});

describe("Settings · Webhooks", () => {
  const hook = { id: "w1", name: "Ops channel", host: "hooks.example.test", port: 443, secretRotatedAt: null, previousSecretUntil: null, createdAt: "2026-11-03T10:00:00.000Z", usedBy: { alerts: 2, reports: 1 } };
  it("an editor: the rows, no Add webhook and no ⋯", async () => {
    renderApp(setup({ webhooks: [hook] }), { hash: "#/settings/webhooks" });
    const table = await screen.findByRole("table", { name: "Webhooks" });
    expect(within(table).getByText("2 alerts, 1 report")).toBeTruthy();
    expect(within(table).getByText("hooks.example.test")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add webhook" })).toBeNull();
    expect(within(table).queryByRole("button", { name: /Actions for/ })).toBeNull();
  });

  it("an admin adds a destination: a blocked URL stays under URL; then the secret shows once and Escape does not close it", async () => {
    const api = setup({ role: "admin" });
    let n = 0;
    api.on("POST", "/api/v1/webhooks", () => (n++ === 0 ? { status: 422, body: { error: "webhook_blocked", reason: "host_not_allowed" } } : { status: 201, body: { ...hook, usedBy: { alerts: 0, reports: 0 }, secret: "whsec-test-only" } }));
    const { user } = renderApp(api, { hash: "#/settings/webhooks" });
    await user.click(await screen.findByRole("button", { name: "Add webhook" }));
    const dialog = await screen.findByRole("dialog", { name: "Add webhook" });
    await user.type(within(dialog).getByLabelText("Name"), "Ops channel");
    await user.type(within(dialog).getByLabelText("URL"), "https://elsewhere.example.test/in");
    await user.click(within(dialog).getByRole("button", { name: "Add webhook" }));
    expect(await within(dialog).findByText("This host isn't allowed on this server.")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Add webhook" }));
    const secret = await screen.findByRole("dialog", { name: "Webhook added" });
    expect(within(secret).getByText("whsec-test-only")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Webhook added" })).toBeTruthy();
    await user.click(within(secret).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Webhook added" })).toBeNull());
  });
});
