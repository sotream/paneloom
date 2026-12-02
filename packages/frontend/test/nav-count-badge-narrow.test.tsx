import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { viewport } from "./canvas-helpers.js";

beforeEach(() => viewport(1440));
afterEach(() => window.localStorage.clear());

const REC = { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: D };
const JOBS = { email: { available: true, allowedDomains: [] }, webhooks: { available: true, allowedHosts: [] }, minPeriodMinutes: 5 };

/** `triggered` alerts and one in error (`error` alerts), and `reports` reports in error: the attention count is their sum. */
function setup(role: string, { triggered = 0, error = 0, reports = 0 } = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role, label: "Ada" } } });
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/dashboards", { body: { dashboards: [{ ...REC, level: "edit", layout: [], widgetCount: 4 }] } });
  api.on("GET", "/api/v1/alerts", (call) => {
    const state = call.query.get("state");
    if (state === null) return { body: { alerts: [], next: null } };
    return { body: { alerts: Array.from({ length: state === "triggered" ? triggered : error }, (_, i) => ({ id: `a${state}${i}` })), next: null } };
  });
  api.on("GET", "/api/v1/reports", (call) => ({ body: { reports: Array.from({ length: call.query.get("state") === "error" ? reports : 0 }, (_, i) => ({ id: `r${i}` })), next: null } }));
  api.on("GET", "/api/v1/webhooks", { body: { webhooks: [] } });
  api.on("GET", "/api/v1/settings", { body: { includeSamples: false, redactColumns: [], categoryValues: false, qualitySignals: true, model: { provider: "ollama", location: "local", target: "x", categories: {}, allowRemote: false, model: "m" }, jobs: JOBS } });
  return api;
}

describe("the Menu button below 640 px (nav-count-badge-narrow)", () => {
  it("with attention 3 it has the dot and the name 'Menu, 3 need attention'; the open menu's Alerts item keeps its badge", async () => {
    viewport(639);
    const { user } = renderApp(setup("editor", { triggered: 2, error: 1, reports: 0 }), { hash: "#/dashboards/d1" });
    const menu = await screen.findByRole("button", { name: "Menu, 3 need attention" });
    expect(menu.querySelector(".pl-appnav__dot")?.getAttribute("aria-hidden")).toBe("true");
    await user.click(menu);
    expect(await screen.findByRole("link", { name: "Monitoring, 3 need attention" })).toBeTruthy();
  });

  it("with one attention item the name is 'Menu, 1 needs attention'", async () => {
    viewport(639);
    renderApp(setup("editor", { triggered: 1 }), { hash: "#/dashboards/d1" });
    expect(await screen.findByRole("button", { name: "Menu, 1 needs attention" })).toBeTruthy();
  });

  it("with no attention it is named 'Menu' and has no dot", async () => {
    viewport(639);
    renderApp(setup("editor"), { hash: "#/dashboards/d1" });
    const menu = await screen.findByRole("button", { name: "Menu" });
    expect(menu.querySelector(".pl-appnav__dot")).toBeNull();
  });

  it("a viewer is named 'Menu' and has no dot, and makes no count request", async () => {
    viewport(639);
    const api = setup("viewer", { triggered: 2 });
    renderApp(api, { hash: "#/dashboards/d1" });
    const menu = await screen.findByRole("button", { name: "Menu" });
    expect(menu.querySelector(".pl-appnav__dot")).toBeNull();
    expect(api.callsTo("GET", "/api/v1/alerts")).toHaveLength(0);
  });
});

describe("New dashboard between 640 and 719 px (nav-count-badge-narrow)", () => {
  it.each([640, 680, 719])("at %i px it is the icon alone, named 'New dashboard'", async (width) => {
    viewport(width);
    renderApp(setup("editor"), { hash: "#/dashboards/d1" });
    const link = await screen.findByRole("link", { name: "New dashboard" });
    expect(link.textContent).toBe("");
    expect(link.querySelector("svg")).not.toBeNull();
    expect(screen.getAllByRole("link", { name: "New dashboard" })).toHaveLength(1);
  });

  it("from 720 px it has its text", async () => {
    viewport(720);
    renderApp(setup("editor"), { hash: "#/dashboards/d1" });
    const link = await screen.findByRole("link", { name: "New dashboard" });
    expect(link.textContent).toBe("New dashboard");
  });
});
