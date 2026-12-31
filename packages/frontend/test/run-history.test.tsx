import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { RUN, viewport } from "./canvas-helpers.js";
import type { AlertView, ReportView, RunDelivery, RunView } from "../src/api.js";
import {
  RUNS_KEPT, alertSummary, channelStatus, dayHeading, deliveryLines, foldRuns, intervalWords, mergeRuns, noRunsText, reportSummary, runChange, runChannels, runNote, runStatus, runValue, runsCaption,
} from "../src/job-texts.js";

beforeEach(() => viewport(1440));
afterEach(() => window.localStorage.clear());

const KYIV = "Europe/Kyiv";
const NOW = Date.parse("2026-11-27T12:00:00.000Z");
const display = { format: "percent", decimals: null, unit: null, currency: null } as const;
const alert = (o: Record<string, unknown> = {}) =>
  ({
    id: "a1", name: "Refund rate high", enabled: true, disabledReason: null, dashboardId: "d1", widgetId: "leads-total", condition: { operator: "gt", threshold: 0.03 }, schedule: { everyMinutes: 15 },
    forChecks: 1, cooldownMinutes: 60, renotifyMinutes: 60, onNoData: "error", recipients: ["ops@example.test"], webhookIds: ["w1"], state: "triggered", stateSince: "2026-11-27T09:12:00.000Z",
    lastCheckedAt: "2026-11-27T09:12:00.000Z", lastValue: 0.044, lastErrorClass: null, nextRunAt: "2026-11-27T10:15:00.000Z", createdAt: "", updatedAt: "", warnings: [], dashboardTitle: "Shop sales",
    widget: { title: "Refund rate", component: "KpiCard", display }, ...o,
  }) as unknown as AlertView;
const report = (o: Record<string, unknown> = {}) =>
  ({
    id: "r1", name: "Morning KPIs", enabled: true, disabledReason: null, dashboardId: "d1", widgetIds: null, schedule: { frequency: "daily", time: "07:00" }, timezone: KYIV, recipients: ["a@example.test", "b@example.test"],
    webhookIds: ["w1"], state: "error", stateSince: "", lastRunAt: null, lastStatus: null, lastErrorClass: null, nextRunAt: "2026-11-28T05:00:00.000Z", createdAt: "", updatedAt: "", warnings: [],
    dashboardTitle: "Shop sales", cards: 4, misfireGraceMinutes: 360, lastRun: { status: "error", scheduledFor: "2026-11-27T05:00:00.000Z", finishedAt: "2026-11-27T05:00:10.000Z", cards: null, skipReason: null }, ...o,
  }) as unknown as ReportView;
const names = new Map([["w1", "Ops channel"]]);
const dl = (o: Partial<RunDelivery> = {}): RunDelivery => ({ id: "x", channel: "email", target: null, event: "alert.triggered", status: "sent", attempts: 1, errorClass: null, httpStatus: null, sentAt: "2026-11-27T09:12:05.000Z", ...o });
const hook = (o: Partial<RunDelivery> = {}) => dl({ channel: "webhook", target: "w1", ...o });
let n = 0;
const run = (o: Partial<RunView> = {}): RunView => ({
  id: `r${++n}`, scheduledFor: "2026-11-27T09:12:00.000Z", startedAt: "2026-11-27T09:12:04.000Z", finishedAt: "2026-11-27T09:12:05.000Z", trigger: "scheduled", status: "ok", attempts: 1, errorClass: null,
  dashboardVersion: 7, value: 0.042, conditionMet: true, stateBefore: "ok", stateAfter: "triggered", suppressed: false, deliveries: [], ...o,
});
const gt = { condition: { operator: "gt", threshold: 0.03 } } as const;

describe("run texts", () => {
  it("RUNS_KEPT mirrors the backend constant", () => {
    const src = readFileSync(resolve(import.meta.dirname, "../../backend/src/jobs/runs.ts"), "utf8");
    expect(Number(/export const RUNS_KEPT = (\d+)/.exec(src)![1])).toBe(RUNS_KEPT);
    expect(runsCaption("alert")).toBe("Paneloom keeps the last 100 runs of each alert.");
    expect(runsCaption("report")).toBe("Paneloom keeps the last 100 runs of each report.");
  });

  it("days follow the viewer's zone: 23:30 UTC yesterday and 08:00 UTC today are both Today in Kyiv", () => {
    expect(dayHeading("2026-11-26T23:30:00.000Z", NOW, KYIV)).toBe("Today");
    expect(dayHeading("2026-11-27T08:00:00.000Z", NOW, KYIV)).toBe("Today");
    expect(dayHeading("2026-11-26T08:00:00.000Z", NOW, KYIV)).toBe("Yesterday");
    expect(dayHeading("2026-11-24T08:00:00.000Z", NOW, KYIV)).toBe("24 Nov");
  });

  it("Yesterday is the calendar day before, also across a 23-hour DST day", () => {
    // New York, 8 March 2026 had 23 hours: 24 hours before 9 March 00:10 is still 7 March
    expect(dayHeading("2026-03-08T16:00:00.000Z", Date.parse("2026-03-09T04:10:00.000Z"), "America/New_York")).toBe("Yesterday");
    expect(dayHeading("2026-03-07T16:00:00.000Z", Date.parse("2026-03-09T04:10:00.000Z"), "America/New_York")).toBe("7 Mar");
  });

  it("an error run shows Error even when stateAfter is ok", () => {
    expect(runStatus(run({ status: "error", stateAfter: "ok" }), "alert")).toEqual({ state: "error" });
  });

  it("status: a tag for manual, skipped, no data and partial; else the state; the change in words", () => {
    expect(runStatus(run({ trigger: "manual" }), "alert")).toEqual({ tag: "Run now" });
    expect(runStatus(run({ status: "skipped" }), "report")).toEqual({ tag: "Skipped" });
    expect(runStatus(run({ status: "no_data" }), "alert")).toEqual({ tag: "No data" });
    expect(runStatus(run({ status: "partial" }), "report")).toEqual({ tag: "Partial" });
    expect(runStatus(run(), "alert")).toEqual({ state: "triggered" });
    expect(runStatus(run({ status: "error" }), "report")).toEqual({ state: "error" });
    expect(runStatus(run(), "report")).toEqual({ state: "ok" });
    expect(runChange(run())).toBe("OK → Triggered");
    expect(runChange(run({ stateAfter: "ok" }))).toBeUndefined();
  });

  it("the value line: above, still above, back under; under for < and ≤; the sign for = and ≠; the value alone; Couldn't check", () => {
    const line = (o: Partial<RunView>, c: object = gt) => runValue(run(o), "alert", c as never, display);
    expect(line({})).toBe("4.2% · above 3%");
    expect(line({ value: 0.044, stateBefore: "triggered" })).toBe("4.4% · still above 3%");
    expect(line({ value: 0.027, conditionMet: false, stateBefore: "triggered", stateAfter: "ok" })).toBe("2.7% · back under 3%");
    expect(line({ value: 0.02 }, { condition: { operator: "lt", threshold: 0.03 } })).toBe("2% · under 3%");
    expect(line({ value: 0.04, conditionMet: false, stateBefore: "triggered" }, { condition: { operator: "lte", threshold: 0.03 } })).toBe("4% · back above 3%");
    expect(runValue(run({ value: 100 }), "alert", { condition: { operator: "eq", threshold: 100 } }, undefined)).toBe("100 · = 100");
    expect(runValue(run({ value: 100, stateBefore: "triggered" }), "alert", { condition: { operator: "neq", threshold: 100 } }, undefined)).toBe("100 · still ≠ 100");
    expect(line({ value: 0.02, conditionMet: false, stateBefore: "ok", stateAfter: "ok" })).toBe("2%");
    expect(line({ status: "error", value: null })).toBe("Couldn't check");
  });

  it("a report's value line counts the cards", () => {
    const items = (s: string[]) => s.map((status, i) => ({ title: `c${i}`, status: status as "ok", formatted: "1" }));
    expect(runValue(run({ items: items(["ok", "ok", "ok", "no_data", "unavailable"]) }), "report")).toBe("4 of 5 cards");
    expect(runValue(run({ status: "error" }), "report")).toBe("No card could be read");
    expect(runValue(run({ status: "skipped" }), "report")).toBe("Not sent");
  });

  it("the note: a trigger that was sent, a failed webhook, pending, a reminder, an error, Run now, quiet time", () => {
    const ctx = { names, renotifyMinutes: 60 };
    expect(runNote(run({ deliveries: [dl(), hook()] }), ctx)).toBe("Sent to 1 address and Ops channel");
    expect(runNote(run({ deliveries: [dl(), hook({ status: "failed", errorClass: "5xx" })] }), ctx)).toBe("Sent to 1 address. Ops channel failed");
    expect(runNote(run({ deliveries: [dl({ status: "pending" }), hook()] }), ctx)).toBe("Sending to 1 address");
    expect(runNote(run({ deliveries: [hook({ target: "gone" })] }), ctx)).toBe("Sent to a deleted webhook");
    expect(runNote(run({ deliveries: [hook({ status: "dropped", target: "gone", errorClass: "destination_gone" })] }), ctx)).toBe("a deleted webhook failed");
    expect(runNote(run({ deliveries: [dl({ event: "alert.still_triggered" })] }), ctx)).toBe("Reminder sent: triggered for over an hour");
    expect(runNote(run({ status: "error", errorClass: "source_unreachable", attempts: 3, deliveries: [] }), ctx)).toBe("Source unreachable · 3 tries. Nothing was sent.");
    expect(runNote(run({ status: "error", errorClass: "source_unreachable", attempts: 1 }), ctx)).toBe("Source unreachable · 1 try. Nothing was sent.");
    expect(runNote(run({ trigger: "manual" }), ctx)).toBe("Run now: the state was kept, nothing sent");
    expect(runNote(run({ suppressed: true, conditionMet: true, stateBefore: "triggered" }), ctx)).toBe("Not sent: quiet time");
    expect(runNote(run({ stateAfter: "ok" }), ctx)).toBeUndefined();
  });

  it("a skipped report names the grace of the server, in hours or minutes", () => {
    const r = run({ status: "skipped", scheduledFor: "2026-11-27T07:00:00.000Z" });
    expect(runNote(r, { names, graceMinutes: 360 })).toBe("Paneloom was down at 07:00 and came back more than 6 hours later, so this one was not sent");
    expect(runNote(r, { names, graceMinutes: 90 })).toContain("more than 90 minutes later");
    expect(runNote(r, { names, graceMinutes: 60 })).toContain("more than 1 hour later");
    expect(runNote(r, { names, graceMinutes: 0 })).toBe("Paneloom was down at 07:00 and came back later, so this one was not sent");
    expect(intervalWords(360)).toBe("6 hours");
    expect(intervalWords(1440)).toBe("a day");
  });

  it("icons: mail and webhook, each in error when a delivery failed", () => {
    expect(runChannels(run({ deliveries: [dl(), hook()] }))).toEqual([{ kind: "mail", failed: false }, { kind: "webhook", failed: false }]);
    expect(runChannels(run({ deliveries: [dl(), hook({ status: "blocked" })] }))).toEqual([{ kind: "mail", failed: false }, { kind: "webhook", failed: true }]);
    expect(runChannels(run())).toEqual([]);
  });

  it("details: email once, a webhook by name with the receiver's answer, no address or URL", () => {
    const lines = deliveryLines([dl(), hook()], { names, zone: "UTC" });
    expect(lines).toEqual([{ label: "Email", text: "Sent to 1 address at 09:12", error: false }, { label: "Ops channel", text: "Sent", error: false }]);
    expect(deliveryLines([hook({ status: "failed", attempts: 3, errorClass: "5xx", httpStatus: 502 })], { names })).toEqual([{ label: "Ops channel", text: "Failed after 3 tries: the server answered 502", error: true }]);
    expect(deliveryLines([hook({ status: "failed", attempts: 3, errorClass: "timeout" })], { names })).toEqual([{ label: "Ops channel", text: "Failed after 3 tries: the receiver didn't answer in time", error: true }]);
    expect(deliveryLines([hook({ status: "failed", attempts: 1, errorClass: "network" })], { names })[0]!.text).toBe("Failed after 1 try: couldn't reach the receiver");
  });

  it("channelStatus handles dropped and pending", () => {
    expect(channelStatus({ channel: "webhook", status: "pending", class: "5xx" }, undefined, "")).toBe("Sending");
    expect(channelStatus({ channel: "webhook", status: "dropped", class: "destination_gone" }, undefined, "")).toBe("Not sent: this webhook was deleted");
    expect(channelStatus({ channel: "email", status: "dropped", class: "recipient_removed" }, undefined, "")).toBe("Not sent: the address was removed");
    expect(channelStatus({ channel: "email", status: "dropped", class: "whatever" }, undefined, "")).toBe("Not sent");
  });

  const quiet = (hhmm: string, o: Partial<RunView> = {}) => run({ scheduledFor: `2026-11-27T${hhmm}:00.000Z`, conditionMet: false, value: 0.01, stateBefore: "ok", stateAfter: "ok", ...o });
  it("twelve quiet checks fold into one line; a change breaks the group; quiet time and still triggered have their words", () => {
    const twelve = Array.from({ length: 12 }, (_, i) => quiet(`${String(8 - Math.floor((i * 15 + 45) / 60) + 0).padStart(2, "0")}:00`)).map((r, i) => ({ ...r, scheduledFor: new Date(Date.parse("2026-11-27T08:45:00.000Z") - i * 15 * 60_000).toISOString() }));
    const e = foldRuns(twelve, "alert", "UTC");
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ type: "group", line: "12 checks until 08:45 · OK, nothing sent" });
    const mixed = [quiet("10:00"), quiet("09:45"), run({ scheduledFor: "2026-11-27T09:30:00.000Z" }), quiet("09:15"), quiet("09:00"), quiet("08:45")];
    expect(foldRuns(mixed, "alert", "UTC").map((x) => x.type)).toEqual(["group", "run", "group"]);
    const held = [1, 2, 3].map((i) => quiet(`10:${String(60 - i * 15).padStart(2, "0")}`, { stateBefore: "triggered", stateAfter: "triggered", conditionMet: true, suppressed: true }));
    expect(foldRuns(held, "alert", "UTC")[0]).toMatchObject({ line: "3 checks until 10:45 · still triggered, quiet time: nothing sent" });
    expect(foldRuns(held.map((r) => ({ ...r, suppressed: false })), "alert", "UTC")[0]).toMatchObject({ line: "3 checks until 10:45 · still triggered, nothing sent" });
    expect(foldRuns([quiet("10:00")], "alert", "UTC")[0]!.type).toBe("run");
    expect(foldRuns([quiet("10:00", { deliveries: [dl()] }), quiet("09:45")], "alert", "UTC").map((x) => x.type)).toEqual(["run", "run"]);
    expect(foldRuns([quiet("10:00", { trigger: "manual" }), quiet("09:45")], "alert", "UTC").map((x) => x.type)).toEqual(["run", "run"]);
  });

  it("a group does not cross midnight in the viewer's zone", () => {
    const rs = [quiet("22:30"), quiet("22:15"), quiet("21:45"), quiet("21:30")]; // Kyiv (UTC+2): 00:30 and 00:15 today, 23:45 and 23:30 yesterday
    const e = foldRuns(rs, "alert", KYIV);
    expect(e.map((x) => (x.type === "group" ? x.runs.length : 1))).toEqual([2, 2]);
  });

  it("older pages are merged without a run seen twice", () => {
    const a = run({ id: "1" });
    expect(mergeRuns([a, run({ id: "2" })], [run({ id: "2" }), run({ id: "3" })]).map((r) => r.id)).toEqual(["1", "2", "3"]);
  });

  it("the summary of an alert and of a report", () => {
    expect(alertSummary(alert(), "Refund rate", names, "UTC", NOW)).toEqual({
      state: "triggered", since: "since 09:12 · last value 4.4%", rule: "Refund rate > 3% · checked every 15 min · sends to 1 address and Ops channel",
    });
    expect(reportSummary(report(), names, NOW)).toEqual({ state: "error", last: "failed today at 07:00", rule: "Every day at 07:00, Europe/Kyiv · sends to 2 addresses and Ops channel" });
    expect(reportSummary(report({ lastRun: null }), names, NOW).last).toBe("Not sent yet");
  });

  it("no run yet", () => {
    expect(noRunsText("alert", "2026-11-27T10:15:00.000Z", "UTC")).toBe("Not checked yet. The first check is at 10:15.");
    expect(noRunsText("report", "2026-12-01T08:30:00.000Z", "UTC", Date.parse("2026-12-06T10:00:00Z"))).toBe("Not sent yet. The first report goes on Tue, 1 Dec at 08:30.");
    expect(noRunsText("alert", null)).toBe("Not checked yet.");
  });
});

const JOBS = { email: { available: true, allowedDomains: [] }, webhooks: { available: true, allowedHosts: ["hooks.example.test"] }, minPeriodMinutes: 5 };
const REC = { id: "d1", sourceId: "s1", title: "Shop sales", version: 3, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: D };
function setup(o: { alerts?: unknown[]; reports?: unknown[] } = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: "editor", label: "Ada" } } });
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/dashboards", { body: { dashboards: [{ ...REC, level: "edit", layout: [], widgetCount: 4 }] } });
  api.on("GET", "/api/v1/dashboards/d1", { body: REC });
  api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 3, messages: [] } });
  for (const id of Object.keys(RUN)) api.on("POST", `/api/v1/dashboards/d1/widgets/${id}/run`, { body: RUN[id] });
  api.on("GET", "/api/v1/alerts", { body: { alerts: o.alerts ?? [alert()], next: null } });
  api.on("GET", "/api/v1/reports", { body: { reports: o.reports ?? [report()], next: null } });
  api.on("GET", "/api/v1/webhooks", { body: { webhooks: [{ id: "w1", name: "Ops channel", host: "hooks.example.test", port: 443, secretRotatedAt: null, previousSecretUntil: null, createdAt: "" }] } });
  api.on("GET", "/api/v1/settings", { body: { includeSamples: false, redactColumns: [], categoryValues: false, qualitySignals: true, model: { provider: "ollama", location: "local", target: "x", categories: {}, allowRemote: false, model: "m" }, jobs: JOBS } });
  return api;
}
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const many = (count: number): RunView[] => Array.from({ length: count }, (_, i) => run({ id: `m${i}`, scheduledFor: ago(i * 60), conditionMet: true, stateBefore: "triggered", stateAfter: "triggered", deliveries: [dl()] }));

describe("the run history panel", () => {
  it("the alert menu: Run now, Send test, Run history, Pause, Delete alert; opening reads only (GET)", async () => {
    const api = setup();
    api.on("GET", "/api/v1/alerts/a1/runs", { body: { runs: [run({ deliveries: [dl(), hook()] })], next: null } });
    const { user } = renderApp(api, { hash: "#/alerts" });
    await user.click(await screen.findByRole("button", { name: "Actions for Refund rate high" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Run now", "Send test", "Run history", "Pause", "Delete alert"]);
    expect(api.callsTo("GET", "/api/v1/alerts/a1/runs")).toHaveLength(0);
    await user.click(screen.getByRole("menuitem", { name: "Run history" }));
    const panel = await screen.findByRole("dialog", { name: "Refund rate high" });
    await within(panel).findByText("Sent to 1 address and Ops channel");
    const calls = api.callsTo("GET", "/api/v1/alerts/a1/runs");
    expect(calls[0]!.query.get("limit")).toBe("50");
    expect(api.calls.filter((c) => c.path.includes("/runs") && c.method !== "GET")).toEqual([]);
    expect(within(panel).getByText("Run history · Shop sales · Refund rate")).toBeTruthy();
    expect(within(panel).getByText("Refund rate > 3% · checked every 15 min · sends to 1 address and Ops channel")).toBeTruthy();
    expect(within(panel).getByText("4.2% · above 3%")).toBeTruthy();
    expect(within(panel).getByText("OK → Triggered")).toBeTruthy();
    expect(within(panel).getByText("Paneloom keeps the last 100 runs of each alert.")).toBeTruthy();
    expect(screen.getByRole("row", { name: /Refund rate high/ }).getAttribute("data-selected")).toBe("true");
  });

  it("the report menu has Run history after Send test", async () => {
    const api = setup();
    api.on("GET", "/api/v1/reports/r1/runs", { body: { runs: [], next: null } });
    const { user } = renderApp(api, { hash: "#/alerts/reports" });
    await user.click(await screen.findByRole("button", { name: "Actions for Morning KPIs" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Preview email", "Send test", "Run history", "Pause", "Delete report"]);
    expect(screen.getAllByRole("menuitem").slice(0, 4).map((i) => i.querySelector("svg") !== null)).toEqual([true, true, true, true]);
    await user.click(screen.getByRole("menuitem", { name: "Run history" }));
    const panel = await screen.findByRole("dialog", { name: "Morning KPIs" });
    expect(within(panel).getByText("Run history · Shop sales · 4 cards")).toBeTruthy();
    expect(await within(panel).findByText(/^Not sent yet\. The first report goes on/)).toBeTruthy();
  });

  it("Escape closes it and focus returns to the row's ⋯ button; × closes it", async () => {
    const api = setup();
    api.on("GET", "/api/v1/alerts/a1/runs", { body: { runs: [run()], next: null } });
    const { user } = renderApp(api, { hash: "#/alerts" });
    await user.click(await screen.findByRole("button", { name: "Actions for Refund rate high" }));
    await user.click(screen.getByRole("menuitem", { name: "Run history" }));
    const panel = await screen.findByRole("dialog", { name: "Refund rate high" });
    await waitFor(() => expect(document.activeElement).toBe(panel));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Refund rate high" })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Actions for Refund rate high" })));
    expect(screen.getByRole("row", { name: /Refund rate high/ }).getAttribute("data-selected")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Actions for Refund rate high" }));
    await user.click(screen.getByRole("menuitem", { name: "Run history" }));
    await user.click(within(await screen.findByRole("dialog", { name: "Refund rate high" })).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("two jobs with one name: focus returns to the ⋯ button of the row that was opened, and the panel does not outlive its tab", async () => {
    const api = setup({ alerts: [alert(), alert({ id: "a2" })] });
    api.on("GET", "/api/v1/alerts/a2/runs", { body: { runs: [run()], next: null } });
    const { user } = renderApp(api, { hash: "#/alerts" });
    const buttons = await screen.findAllByRole("button", { name: "Actions for Refund rate high" });
    await user.click(buttons[1]!);
    await user.click(screen.getByRole("menuitem", { name: "Run history" }));
    await screen.findByRole("dialog", { name: "Refund rate high" });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole("button", { name: "Actions for Refund rate high" })[1]));
    await user.click(screen.getAllByRole("button", { name: "Actions for Refund rate high" })[0]!);
    await user.click(screen.getByRole("menuitem", { name: "Run history" }));
    await screen.findByRole("dialog", { name: "Refund rate high" });
    await user.click(screen.getByRole("tab", { name: /Reports/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("a failed read says so and Try again reads again", async () => {
    const api = setup();
    let fail = true;
    api.on("GET", "/api/v1/alerts/a1/runs", () => (fail ? { status: 500, body: { error: "internal" } } : { body: { runs: [run()], next: null } }));
    const { user } = renderApp(api, { hash: "#/alerts" });
    await user.click(await screen.findByRole("button", { name: "Actions for Refund rate high" }));
    await user.click(screen.getByRole("menuitem", { name: "Run history" }));
    const panel = await screen.findByRole("dialog", { name: "Refund rate high" });
    await within(panel).findByText("The run history could not be loaded.");
    fail = false;
    await user.click(within(panel).getByRole("button", { name: "Try again" }));
    await within(panel).findByText("4.2% · above 3%");
    expect(api.callsTo("GET", "/api/v1/alerts/a1/runs")).toHaveLength(2);
  });

  it("two pages: 50 and the button, then offset=50 adds the rest and the button goes; the caption stays", async () => {
    const api = setup();
    const all = many(80);
    api.on("GET", "/api/v1/alerts/a1/runs", (c) => {
      const off = Number(c.query.get("offset") ?? 0);
      return { body: { runs: all.slice(off, off + 50), next: off + 50 < all.length ? off + 50 : null } };
    });
    const { user } = renderApp(api, { hash: "#/alerts" });
    await user.click(await screen.findByRole("button", { name: "Actions for Refund rate high" }));
    await user.click(screen.getByRole("menuitem", { name: "Run history" }));
    const panel = await screen.findByRole("dialog", { name: "Refund rate high" });
    await within(panel).findByRole("button", { name: "Load older runs" });
    expect(within(panel).getAllByRole("button", { name: /^Details of/ })).toHaveLength(50);
    await user.click(within(panel).getByRole("button", { name: "Load older runs" }));
    await waitFor(() => expect(within(panel).getAllByRole("button", { name: /^Details of/ })).toHaveLength(80));
    expect(api.callsTo("GET", "/api/v1/alerts/a1/runs").map((c) => c.query.get("offset"))).toEqual([null, "50"]);
    expect(within(panel).queryByRole("button", { name: "Load older runs" })).toBeNull();
    expect(within(panel).getByText("Paneloom keeps the last 100 runs of each alert.")).toBeTruthy();
  });

  it("the chevron opens the details; a failed webhook says what the server answered; Open widget is a link target", async () => {
    const api = setup();
    api.on("GET", "/api/v1/alerts/a1/runs", { body: { runs: [run({ deliveries: [dl(), hook({ status: "failed", attempts: 3, errorClass: "5xx", httpStatus: 502 })] })], next: null } });
    const { user } = renderApp(api, { hash: "#/alerts" });
    await user.click(await screen.findByRole("button", { name: "Actions for Refund rate high" }));
    await user.click(screen.getByRole("menuitem", { name: "Run history" }));
    const panel = await screen.findByRole("dialog", { name: "Refund rate high" });
    expect(await within(panel).findByText("Sent to 1 address. Ops channel failed")).toBeTruthy();
    const b = within(panel).getByRole("button", { name: /^Details of/ });
    expect(b.getAttribute("aria-expanded")).toBe("false");
    await user.click(b);
    expect(b.getAttribute("aria-expanded")).toBe("true");
    expect(within(panel).getByText("Failed after 3 tries: the server answered 502")).toBeTruthy();
    expect(within(panel).getByText("Dashboard version")).toBeTruthy();
    expect(within(panel).getByRole("button", { name: "Open widget" })).toBeTruthy();
    expect(panel.textContent).not.toMatch(/ops@example|hooks\.example|https?:\/\//);
  });

  it("a job with no run shows its first check", async () => {
    const api = setup({ alerts: [alert({ nextRunAt: "2026-11-27T10:15:00.000Z" })] });
    api.on("GET", "/api/v1/alerts/a1/runs", { body: { runs: [], next: null } });
    const { user } = renderApp(api, { hash: "#/alerts" });
    await user.click(await screen.findByRole("button", { name: "Actions for Refund rate high" }));
    await user.click(screen.getByRole("menuitem", { name: "Run history" }));
    const panel = await screen.findByRole("dialog", { name: "Refund rate high" });
    expect(await within(panel).findByText("Not checked yet. The first check is at 10:15.")).toBeTruthy();
    expect(within(panel).queryByRole("button", { name: "Load older runs" })).toBeNull();
  });
});
