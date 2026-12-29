import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { RUN, viewport } from "./canvas-helpers.js";
import { ApiError } from "../src/api.js";
import { pick } from "./plain-select.js";
import {
  DISABLED_REASONS, ERROR_CLASSES, bellOf, canResume, checkOptions, checksText, nextCell, conditionText, jobNotice, lastSentCell, lastValueCell, retryText, rowResult, runNowText, scheduleText, serverErrors, testResultLines,
  toStored, toTyped, usedByText,
} from "../src/job-texts.js";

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
  api.on("GET", "/api/v1/dashboards", { body: { dashboards: [{ ...REC, level: "edit", layout: [{ x: 0, y: 0, w: 3, h: 2, type: "KpiCard" }], widgetCount: 4 }] } });
  api.on("GET", "/api/v1/dashboards/d1", { body: REC });
  api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 3, messages: [] } });
  for (const id of Object.keys(RUN)) api.on("POST", `/api/v1/dashboards/d1/widgets/${id}/run`, { body: RUN[id] });
  api.on("GET", "/api/v1/alerts", { body: { alerts: o.alerts ?? [], next: null } });
  api.on("GET", "/api/v1/reports", { body: { reports: o.reports ?? [], next: null } });
  api.on("GET", "/api/v1/webhooks", { body: { webhooks: o.webhooks ?? [] } });
  api.on("GET", "/api/v1/settings", { body: { includeSamples: false, redactColumns: [], categoryValues: false, qualitySignals: true, model: { provider: "ollama", location: "local", target: "x", categories: {}, allowRemote: false, model: "m" }, ...(o.jobs !== null && { jobs: o.jobs ?? JOBS }) } });
  return api;
}

describe("job-texts", () => {
  it("every RunClass has its short text and sentence, and every disabledReason its row text and two form texts (alerts-ui-corrections)", () => {
    expect(ERROR_CLASSES).toEqual({
      source_unreachable: { short: "Source unreachable", sentence: "Paneloom couldn't reach the data source. It will try again at the next check." },
      query_timeout: { short: "Query timed out", sentence: "The query took too long. If this keeps happening, make the widget's query cheaper." },
      budget_exceeded: { short: "Source budget used up", sentence: "This source has used up its query budget for now. Checks continue when it resets." },
      busy: { short: "Server busy", sentence: "Paneloom was busy with other queries. It will try again at the next check." },
      column_hidden: { short: "Uses a hidden column", sentence: "The widget reads a column an admin has hidden. Change the widget or ask an admin." },
      query_rejected: { short: "Query refused", sentence: "The data source refused the query. Open the widget to see it." },
      query_too_expensive: { short: "Query too expensive", sentence: "The query would read too much data. Shorten the widget's period or make the query cheaper." },
      widget_gone: { short: "Widget removed", sentence: "The widget this alert watched was removed. Delete the alert or add the widget back." },
      not_alertable: { short: "Widget can't be watched", sentence: "Alerts work on KPI cards and line charts, and this widget is now another type." },
      not_reportable: { short: "Not a KPI card", sentence: "Reports send KPI cards only, and this card is now another type." },
      measure_gone: { short: "Value removed", sentence: "The value this alert watched is no longer in the widget. Pick another value and save." },
      not_numeric: { short: "Not a number", sentence: "The widget returned something that isn't a number, so it can't be compared with the threshold." },
      truncated: { short: "Result cut off", sentence: "The result was cut off, so the value can't be trusted. Narrow the widget to fewer rows." },
      no_widgets: { short: "No cards to send", sentence: "This dashboard has no KPI cards left for the report." },
      no_data: { short: "No data", sentence: "The widget returned no data. With “When there is no data: Count as error”, that is a failed check." },
      timeout: { short: "Out of time", sentence: "The report ran out of time before this card. The next report will try again." },
      internal: { short: "Something went wrong", sentence: "Something went wrong in Paneloom. It will try again at the next check. If it keeps happening, tell your admin." },
    });
    expect(DISABLED_REASONS).toEqual({
      manual: {},
      creator_token_revoked: { row: "Creator's token revoked", editor: "Paused because the API token that created it was revoked. Ask an admin to take it over.", admin: "Paused because the API token that created it was revoked. Resume it to run it as you." },
      access_lost: {
        row: "Creator lost access",
        editor: "Paused because the person who created it can no longer edit this dashboard. It can run again once they have edit access, or an admin takes it over.",
        admin: "Paused because the person who created it can no longer edit this dashboard. Resume it to run it as you.",
      },
      invalid_schedule: { row: "Schedule can't be read", editor: "Paused because its schedule can't be read. Set the schedule again and save.", admin: "Paused because its schedule can't be read. Set the schedule again and save." },
    });
    // a class not in the table uses the texts of internal
    expect(jobNotice({ enabled: true, disabledReason: null, state: "error", lastErrorClass: "new_class" }, false)?.text).toBe(ERROR_CLASSES["internal"]!.sentence);
    expect(jobNotice({ enabled: false, disabledReason: "manual", state: "ok", lastErrorClass: null }, true)).toBeUndefined();
    expect(canResume({ disabledReason: "access_lost" }, false)).toBe(false);
    expect(canResume({ disabledReason: "access_lost" }, true)).toBe(true);
    expect(canResume({ disabledReason: "invalid_schedule" }, false)).toBe(true);
  });

  it("Last value: (n×) only for a streak; a paused row's reason, nothing for a manual pause", () => {
    const d = undefined;
    expect(lastValueCell(alert({ state: "error", lastErrorClass: "source_unreachable", failedChecks: 3 }) as never, d, 0)).toEqual({ primary: "Couldn't check", secondary: "Source unreachable (3×)" });
    expect(lastValueCell(alert({ state: "error", lastErrorClass: "source_unreachable", failedChecks: 1 }) as never, d, 0)).toEqual({ primary: "Couldn't check", secondary: "Source unreachable" });
    expect(lastValueCell(alert({ enabled: false, disabledReason: "access_lost" }) as never, d, 0)).toEqual({ primary: "—", secondary: "Creator lost access" });
    expect(lastValueCell(alert({ enabled: false, disabledReason: "invalid_schedule" }) as never, d, 0)).toEqual({ primary: "—", secondary: "Schedule can't be read" });
    expect(lastValueCell(alert({ enabled: false, disabledReason: "manual" }) as never, d, 0)).toEqual({ primary: "—" });
  });

  it("Last value: a triggered alert held by the quiet time says so in muted; a sent one says since", () => {
    const d = undefined;
    const t = { state: "triggered", lastValue: 0.042, stateSince: "2026-11-20T09:12:00Z" };
    expect(lastValueCell(alert({ ...t, heldByQuietTime: true }) as never, d, Date.parse("2026-11-20T09:30:00Z"))).toEqual({ primary: "0.04", secondary: "Not sent: quiet time", muted: true });
    const sent = lastValueCell(alert({ ...t, heldByQuietTime: false }) as never, d, Date.parse("2026-11-20T09:30:00Z"));
    expect(sent.secondary).toMatch(/^since /);
    expect(sent.muted).toBeUndefined();
    expect(lastValueCell(alert({ state: "ok", lastValue: 1, heldByQuietTime: false }) as never, d, 0).muted).toBeUndefined();
  });

  it("Checks in words", () => {
    expect([5, 15, 60, 90, 120, 360, 1440].map(checksText)).toEqual(["Every 5 min", "Every 15 min", "Every hour", "Every 90 min", "Every 2 hours", "Every 6 hours", "Every day"]);
  });

  it("a report's Next: the date, or a paused report's reason below in muted, nothing below for a manual pause", () => {
    const base = { enabled: true, nextRunAt: "2026-11-21T07:00:00Z", timezone: "UTC", disabledReason: null } as const;
    expect(typeof nextCell(base, Date.parse("2026-11-20T10:00:00Z"))).toBe("string");
    expect(nextCell({ ...base, nextRunAt: null }, 0)).toBe("—");
    expect(nextCell({ ...base, enabled: false, disabledReason: "creator_token_revoked" }, 0)).toEqual({ primary: "—", secondary: "Creator's token revoked", muted: true });
    expect(nextCell({ ...base, enabled: false, disabledReason: "manual" }, 0)).toBe("—");
  });

  it("Run now and Send test words; a row's result", () => {
    const ok = (conditionMet: boolean) => ({ status: "ok", formatted: "5,120", conditionMet });
    expect(runNowText("Revenue", ok(false), "error")).toEqual({ tone: "info", text: "Revenue is 5,120. The condition isn't met. Nothing was sent: this was a dry run.", row: "the condition isn't met. Nothing was sent: this was a dry run." });
    expect(runNowText("Revenue (previous point)", { ...ok(true), formatted: "4,310" }, "error").text).toBe("Revenue (previous point) is 4,310. The condition is met. Nothing was sent: this was a dry run.");
    expect(runNowText("Revenue", ok(true), "error").tone).toBe("warning");
    expect(runNowText("Revenue", { status: "no_data", formatted: null, conditionMet: false }, "error")).toMatchObject({ tone: "warning", text: "Revenue has no data right now. This check would count as an error. Nothing was sent: this was a dry run." });
    expect(runNowText("Revenue", { status: "no_data", formatted: null, conditionMet: false }, "ignore")).toMatchObject({ tone: "info", text: "Revenue has no data right now. This check would be skipped. Nothing was sent: this was a dry run." });
    expect(runNowText("Revenue", { status: "error", formatted: null, conditionMet: false, errorClass: "query_timeout" }, "error")).toMatchObject({ tone: "error", text: "Couldn't read Revenue: query timed out. Nothing was sent." });
    expect(rowResult("Orders today below 100", runNowText("Orders today", { ...ok(false), formatted: "1,240" }, "error").row)).toBe("Orders today below 100: the condition isn't met. Nothing was sent: this was a dry run.");
    const r = (channel: "email" | "webhook", status: "sent" | "failed" | "blocked", cls: string) => ({ channel, target: null, status, class: cls });
    expect(testResultLines([r("email", "sent", "sent"), r("email", "sent", "sent"), r("webhook", "sent", "2xx")], ["a@x.test", "b@x.test"], ["Ops channel"])).toEqual({ tone: "success", lines: ["Test sent to 2 addresses and 1 webhook."] });
    expect(testResultLines([r("email", "sent", "sent"), r("email", "blocked", "blocked"), r("webhook", "failed", "5xx")], ["anna@shop.example", "ops@shop.example"], ["Ops channel"])).toEqual({
      tone: "warning",
      lines: ["Test sent to 1 of 3 destinations.", "anna@shop.example — Sent", "ops@shop.example — Blocked: this server doesn't send to shop.example", "Ops channel — Failed: the receiver had an error"],
    });
    expect(testResultLines([r("email", "blocked", "channel_unavailable")], ["a@x.test"], [])).toEqual({ tone: "error", lines: ["Test not sent.", "a@x.test — Not sent: email is off on this server"] });
    // the rule is in `reason` (the class of a blocked webhook is "blocked"); without a reason, or with one not in the table, the host text is the fallback
    const why = (reason: string) => ({ ...r("webhook", "blocked", "blocked"), reason });
    expect(testResultLines([why("address_blocked")], [], ["Ops channel"], "hooks.example.test").lines).toEqual(["Test not sent.", "Ops channel — Blocked: This address points to a private or blocked network."]);
    expect(testResultLines([why("body_too_large")], [], ["Ops channel"]).lines[1]).toBe("Ops channel — Blocked: The message is too large to send to this webhook.");
    // the job tests carry the rule in `class` itself (deliver.ts fromWebhook), with no `reason`
    expect(testResultLines([r("webhook", "blocked", "address_blocked")], [], ["Ops"]).lines[1]).toBe("Ops — Blocked: This address points to a private or blocked network.");
    expect(testResultLines([r("webhook", "blocked", "body_too_large")], [], ["Ops"]).lines[1]).toBe("Ops — Blocked: The message is too large to send to this webhook.");
    expect(testResultLines([r("webhook", "blocked", "blocked")], [], ["Ops"], "hooks.example.test").lines[1]).toBe("Ops — Blocked: Only these hosts are allowed on this server: hooks.example.test.");
    expect(testResultLines([why("something_new")], [], ["Ops"], "hooks.example.test").lines[1]).toBe("Ops — Blocked: Only these hosts are allowed on this server: hooks.example.test.");
    expect(testResultLines([r("webhook", "blocked", "limit"), r("webhook", "blocked", "destination_gone")], [], ["A", "B"]).lines.slice(1)).toEqual(["A — Not sent: too many requests right now", "B — Not sent: this webhook was deleted"]);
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
    expect(retryText(new ApiError(429, "rate_limited", {}, 30))).toBe("Too many actions in a minute. Try again in 30 seconds.");
    expect(retryText(new ApiError(429, "rate_limited", {}, 4))).toBe("Too many actions in a minute. Try again in a moment.");
    expect(serverErrors(new ApiError(409, "jobs_limit"), "alert").notice?.text).toBe("This server has reached its limit of alerts and reports. Delete ones you no longer need.");
    expect(serverErrors(new ApiError(422, "webhook_blocked", { reason: "port_not_allowed" }), "webhook", [], "hooks.example.test, ops.example.test:8443").fields["url"]).toBe("This port isn't allowed on this server. Allowed: hooks.example.test, ops.example.test:8443.");
    expect(serverErrors(new ApiError(409, "webhook_name_taken"), "webhook").fields["name"]).toBe("A webhook with this name already exists.");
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
    expect(within(screen.getByRole("navigation", { name: "Main" })).queryByRole("link", { name: "Monitoring" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Alerts:/ })).toBeNull();
    window.location.hash = "#/alerts";
    expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeTruthy();
    expect(api.calls.filter((c) => /\/(alerts|reports|webhooks)/.test(c.path))).toEqual([]);
  });

  it("an editor: Monitoring in the bar, current on #/alerts/reports with the Reports tab", async () => {
    renderApp(setup(), { hash: "#/alerts/reports" });
    expect(await screen.findByRole("heading", { name: "No reports yet" })).toBeTruthy();
    expect(document.querySelector(".pl-empty > .pl-illustration svg")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Monitoring" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("tab", { name: "Reports", selected: true })).toBeTruthy();
  });
});

describe("the dashboard and the Alerts tab", () => {
  it("the bell has the worst state; it opens the Alerts tab and is expanded; a new KPI alert posts no measure and no point", async () => {
    const api = setup({ alerts: [alert(), alert({ id: "a2", name: "Leads high", state: "triggered", condition: { operator: "gt", threshold: 10 } })] });
    api.on("POST", "/api/v1/alerts", (c) => ({ status: 201, body: alert({ id: "a3", ...(c.body as object) }) }));
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const bell = await screen.findByRole("button", { name: "Alerts: 1 triggered" });
    expect(screen.queryAllByRole("button", { name: /^Alerts:/ })).toHaveLength(1);
    await user.click(bell);
    expect(screen.getByRole("tab", { name: "Alerts", selected: true })).toBeTruthy();
    const panel = screen.getByRole("complementary", { name: "Leads" });
    expect(bell.getAttribute("aria-expanded")).toBe("true");
    expect(bell.hasAttribute("aria-pressed")).toBe(false);
    expect(bell.getAttribute("aria-controls")).toBe(panel.id);
    expect(within(panel).getAllByText(/Leads (low|high)/).map((e) => e.textContent)).toEqual(["Leads high", "Leads low"]);
    await user.click(within(panel).getByRole("button", { name: "New alert" }));
    expect(within(panel).queryByRole("button", { name: "Run now" })).toBeNull();
    expect(api.callsTo("POST", "/api/v1/alerts/a1/run")).toHaveLength(0);
    await pick(user, within(panel).getByRole("button", { name: /^Operator/ }), "is below");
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

  it("the form says why: the pause Notice by role, the error sentence; Run now's Notice sits under the condition; webhooks off by role", async () => {
    const off = { ...JOBS, webhooks: { available: false, allowedHosts: [] } };
    const paused = alert({ enabled: false, disabledReason: "creator_token_revoked" });
    const ed = renderApp(setup({ alerts: [paused], jobs: off }), { hash: "#/dashboards/d1/alerts/leads-total/a1" });
    let panel = await screen.findByRole("complementary", { name: "Leads" });
    expect(await within(panel).findByText("Paused because the API token that created it was revoked. Ask an admin to take it over.")).toBeTruthy();
    expect(within(panel).getByText("Webhooks are off on this server. Ask an admin to turn them on.")).toBeTruthy();
    ed.unmount();
    const ad = renderApp(setup({ role: "admin", alerts: [paused], jobs: off }), { hash: "#/dashboards/d1/alerts/leads-total/a1" });
    panel = await screen.findByRole("complementary", { name: "Leads" });
    expect(await within(panel).findByText("Paused because the API token that created it was revoked. Resume it to run it as you.")).toBeTruthy();
    expect(within(panel).getByText("Webhooks are off on this server. To turn them on, set WEBHOOK_ALLOWED_HOSTS.")).toBeTruthy();
    ad.unmount();
    const api = setup({ alerts: [alert({ state: "error", lastErrorClass: "budget_exceeded" })] });
    api.on("POST", "/api/v1/alerts/a1/run", { body: { status: "error", value: null, formatted: null, conditionMet: false, errorClass: "query_timeout" } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1/alerts/leads-total/a1" });
    panel = await screen.findByRole("complementary", { name: "Leads" });
    expect(await within(panel).findByText("This source has used up its query budget for now. Checks continue when it resets.")).toBeTruthy();
    await user.click(within(panel).getByRole("button", { name: "Run now" }));
    const run = await within(panel).findByText("Couldn't read Leads: query timed out. Nothing was sent.");
    // under the condition: the Notice follows the threshold field and comes before Check every
    const notice = run.closest(".pl-notice")!;
    expect(notice.previousElementSibling?.textContent).toContain("When Leads");
    expect(notice.nextElementSibling?.textContent).toContain("Check every");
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
    expect(await screen.findByRole("heading", { name: "No alerts yet" })).toBeTruthy();
  });

  it("reports but no alerts: the same state, with its body and Open dashboards", async () => {
    renderApp(setup({ reports: [{ id: "r1", name: "R", enabled: true, disabledReason: null, dashboardId: "d1", widgetIds: null, schedule: { frequency: "daily", time: "08:00" }, timezone: "UTC", recipients: ["a@x.test"], webhookIds: [], state: "ok", stateSince: "", lastErrorClass: null, nextRunAt: null, warnings: [] }] }), { hash: "#/alerts" });
    const h = await screen.findByRole("heading", { name: "No alerts yet" });
    const empty = h.closest(".pl-empty")!;
    expect(empty.textContent).toContain("Alerts start from a widget: open a dashboard, select a KPI card or a line chart, and add an alert in its Alerts tab.");
    expect(within(empty as HTMLElement).getByRole("button", { name: "Open dashboards" })).toBeTruthy();
    expect(empty.querySelector(".pl-illustration svg")).not.toBeNull();
  });

  it("Resume is not offered to an editor on a revoked token; an admin's Resume is a takeover", async () => {
    const alerts = [alert({ id: "p", name: "Paused one", enabled: false, disabledReason: "creator_token_revoked" })];
    const ed = renderApp(setup({ alerts }), { hash: "#/alerts" });
    await ed.user.click(await screen.findByRole("button", { name: "Actions for Paused one" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Run now", "Send test", "Run history", "Delete alert"]);
    expect(screen.getByText("Creator's token revoked")).toBeTruthy();
    ed.unmount();
    const api = setup({ role: "admin", alerts });
    api.on("PATCH", "/api/v1/alerts/p", { body: alert({ id: "p" }) });
    const ad = renderApp(api, { hash: "#/alerts" });
    await ad.user.click(await screen.findByRole("button", { name: "Actions for Paused one" }));
    await ad.user.click(screen.getByRole("menuitem", { name: "Resume" }));
    const [patch] = await api.waitForCalls("PATCH", "/api/v1/alerts/p");
    expect(patch!.body).toEqual({ enabled: true });
  });

  it("Run now from a row: a Notice above the table starts with the name, role=status, no toast; the next result replaces it", async () => {
    const api = setup({ alerts: [alert({ id: "a1", name: "Orders today below 100" }), alert({ id: "a2", name: "Other" })] });
    api.on("POST", "/api/v1/alerts/a1/run", { body: { status: "ok", value: 1240, formatted: "1,240", conditionMet: false } });
    api.on("POST", "/api/v1/alerts/a2/test", { body: { results: [{ channel: "email", target: null, status: "failed", class: "5xx" }] } });
    const { user } = renderApp(api, { hash: "#/alerts" });
    const trigger = await screen.findByRole("button", { name: "Actions for Orders today below 100" });
    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "Run now" }));
    const status = await screen.findByRole("status");
    expect(status.textContent).toBe("Orders today below 100: the condition isn't met. Nothing was sent: this was a dry run.");
    expect(status.closest(".row-result")!.nextElementSibling?.classList.contains("jobs-table")).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    await user.click(screen.getByRole("button", { name: "Actions for Other" }));
    await user.click(screen.getByRole("menuitem", { name: "Send test" }));
    const alertNote = await screen.findByRole("alert");
    expect(alertNote.textContent).toBe("Other: test not sent.ops@example.test — Failed: the mail server had an error");
    expect(screen.queryByRole("status")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("Delete alert asks first with her text; Cancel has focus and nothing is deleted until the button", async () => {
    const { user } = renderApp(setup({ alerts: [alert({ name: "Orders today below 100" })] }), { hash: "#/alerts" });
    await user.click(await screen.findByRole("button", { name: "Actions for Orders today below 100" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete alert" }));
    const d = await screen.findByRole("alertdialog", { name: "Delete “Orders today below 100”?" });
    expect(d.textContent).toContain("It stops checking, and its recipients get no more notices. This can’t be undone.");
    expect(document.activeElement?.textContent).toBe("Cancel");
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

  it("Edit report shows its dashboard read-only, in the tab order, and a save sends no dashboardId", async () => {
    const api = setup({ reports: [report] });
    api.on("PATCH", "/api/v1/reports/r1", { body: report });
    const { user } = renderApp(api, { hash: "#/alerts/reports" });
    const table = await screen.findByRole("table", { name: "Reports" });
    await user.click(within(table).getByRole("button", { name: "Monday KPIs" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit report" });
    const dash = within(dialog).getByLabelText("Dashboard") as HTMLInputElement;
    expect(dash.tagName).toBe("INPUT");
    expect(dash.readOnly).toBe(true);
    expect(dash.disabled).toBe(false);
    expect(dash.value).toBe("CRM overview");
    const name = within(dialog).getByLabelText("Name");
    await user.type(name, "x");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    const [call] = await api.waitForCalls("PATCH", "/api/v1/reports/r1");
    expect(call!.body).not.toHaveProperty("dashboardId");
  });

  it("New report from the Reports page: editable Dashboard, the Name hint, Create report disabled until a name that is not spaces", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/alerts/reports" });
    await user.click(await screen.findByRole("button", { name: "New report" }));
    const dialog = await screen.findByRole("dialog", { name: "Email report" });
    expect(within(dialog).getByLabelText("Dashboard").tagName).toBe("BUTTON"); // the searchable select (report-dialog-kpi-dashboards)
    const name = within(dialog).getByLabelText("Name") as HTMLInputElement;
    expect(name.placeholder).toBe("e.g. Weekly sales summary");
    const create = within(dialog).getByRole("button", { name: "Create report" }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    await user.type(name, "   ");
    expect(create.disabled).toBe(true);
    await user.type(name, "a");
    expect(create.disabled).toBe(false);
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
    await user.click(within(dialog).getByRole("button", { name: /^Time zone/ }));
    await user.type(screen.getByRole("combobox", { name: "Search time zones" }), "berlin{Enter}");
    await user.type(within(dialog).getByPlaceholderText("Add email address"), "ops@example.test{Enter}");
    await user.click(within(dialog).getByRole("button", { name: "Create report" }));
    const [post] = await api.waitForCalls("POST", "/api/v1/reports");
    expect(post!.body).toMatchObject({ name: "Monday KPIs", dashboardId: "d1", widgetIds: null, schedule: { frequency: "weekly", time: "08:30", weekdays: [1, 2, 3, 4, 5] }, timezone: "Europe/Berlin" });
  });
});

describe("the report dialog Time zone field", () => {
  const stored = {
    id: "r1", name: "Monday KPIs", enabled: true, disabledReason: null, dashboardId: "d1", widgetIds: null, schedule: { frequency: "daily", time: "08:30" }, timezone: "Europe/Kiev",
    recipients: ["ops@example.test"], webhookIds: [], state: "ok", stateSince: "", lastRunAt: null, lastStatus: null, lastErrorClass: null, nextRunAt: null, createdAt: "", updatedAt: "", warnings: [],
    dashboardTitle: "CRM overview", cards: 1, lastRun: null,
  };
  const zoneButton = (d: HTMLElement) => within(d).getByRole("button", { name: /^Time zone/ });
  beforeEach(() => {
    // a Chrome-like browser: the viewer's zone is reported under its old name; the date is fixed so the offsets are
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-25T12:00:00Z") });
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ timeZone: "Europe/Kiev" } as Intl.ResolvedDateTimeFormatOptions);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("Choosing a time zone by search: Kyiv before, Lisbon after, Europe/Lisbon is sent", async () => {
    const api = setup();
    api.on("POST", "/api/v1/reports", { status: 201, body: stored });
    const { user } = renderApp(api, { hash: "#/alerts/reports" });
    await user.click(await screen.findByRole("button", { name: "New report" }));
    const dialog = await screen.findByRole("dialog", { name: "Email report" });
    expect(zoneButton(dialog).getAttribute("aria-haspopup")).toBe("listbox");
    expect(zoneButton(dialog).textContent).toBe("Kyiv · UTC+2");
    await user.type(within(dialog).getByLabelText("Name"), "R");
    await user.type(within(dialog).getByPlaceholderText("Add email address"), "ops@example.test{Enter}");
    await user.click(zoneButton(dialog));
    await user.type(screen.getByRole("combobox", { name: "Search time zones" }), "lisb{Enter}");
    expect(zoneButton(dialog).textContent).toBe("Lisbon · UTC+0");
    expect(document.activeElement).toBe(zoneButton(dialog));
    await user.click(within(dialog).getByRole("button", { name: "Create report" }));
    const [post] = await api.waitForCalls("POST", "/api/v1/reports");
    expect(post!.body).toMatchObject({ timezone: "Europe/Lisbon" });
  });

  it("a new report sends the current name of the browser's zone", async () => {
    const api = setup();
    api.on("POST", "/api/v1/reports", { status: 201, body: stored });
    const { user } = renderApp(api, { hash: "#/alerts/reports" });
    await user.click(await screen.findByRole("button", { name: "New report" }));
    const dialog = await screen.findByRole("dialog", { name: "Email report" });
    await user.type(within(dialog).getByLabelText("Name"), "R");
    await user.type(within(dialog).getByPlaceholderText("Add email address"), "ops@example.test{Enter}");
    await user.click(within(dialog).getByRole("button", { name: "Create report" }));
    expect((await api.waitForCalls("POST", "/api/v1/reports"))[0]!.body).toMatchObject({ timezone: "Europe/Kyiv" });
  });

  it("A stored old name: shown as Kyiv, choosing Kyiv sends nothing", async () => {
    const api = setup({ reports: [stored] });
    const { user } = renderApp(api, { hash: "#/alerts/reports" });
    await user.click(await within(await screen.findByRole("table", { name: "Reports" })).findByRole("button", { name: "Monday KPIs" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit report" });
    expect(zoneButton(dialog).textContent).toBe("Kyiv · UTC+2");
    await user.click(zoneButton(dialog));
    const kyiv = screen.getByRole("option", { name: /^Kyiv/ });
    expect(kyiv.getAttribute("aria-selected")).toBe("true");
    await user.click(kyiv);
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Edit report" })).toBeNull());
    expect(api.callsTo("PATCH", "/api/v1/reports/r1")).toHaveLength(0);
  });

  it("A stored old name with a weekly schedule in the server's shape: choosing Kyiv and saving sends nothing", async () => {
    const weekly = { ...stored, schedule: { frequency: "weekly", time: "08:30", weekdays: [5, 1], dayOfMonth: null } };
    const api = setup({ reports: [weekly] });
    const { user } = renderApp(api, { hash: "#/alerts/reports" });
    await user.click(await within(await screen.findByRole("table", { name: "Reports" })).findByRole("button", { name: "Monday KPIs" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit report" });
    await user.click(zoneButton(dialog));
    await user.click(screen.getByRole("option", { name: /^Kyiv/ }));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Edit report" })).toBeNull());
    expect(api.callsTo("PATCH", "/api/v1/reports/r1")).toHaveLength(0);
  });

  it("A stored old name, changed: Lisbon is sent", async () => {
    const api = setup({ reports: [stored] });
    api.on("PATCH", "/api/v1/reports/r1", { body: stored });
    const { user } = renderApp(api, { hash: "#/alerts/reports" });
    await user.click(await within(await screen.findByRole("table", { name: "Reports" })).findByRole("button", { name: "Monday KPIs" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit report" });
    await user.click(zoneButton(dialog));
    await user.type(screen.getByRole("combobox", { name: "Search time zones" }), "lisbon{Enter}");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect((await api.waitForCalls("PATCH", "/api/v1/reports/r1"))[0]!.body).toEqual({ timezone: "Europe/Lisbon" });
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

  it("Delete of a destination in use opens the 'is in use' variant straight away: the names, only Close (focused), no DELETE", async () => {
    const api = setup({ role: "admin", webhooks: [{ ...hook, usedBy: { alerts: 1, reports: 1 } }], alerts: [alert({ name: "Orders today below 100", webhookIds: ["w1"] }), alert({ id: "a2", name: "Unrelated" })], reports: [{ id: "r1", name: "Monday KPIs", webhookIds: ["w1"] }] });
    const { user } = renderApp(api, { hash: "#/settings/webhooks" });
    await user.click(await screen.findByRole("button", { name: "Actions for Ops channel" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    const d = await screen.findByRole("alertdialog", { name: "“Ops channel” is in use" });
    expect(d.textContent).toContain("Remove it from these alerts and reports first: Orders today below 100, Monday KPIs.");
    expect(d.querySelectorAll(".dialog-text > p")).toHaveLength(1);
    expect([...d.querySelectorAll("strong")].map((e) => e.textContent)).toEqual(["Orders today below 100", "Monday KPIs"]);
    expect(within(d).getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent)).not.toContain("Delete webhook");
    expect(document.activeElement?.textContent).toBe("Close");
    expect(d.textContent).not.toContain("This can’t be undone.");
    expect(api.calls.some((c) => c.method === "DELETE")).toBe(false);
  });

  it("an unused destination: Delete with her text; Rename is 'Rename webhook' with Save; webhooks off by role", async () => {
    const api = setup({ role: "admin", webhooks: [{ ...hook, usedBy: { alerts: 0, reports: 0 } }] });
    const { user } = renderApp(api, { hash: "#/settings/webhooks" });
    await user.click(await screen.findByRole("button", { name: "Actions for Ops channel" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    const d = await screen.findByRole("alertdialog", { name: "Delete “Ops channel”?" });
    expect(d.textContent).toContain("Paneloom stops sending to hooks.example.test. This can’t be undone.");
    await user.click(within(d).getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Actions for Ops channel" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const r = await screen.findByRole("alertdialog", { name: "Rename webhook" });
    expect(within(r).getByRole("button", { name: "Save" })).toBeTruthy();
    expect(document.activeElement).toBe(within(r).getByLabelText("Name"));
  });

  it("webhooks off: the Notice by role, and the line names no host", async () => {
    const off = { ...JOBS, webhooks: { available: false, allowedHosts: [] } };
    const a = renderApp(setup({ role: "admin", jobs: off }), { hash: "#/settings/webhooks" });
    expect(await screen.findByText("Webhooks are off on this server")).toBeTruthy();
    expect(screen.getByText("To turn them on, set WEBHOOK_ALLOWED_HOSTS on the server and restart it.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add webhook" })).toBeNull();
    expect(screen.getByText("Alerts and reports can post to webhook addresses. Each request is signed with the destination's secret.")).toBeTruthy();
    a.unmount();
    renderApp(setup({ jobs: off }), { hash: "#/settings/webhooks" });
    expect(await screen.findByText("Webhooks are off on this server")).toBeTruthy();
    expect(screen.getByText("Ask an admin to turn them on.")).toBeTruthy();
  });

  it("no webhooks yet: the empty state names the hosts and holds the one Add webhook; the tab bar has none; an editor has no button", async () => {
    renderApp(setup({ role: "admin" }), { hash: "#/settings/webhooks" });
    expect(await screen.findByRole("heading", { name: "No webhooks yet" })).toBeTruthy();
    expect(screen.getByText("Alerts and reports can post to a webhook. Only these hosts are allowed on this server: hooks.example.test.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Add webhook" })).toHaveLength(1);
    expect(document.querySelector(".pl-tabs__action")).toBeNull();
  });

  it("no webhooks yet, as an editor: the same without the button", async () => {
    renderApp(setup({}), { hash: "#/settings/webhooks" });
    expect(await screen.findByRole("heading", { name: "No webhooks yet" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add webhook" })).toBeNull();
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
    expect(await within(dialog).findByText("Only these hosts are allowed on this server: hooks.example.test.")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Add webhook" }));
    const secret = await screen.findByRole("dialog", { name: "Webhook added" });
    expect(within(secret).getByText("whsec-test-only")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Webhook added" })).toBeTruthy();
    await user.click(within(secret).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Webhook added" })).toBeNull());
  });
});
