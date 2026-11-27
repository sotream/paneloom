import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { viewport } from "./canvas-helpers.js";
import { needLabel } from "../src/attention.js";

beforeEach(() => viewport(1440));
afterEach(() => window.localStorage.clear());

const REC = { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: D };
const JOBS = { email: { available: true, allowedDomains: [] }, webhooks: { available: true, allowedHosts: [] }, minPeriodMinutes: 5 };

/** Two triggered alerts and one in error, one report in error: the filtered reads answer these; the unfiltered list pages are empty. */
function setup(role: string) {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role, label: "Ada" } } });
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/dashboards", { body: { dashboards: [{ ...REC, level: "edit", layout: [], widgetCount: 4 }] } });
  api.on("GET", "/api/v1/alerts", (call) => {
    const state = call.query.get("state");
    if (state === null) return { body: { alerts: [], next: null } };
    return { body: { alerts: state === "triggered" ? [{ id: "a1" }, { id: "a2" }] : [{ id: "a3" }], next: null } };
  });
  api.on("GET", "/api/v1/reports", (call) => ({ body: { reports: call.query.get("state") === "error" ? [{ id: "r1" }] : [], next: null } }));
  api.on("GET", "/api/v1/webhooks", { body: { webhooks: [] } });
  api.on("GET", "/api/v1/settings", { body: { includeSamples: false, redactColumns: [], categoryValues: false, qualitySignals: true, model: { provider: "ollama", location: "local", target: "x", categories: {}, allowRemote: false, model: "m" }, jobs: JOBS } });
  return api;
}

describe("the attention counts (nav-count-badge)", () => {
  it("the label is '1 needs attention' or '<n> need attention'", () => {
    expect(needLabel(1)).toBe("1 needs attention");
    expect(needLabel(4)).toBe("4 need attention");
  });

  it("an editor sees the nav count (alerts plus reports) and the tabs' counts, reads each with enabled=true and limit=100", async () => {
    const api = setup("editor");
    renderApp(api, { hash: "#/alerts" });
    expect(await screen.findByRole("link", { name: "Monitoring, 4 need attention" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Alerts, 3 need attention" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Reports, 1 needs attention" })).toBeTruthy();
    const states = api.callsTo("GET", "/api/v1/alerts").map((c) => c.query.get("state")).filter(Boolean);
    expect(states.sort()).toEqual(["error", "triggered"]);
    for (const c of api.callsTo("GET", "/api/v1/alerts").filter((c) => c.query.has("state"))) expect([c.query.get("enabled"), c.query.get("limit")]).toEqual(["true", "100"]);
  });

  it("a viewer has no Alerts item and makes no request for the counts", async () => {
    const api = setup("viewer");
    renderApp(api, { hash: "#/dashboards/d1" });
    await screen.findAllByRole("link", { name: "Dashboards" });
    expect(screen.queryByRole("link", { name: /^Monitoring/ })).toBeNull();
    expect(api.callsTo("GET", "/api/v1/alerts")).toHaveLength(0);
    expect(api.callsTo("GET", "/api/v1/reports")).toHaveLength(0);
  });
});
