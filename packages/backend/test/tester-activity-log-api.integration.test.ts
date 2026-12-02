import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box API tests of settings-activity-log, audit-log "A rejected entry names its reason" and "An entry names its
 * widget", written by the tester from openspec/changes/settings-activity-log only. The upgrade from the fixture is
 * covered by the upgrade-<N>.integration.test.ts of the implementation (not repeated here).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let sourceId: string;
let dashId: string;
let version = 1;

const doc = (title: string, widgets = D.widgets as Any[]) => ({ ...D, title, widgets });
const run = (wid: string, id = dashId) => s.api("POST", `/api/v1/dashboards/${id}/widgets/${wid}/run`, {});
const runs = async (q = "") => (await s.api("GET", `/api/v1/runs?limit=200${q}`)).body.runs as Any[];
const forWidget = async (wid: string, id = dashId) => (await runs("&kind=run")).filter((e) => e.widgetId === wid && e.dashboardId === id);

beforeAll(async () => {
  await createFixtures();
  s = await startService({ SOURCE_QUERY_BUDGET: "5" });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  expect(src.status).toBe(201);
  sourceId = src.body.id;
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc("Shop sales") });
  expect(d.status, JSON.stringify(d.body)).toBe(201);
  dashId = d.body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

describe("An entry names its widget", () => {
  it("a widget that exists: widgetId and widgetTitle of the dashboard's current version", async () => {
    expect((await run("leads-total")).status).toBe(200);
    const e = (await forWidget("leads-total"))[0];
    expect(e).toMatchObject({ widgetId: "leads-total", widgetTitle: "Leads" });
  });

  it("the title follows the dashboard: a renamed widget reads with the new title", async () => {
    const renamed = (D.widgets as Any[]).map((w) => (w.id === "leads-total" ? { ...w, props: { ...w.props, title: "Leads this month" } } : w));
    const put = await s.api("PUT", `/api/v1/dashboards/${dashId}`, { baseVersion: version, dashboard: doc("Shop sales", renamed) });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    version = put.body.version ?? version + 1;
    const e = (await forWidget("leads-total"))[0];
    expect(e.widgetTitle).toBe("Leads this month");
  });

  it("a widget that is gone: the entry keeps widgetId and has no widgetTitle key", async () => {
    expect((await run("leads-by-stage")).status).toBe(200);
    const kept = (D.widgets as Any[]).filter((w) => w.id !== "leads-by-stage");
    const put = await s.api("PUT", `/api/v1/dashboards/${dashId}`, { baseVersion: version, dashboard: doc("Shop sales", kept) });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    version = put.body.version ?? version + 1;
    const e = (await forWidget("leads-by-stage"))[0];
    expect(e.widgetId).toBe("leads-by-stage");
    expect("widgetTitle" in e).toBe(false);
  });

  it("a deleted dashboard: its entries keep widgetId and have no widgetTitle key", async () => {
    const d = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc("Doomed") });
    expect(d.status).toBe(201);
    expect((await run("leads-total", d.body.id)).status).toBe(200);
    expect((await s.api("DELETE", `/api/v1/dashboards/${d.body.id}`)).status).toBeLessThan(300);
    const e = (await forWidget("leads-total", d.body.id))[0];
    expect(e.widgetId).toBe("leads-total");
    expect("widgetTitle" in e).toBe(false);
  });

  it("an entry without a widgetId has no widgetTitle", async () => {
    for (const e of await runs()) if (!e.widgetId) expect("widgetTitle" in e, e.kind).toBe(false);
  });
});

describe("A rejected entry names its reason", () => {
  it("a spent source budget: status rejected, reason budget_exceeded", async () => {
    let r = await run("recent-leads");
    for (let i = 0; i < 10 && r.status !== 429; i++) r = await run("recent-leads");
    expect(r.status, JSON.stringify(r.body)).toBe(429);
    expect(r.body.error).toBe("budget_exceeded");
    const e = (await runs("&kind=run")).find((x) => x.status === "rejected")!;
    expect(e).toBeTruthy();
    expect(e.reason).toBe("budget_exceeded");
  });

  it("other entries (ok run, edit) have no reason key", async () => {
    const others = (await runs()).filter((e) => e.status !== "rejected");
    expect(others.length).toBeGreaterThan(0);
    for (const e of others) expect("reason" in e, `${e.kind}/${e.status}`).toBe(false);
  });

  it("reason is one of the fixed codes", async () => {
    for (const e of await runs()) if ("reason" in e) expect(["budget_exceeded", "query_rejected"]).toContain(e.reason);
  });
});

describe("A refused run has no reason", () => {
  it("a run refused by the cost guard is listed without reason", async () => {
    const t = await startService({ QUERY_MAX_COST: "1" });
    try {
      const src = await t.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
      const d = await t.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: doc("Refuse") });
      const r = await t.api("POST", `/api/v1/dashboards/${d.body.id}/widgets/recent-leads/run`, {});
      expect(r.status, JSON.stringify(r.body)).toBe(422);
      const e = ((await t.api("GET", "/api/v1/runs?kind=run")).body.runs as Any[]).find((x) => x.status === "refused")!;
      expect(e, "a refused entry").toBeTruthy();
      expect("reason" in e).toBe(false);
    } finally {
      await t.stop();
    }
  }, 120_000);
});
