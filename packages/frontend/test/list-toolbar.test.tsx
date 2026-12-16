import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC } from "./helpers.js";
import { viewport } from "./canvas-helpers.js";
import { alertsCount, destinationsCount, reportsCount, sourcesCount, tokensCount } from "../src/job-counts.js";

beforeEach(() => viewport(1440));

const READ = (f: string) => readFileSync(resolve(import.meta.dirname, "../src", f), "utf8");

describe("The counts of a toolbar row (app-navigation 'Counts and narrow toolbar rows')", () => {
  it("say one in the singular and leave a part of zero out", () => {
    expect(reportsCount(1)).toBe("1 report");
    expect(reportsCount(3)).toBe("3 reports");
    expect(destinationsCount(1)).toBe("1 destination");
    expect(destinationsCount(2)).toBe("2 destinations");
    expect(sourcesCount(1)).toBe("1 source");
    expect(alertsCount(5, 1, 1)).toBe("5 alerts · 1 triggered · 1 failing");
    expect(alertsCount(1, 0, 0)).toBe("1 alert");
    expect(alertsCount(2, 0, 2)).toBe("2 alerts · 2 failing");
    expect(tokensCount(5, 3)).toBe("5 tokens · 3 active");
    expect(tokensCount(1, 0)).toBe("1 token");
  });
});

const REPORT = { id: "r1", name: "Daily ops", enabled: true, disabledReason: null, dashboardId: "d1", widgetIds: null, schedule: { frequency: "daily", time: "08:00" }, timezone: "UTC", recipients: ["a@x.test"], webhookIds: [], state: "ok", stateSince: "", lastErrorClass: null, nextRunAt: null, warnings: [] };
const JOBS = { email: { available: true, allowedDomains: [] }, webhooks: { available: true, allowedHosts: ["hooks.example.test"] }, minPeriodMinutes: 5 };

function api(role: string, o: { reports?: unknown[]; webhooks?: unknown[]; sources?: unknown[] } = {}) {
  const a = fakeApi();
  a.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role, label: "Ada" } } });
  a.on("GET", "/api/v1/sources", { body: { sources: o.sources ?? [SRC] } });
  a.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
  a.on("GET", "/api/v1/alerts", { body: { alerts: [], next: null } });
  a.on("GET", "/api/v1/reports", { body: { reports: o.reports ?? [], next: null } });
  a.on("GET", "/api/v1/webhooks", { body: { webhooks: o.webhooks ?? [] } });
  a.on("GET", "/api/v1/settings", { body: { includeSamples: false, redactColumns: [], categoryValues: false, qualitySignals: true, model: { provider: "ollama", location: "local", target: "x", categories: {}, allowRemote: false, model: "m" }, jobs: JOBS } });
  return a;
}

/** The text of each item of the toolbar row, in order. */
const row = () => [...document.querySelector(".screen-toolbar")!.children].map((c) => c.textContent);

describe("The toolbar row of a list page (app-navigation 'The toolbar row of a list page')", () => {
  it("Reports: New report first, then the count, outside the tab bar", async () => {
    renderApp(api("editor", { reports: [REPORT] }), { hash: "#/alerts/reports" });
    await screen.findByText("Daily ops");
    expect(row()).toEqual(["New report", "1 report"]);
    expect(screen.getAllByRole("button", { name: "New report" })).toHaveLength(1);
    expect(document.querySelector(".pl-tabs__bar")!.querySelector("button:not([role=tab])")).toBeNull();
  });

  it("an empty Reports tab has no toolbar row and the one New report is in the empty state", async () => {
    renderApp(api("editor"), { hash: "#/alerts/reports" });
    await screen.findByRole("heading", { name: "No reports yet" });
    expect(document.querySelector(".screen-toolbar")).toBeNull();
    expect(screen.getAllByRole("button", { name: "New report" })).toHaveLength(1);
  });

  it("Webhooks: Add webhook for an admin, then the count; the count alone for an editor; no row when empty", async () => {
    const hook = { id: "w1", name: "Ops", host: "hooks.example.test", usedBy: { alerts: 0, reports: 0 }, secretSetAt: "2026-11-01T00:00:00.000Z", previousSecretUntil: null };
    const { unmount } = renderApp(api("admin", { webhooks: [hook] }), { hash: "#/settings/webhooks" });
    await screen.findByText("Ops");
    expect(row()).toEqual(["Add webhook", "1 destination"]);
    unmount();
    renderApp(api("editor", { webhooks: [hook] }), { hash: "#/settings/webhooks" });
    await screen.findByText("Ops");
    expect(row()).toEqual(["1 destination"]);
  });

  it("Webhooks empty: no toolbar row, and Add webhook only in the empty state", async () => {
    renderApp(api("admin"), { hash: "#/settings/webhooks" });
    const empty = await screen.findByText("No webhooks yet");
    expect(document.querySelector(".screen-toolbar")).toBeNull();
    expect(within(empty.closest(".pl-empty") as HTMLElement).getAllByRole("button", { name: "Add webhook" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Add webhook" })).toHaveLength(1);
  });

  it("Sources: Add source then the count for an admin; the count alone for an editor", async () => {
    const { unmount } = renderApp(api("admin", { sources: [SRC, { ...SRC, id: "s2", name: "Shop" }] }), { hash: "#/sources" });
    await screen.findByRole("link", { name: "View data of Shop" });
    expect(row()).toEqual(["Add source", "2 sources"]);
    unmount();
    renderApp(api("editor", { sources: [SRC] }), { hash: "#/sources" });
    await screen.findByRole("link", { name: `View data of ${SRC.name}` });
    expect(row()).toEqual(["1 source"]);
  });
});

describe("No negative bleed (app-navigation 'All text sits on one line')", () => {
  it("no screen stylesheet gives a table, a list, a tab or a heading a -12px (space-3) negative margin", () => {
    const css = READ("ui/ui.css");
    expect(css).not.toMatch(/calc\(-1 \* var\(--space-3\)\)|-12px/);
    expect(css).not.toContain(".screen--tabbed .settings-list");
  });

  it("the tab bar takes no action and the screens do not pass one", () => {
    for (const f of ["screens/Alerts.tsx", "screens/Settings.tsx"]) expect(READ(f)).not.toMatch(/TabAction|action:\s*</);
    expect(READ("ui/index.tsx")).not.toContain("focusTabAction");
  });
});

describe("Narrow toolbar rows (app-navigation 'Counts and narrow toolbar rows')", () => {
  it("below 640 px the count takes its own line under the action", () => {
    expect(READ("ui/ui.css")).toMatch(/max-width: 639px\) \{[^}]*\.screen-toolbar > \.screen-count \{ flex: 1 1 100%; \}/);
  });
});
