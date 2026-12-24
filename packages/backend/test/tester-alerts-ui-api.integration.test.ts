import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { makeCert } from "./certs.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { DATABASE_URL, dbProxy, freePort, waitFor, withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box tests of alerts-ui group 5.1, written by the tester from openspec/changes/alerts-ui only: jobs-api "Read-only
 * fields for the job screens" (and the modified "Create and change an alert": disabledReason values) and sources-api
 * "Settings tell the job screens what the server can send". Hidden dashboards, grants and token roles are set with SQL
 * (no route for them). The source's own statistics stand for its statement log. People are OIDC users of the fake
 * issuer, their role mapped from groups (eng viewer, analytics editor, platform admin); tokens and the static token too.
 *
 * Assumed:
 * - `WEBHOOK_ALLOWED_HOSTS` entry `edge.example.test:443` is listed as `edge.example.test` ("host:port when the port is
 *   not 443").
 * - `display.decimals` and `display.unit` are null for a card that sets neither; `currency` is the source's.
 * - A report's `lastRun.cards` for an `ok` run of 2 cards is `{ ok: 2, noData: 0, unavailable: 0 }`.
 * - The missed slot is made by setting `next_run_at` more than `JOBS_MISFIRE_GRACE` (default 360 min) in the past.
 * - A failed fire is any slot that ends in `error`: real failed fires are made with a hidden column (not retried), and
 *   the report's error run with a source behind a stopped proxy (retried in the slot, then `error`).
 * - The source query budget is counted in the store table `usage` (or one named for a budget); its rows stand for the counter.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let smtp: FakeSmtp;
let hooks: Server;
let issuer: FakeIssuer;
const person = (sub: string, groups: string[]) => ({ token: issuer.token({ sub, name: `Person ${sub}`, groups }) });
let hookPort = 0;
let sourceId = "";
let shop = ""; // "Shop sales", open
let hidden = ""; // restricted, E has no grant, V holds view
const tok: Record<string, { token: string; id: string }> = {};
const as = (who: string) => ({ token: tok[who]!.token });
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);

const base = (D.widgets as Any[]).map((w) => structuredClone(w));
const KPI = "leads-total";
const LINE = "leads-per-month";
const ORDERS = "orders-total";
const shopDoc = () => {
  const ws = base.map((w) => (w.id === KPI ? { ...w, props: { ...w.props, title: "Refund rate", format: "percent" } } : w));
  const kpi = ws.find((w) => w.id === KPI)!;
  ws.push({ ...structuredClone(kpi), id: ORDERS, props: { title: "Orders", format: "number" }, layout: { ...kpi.layout, row: 20 } });
  return { ...D, title: "Shop sales", widgets: ws };
};
const newDash = async (doc: Any) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body.id as string;
};
const alertBody = (dashboardId: string, o: Any = {}) => ({ name: `pt ${Math.random().toString(36).slice(2, 8)}`, dashboardId, widgetId: KPI, condition: { operator: "lt", threshold: -1 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"], ...o });
const reportBody = (dashboardId: string, o: Any = {}) => ({ name: `pt r ${Math.random().toString(36).slice(2, 8)}`, dashboardId, schedule: { frequency: "weekly", weekdays: [1], time: "08:30" }, timezone: "UTC", recipients: ["ops@example.test"], ...o });
const post = async (kind: "alerts" | "reports", body: Any, auth: Any = {}) => {
  const r = await s.api("POST", `/api/v1/${kind}`, body, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body;
};
const hook = async (name: string) => {
  const r = await s.api("POST", "/api/v1/webhooks", { name, url: `https://localhost:${hookPort}/in/${name}` });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body.id as string;
};
const due = (id: string, ago = "1 second") => q(`UPDATE jobs SET next_run_at = now() - interval '${ago}' WHERE id = $1`, [id]);
const scheduled = async (kind: string, id: string) => ((await s.api("GET", `/api/v1/${kind}/${id}/runs`)).body.runs as Any[]).filter((r) => r.trigger === "scheduled");

beforeAll(async () => {
  await createFixtures();
  const cert = makeCert("localhost", "DNS:localhost");
  const caFile = join(mkdtempSync(join(tmpdir(), "pt-ca-")), "ca.pem");
  writeFileSync(caFile, cert.cert);
  hooks = createServer({ key: cert.key, cert: cert.cert }, (req, res) => {
    req.resume();
    req.on("end", () => res.writeHead(204).end());
  });
  await new Promise<void>((r) => hooks.listen(0, "127.0.0.1", r));
  hookPort = (hooks.address() as AddressInfo).port;
  smtp = await fakeSmtp({ mode: "none" });
  issuer = await startFakeIssuer();
  s = await startService({
    METRICS_PORT: "{metricsPort}", SOURCE_QUERY_BUDGET: "100000",
    AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform",
    SMTP_HOST: "localhost", SMTP_PORT: String(smtp.port), SMTP_TLS: "none", SMTP_FROM: "pt-sender@example.test", SMTP_ALLOWED_DOMAINS: "example.test",
    WEBHOOK_ALLOWED_HOSTS: `localhost:${hookPort},hooks.example.test,alerts.example.test:8443,edge.example.test:443`, WEBHOOK_ALLOWED_NETWORKS: "127.0.0.0/8,::1", NODE_EXTRA_CA_CERTS: caFile,
    JOBS_MIN_PERIOD: "5", JOBS_MAX: "500", RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "true",
  });
  const src = await s.api("POST", "/api/v1/sources", { name: "Shop", key: "crm", type: "postgres", url: SRC_URL, schema: "crm", currency: "USD" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  sourceId = src.body.id;
  for (const [name, role] of [["viewer", "viewer"], ["E", "editor"], ["V", "editor"], ["admin", "admin"]]) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-${name}`, role, expiresInDays: 1 });
    expect(t.status, JSON.stringify(t.body)).toBe(201);
    tok[name!] = { token: t.body.token, id: t.body.id };
  }
  shop = await newDash(shopDoc());
  hidden = await newDash({ ...shopDoc(), title: "pt hidden" });
  await q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [hidden]);
  await q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'view')", [hidden, tok.V!.id]);
}, 120_000);
afterAll(async () => {
  await s?.stop();
  smtp?.close();
  hooks?.close();
  await issuer?.close();
});

describe("sources-api: GET and PUT /settings carry jobs for editors and admins", () => {
  const JOBS = () => ({
    email: { available: true, allowedDomains: ["example.test"] },
    webhooks: { available: true, allowedHosts: [`localhost:${hookPort}`, "hooks.example.test", "alerts.example.test:8443", "edge.example.test"] },
    minPeriodMinutes: 5,
  });

  it("An editor reads what can be sent: jobs { email, webhooks, minPeriodMinutes }, in the configured order, and no SMTP host, port or sender", async () => {
    for (const who of ["E", "admin"]) {
      const r = await s.api("GET", "/api/v1/settings", undefined, as(who));
      expect(r.status).toBe(200);
      expect(r.body.jobs, who).toEqual(JOBS());
      const text = JSON.stringify(r.body);
      // the SMTP host is the bare name "localhost" (a webhook host is "localhost:<port>"), its port and the sender
      for (const secret of ['"localhost"', String(smtp.port), "pt-sender"]) expect(text, `${who}: ${secret}`).not.toContain(secret);
    }
  });

  it("A viewer token: the existing body without jobs, and (settings-redact-role) without redactColumns", async () => {
    const v = await s.api("GET", "/api/v1/settings", undefined, as("viewer"));
    expect(v.status).toBe(200);
    expect(v.body).not.toHaveProperty("jobs");
    expect(v.body).not.toHaveProperty("redactColumns");
    for (const k of ["includeSamples", "categoryValues", "model"]) expect(v.body, k).toHaveProperty(k);
  });

  it("a group-mapped viewer gets no jobs; a group-mapped editor gets them", async () => {
    const v = await s.api("GET", "/api/v1/settings", undefined, person("pt-eng", ["eng"]));
    expect(v.status).toBe(200);
    expect(v.body).not.toHaveProperty("jobs");
    const e = await s.api("GET", "/api/v1/settings", undefined, person("pt-analyst", ["analytics"]));
    expect(e.body.jobs).toEqual(JOBS());
  });

  it("jobs cannot be written: 400 invalid_request at /jobs, and minPeriodMinutes is unchanged", async () => {
    const before = (await s.api("GET", "/api/v1/settings")).body;
    const r = await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [], jobs: { minPeriodMinutes: 1 } });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("invalid_request");
    expect(JSON.stringify(r.body)).toContain("/jobs");
    const after = (await s.api("GET", "/api/v1/settings")).body;
    expect(after).toEqual(before);
  });

  it("The PUT answer: an admin's 200 carries jobs; an editor's PUT is 403 forbidden", async () => {
    const cur = (await s.api("GET", "/api/v1/settings")).body;
    const body = { includeSamples: cur.includeSamples, redactColumns: cur.redactColumns };
    const e = await s.api("PUT", "/api/v1/settings", body, as("E"));
    expect([e.status, e.body]).toEqual([403, { error: "forbidden" }]);
    const a = await s.api("PUT", "/api/v1/settings", body, as("admin"));
    expect(a.status).toBe(200);
    expect(a.body.jobs).toEqual(JOBS());
  });
});

describe("settings-redact-role: the hidden columns go to an admin only", () => {
  // a marker no other part of the body can hold, so "without the text" is meaningful
  const MARK = "pt_hidden_marker";
  const put = async (redactColumns: string[], auth: Any = {}) => {
    const cur = (await s.api("GET", "/api/v1/settings")).body;
    return s.api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples, redactColumns }, auth);
  };
  beforeAll(async () => {
    expect((await put([MARK, "leads.name"])).status).toBe(200);
  });
  afterAll(async () => {
    await put([]);
  });

  it("An admin reads the list (static, admin token and a group-mapped admin); an editor and a viewer, by token or by group, get no key and no text of it; the other keys are the admin's", async () => {
    const admins = [{}, as("admin"), person("pt-plat", ["platform"])];
    const adminBody = (await s.api("GET", "/api/v1/settings")).body;
    for (const a of admins) {
      const r = await s.api("GET", "/api/v1/settings", undefined, a);
      expect(r.status).toBe(200);
      expect(r.body.redactColumns).toEqual([MARK, "leads.name"]);
    }
    const others: [string, Any, boolean][] = [["editor token", as("E"), true], ["viewer token", as("viewer"), false], ["group-mapped editor", person("pt-an", ["analytics"]), true], ["group-mapped viewer", person("pt-en", ["eng"]), false]];
    for (const [who, auth, jobs] of others) {
      const r = await s.api("GET", "/api/v1/settings", undefined, auth);
      expect(r.status, who).toBe(200);
      expect(r.body, who).not.toHaveProperty("redactColumns");
      const text = JSON.stringify(r.body);
      expect(text, who).not.toContain(MARK);
      expect(text, who).not.toContain("leads.name");
      const want = Object.keys(adminBody).filter((k) => !["redactColumns", "rpLogout", "rpLogoutAvailable"].includes(k) && (jobs || k !== "jobs")).sort();
      expect(Object.keys(r.body).sort(), `${who}: the admin's other keys`).toEqual(want);
      // the model address (`target`, in any key) is the admin's only (security-hardening, "Settings show the model target to an admin only")
      const noTarget = (v: Any) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "target")) : v);
      for (const k of want) expect(noTarget(r.body[k]), `${who}: ${k}`).toEqual(noTarget(adminBody[k]));
    }
  });

  it("The PUT answer: the admin's 200 has the list it set; an editor's and a viewer's PUT (token or group) are 403 and change nothing", async () => {
    const a = await put([MARK, "leads.stage"], as("admin"));
    expect(a.status).toBe(200);
    expect(a.body.redactColumns).toEqual([MARK, "leads.stage"]);
    for (const auth of [as("E"), as("viewer"), person("pt-an2", ["analytics"]), person("pt-en2", ["eng"])]) {
      const r = await put(["x"], auth);
      expect([r.status, r.body]).toEqual([403, { error: "forbidden" }]);
    }
    expect((await s.api("GET", "/api/v1/settings")).body.redactColumns, "unchanged").toEqual([MARK, "leads.stage"]);
    expect((await put([MARK, "leads.name"])).status).toBe(200);
  });

  it("Still hidden: a viewer reading the schema does not get leads.name as a plain column", async () => {
    const r = await s.api("GET", `/api/v1/sources/${sourceId}/schema`, undefined, as("viewer"));
    expect(r.status).toBe(200);
    const leads = ((r.body.tables ?? r.body.schema?.tables ?? []) as Any[]).find((t) => t.name === "leads");
    expect(leads, "the leads table").toBeDefined();
    const col = (leads.columns as Any[]).find((c) => c.name === "name");
    // hidden: left out, or marked; never a plain column
    expect(col === undefined || col.hidden === true || col.redacted === true || col.type === "hidden", JSON.stringify(col)).toBe(true);
  });
});

describe("jobs-api: the new fields of an alert", () => {
  it("Titles and display: dashboardTitle, widget { title, component, display } on POST, GET by id and the list; a line chart's yFormat; failedChecks 0", async () => {
    const a = await post("alerts", alertBody(shop));
    const l = await post("alerts", alertBody(shop, { widgetId: LINE, point: "previous", measure: "lead_count" }));
    const kpiWidget = { title: "Refund rate", component: "KpiCard", display: { format: "percent", decimals: null, unit: null, currency: "USD" } };
    expect(a).toMatchObject({ failedChecks: 0, dashboardTitle: "Shop sales", widget: kpiWidget });
    expect((await s.api("GET", `/api/v1/alerts/${a.id}`)).body).toMatchObject({ failedChecks: 0, dashboardTitle: "Shop sales", widget: kpiWidget });
    const list = (await s.api("GET", `/api/v1/alerts?dashboardId=${shop}&limit=200`)).body.alerts as Any[];
    expect(list.find((x) => x.id === a.id)).toMatchObject({ dashboardTitle: "Shop sales", widget: kpiWidget });
    expect(list.find((x) => x.id === l.id)).toMatchObject({ widget: { title: "Leads per month", component: "LineChart", display: { format: "number", currency: "USD" } } });
    const p = await s.api("PATCH", `/api/v1/alerts/${a.id}`, { name: "pt renamed" });
    expect(p.body).toMatchObject({ dashboardTitle: "Shop sales", widget: kpiWidget });
  });

  it("widget.display for a currency card and for a card with a unit and decimals", async () => {
    const ws = shopDoc().widgets.map((w: Any) => (w.id === KPI ? { ...w, props: { title: "Revenue", format: "currency" } } : w.id === ORDERS ? { ...w, props: { title: "Latency", format: "number", unit: "ms", decimals: 2 } } : w));
    const d = await newDash({ ...shopDoc(), title: "pt display", widgets: ws });
    const cur = await post("alerts", alertBody(d));
    const unit = await post("alerts", alertBody(d, { widgetId: ORDERS }));
    expect(cur.widget).toEqual({ title: "Revenue", component: "KpiCard", display: { format: "currency", decimals: null, unit: null, currency: "USD" } });
    expect(unit.widget).toEqual({ title: "Latency", component: "KpiCard", display: { format: "number", decimals: 2, unit: "ms", currency: "USD" } });
  });

  it("the card deleted from the dashboard: widget is null", async () => {
    const d = await newDash({ ...shopDoc(), title: "pt widget gone" });
    const a = await post("alerts", alertBody(d, { widgetId: ORDERS }));
    const cur = (await s.api("GET", `/api/v1/dashboards/${d}`)).body;
    const doc = { ...shopDoc(), title: "pt widget gone", widgets: shopDoc().widgets.filter((w: Any) => w.id !== ORDERS) };
    const put = await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: cur.version, dashboard: doc });
    expect(put.status, JSON.stringify(put.body).slice(0, 300)).toBe(200);
    const v = (await s.api("GET", `/api/v1/alerts/${a.id}`)).body;
    expect(v).toHaveProperty("widget", null);
    expect(v.dashboardTitle).toBe("pt widget gone");
  });

  it("Failed checks: the stored failures are failedChecks (3), and a successful scheduled check sets it to 0", async () => {
    const a = await post("alerts", alertBody(shop));
    await q("UPDATE jobs SET failures = 3 WHERE id = $1", [a.id]);
    expect((await s.api("GET", `/api/v1/alerts/${a.id}`)).body.failedChecks).toBe(3);
    await due(a.id);
    await waitFor(async () => (await scheduled("alerts", a.id)).length > 0, 60_000);
    const v = (await s.api("GET", `/api/v1/alerts/${a.id}`)).body;
    expect([v.state, v.failedChecks]).toEqual(["ok", 0]);
  }, 90_000);

  it("Failed checks through real scheduler fires: three failed fires in a row are failedChecks 3 and state error; the next good fire is 0", async () => {
    const a = await post("alerts", alertBody(shop, { widgetId: LINE, point: "previous", measure: "lead_count" }));
    const set = async (redactColumns: string[]) => {
      const cur = (await s.api("GET", "/api/v1/settings")).body;
      expect((await s.api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples, redactColumns })).status).toBe(200);
    };
    const fire = async (n: number) => {
      await due(a.id);
      await waitFor(async () => (await scheduled("alerts", a.id)).length >= n, 60_000);
      return (await s.api("GET", `/api/v1/alerts/${a.id}`)).body;
    };
    // a hidden column fails the line chart's query at once (not retried): one failed fire per slot
    await set(["created_at"]);
    try {
      expect((await fire(1)).failedChecks).toBe(1);
      expect((await fire(2)).failedChecks).toBe(2);
      const v3 = await fire(3);
      expect([v3.failedChecks, v3.state]).toEqual([3, "error"]);
      expect(v3.lastErrorClass).toEqual(expect.any(String));
    } finally {
      await set([]);
    }
    const ok = await fire(4);
    expect([ok.failedChecks, ok.state]).toEqual([0, "ok"]);
  }, 200_000);
});

describe("jobs-api: the new fields of a report", () => {
  it("cards counts the KPI cards it would send: all of the current version with widgetIds null, the ids still KpiCards with widgetIds", async () => {
    const d = await newDash({ ...shopDoc(), title: "pt cards" });
    const all = await post("reports", reportBody(d, { widgetIds: null }));
    const two = await post("reports", reportBody(d, { widgetIds: [KPI, ORDERS] }));
    expect([all.cards, all.dashboardTitle, two.cards]).toEqual([2, "pt cards", 2]);
    expect(all.lastRun).toBeNull();
    const cur = (await s.api("GET", `/api/v1/dashboards/${d}`)).body;
    const doc = { ...shopDoc(), title: "pt cards", widgets: shopDoc().widgets.filter((w: Any) => w.id !== ORDERS) };
    expect((await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: cur.version, dashboard: doc })).status).toBe(200);
    expect((await s.api("GET", `/api/v1/reports/${two.id}`)).body.cards, "ORDERS is gone").toBe(1);
    const list = (await s.api("GET", `/api/v1/reports?dashboardId=${d}`)).body.reports as Any[];
    expect(list.find((r) => r.id === all.id)?.cards).toBe(1);
  });

  it("The last run of a report is the newest scheduled run, not a manual run after it", async () => {
    const r = await post("reports", reportBody(shop, { widgetIds: [KPI, ORDERS] }));
    await due(r.id);
    await waitFor(async () => (await scheduled("reports", r.id)).length > 0, 60_000);
    const run = (await scheduled("reports", r.id))[0];
    const v1 = (await s.api("GET", `/api/v1/reports/${r.id}`)).body;
    expect(v1.lastRun).toEqual({ status: "ok", scheduledFor: run.scheduledFor, finishedAt: run.finishedAt, cards: { ok: 2, noData: 0, unavailable: 0 }, skipReason: null });
    expect((await s.api("POST", `/api/v1/reports/${r.id}/run`, {})).status).toBe(200);
    expect((await s.api("GET", `/api/v1/reports/${r.id}`)).body.lastRun, "the manual run is not lastRun").toEqual(v1.lastRun);
  }, 90_000);

  it("A missed slot: lastRun is skipped with skipReason missed and cards null; the runs list gains no field", async () => {
    // a weekly slot on a day other than today (UTC): on the slot's own weekday, after its time, the slot 7 hours back is not a missed one (date-dependent before)
    const other = ((new Date().getUTCDay() + 3) % 7) + 1;
    const r = await post("reports", reportBody(shop, { schedule: { frequency: "weekly", weekdays: [other], time: "08:30" } }));
    const keysBefore = await (async () => {
      expect((await s.api("POST", `/api/v1/reports/${r.id}/run`, {})).status).toBe(200);
      return Object.keys(((await s.api("GET", `/api/v1/reports/${r.id}/runs`)).body.runs as Any[])[0]).sort();
    })();
    await due(r.id, "7 hours");
    await waitFor(async () => (await scheduled("reports", r.id)).length > 0, 60_000);
    const v = (await s.api("GET", `/api/v1/reports/${r.id}`)).body;
    expect(v.lastRun).toMatchObject({ status: "skipped", skipReason: "missed", cards: null });
    const skipped = (await scheduled("reports", r.id))[0];
    expect(Object.keys(skipped).sort(), "the runs list has the same fields as before").toEqual(keysBefore);
    expect(skipped).not.toHaveProperty("skipReason");
  }, 90_000);
});

describe("jobs-api: lastRun of an error run", () => {
  it("a report whose source is down: lastRun is error with cards null and skipReason null", async () => {
    const proxy = dbProxy(await freePort());
    await proxy.start();
    try {
      const u = new URL(SRC_URL);
      const p = new URL(proxy.url());
      u.hostname = p.hostname;
      u.port = p.port;
      const src = await s.api("POST", "/api/v1/sources", { name: "Down", key: "crm_down", type: "postgres", url: u.toString(), schema: "crm" });
      expect(src.status, JSON.stringify(src.body)).toBe(201);
      const doc = { ...shopDoc(), title: "pt down", widgets: shopDoc().widgets.map((w: Any) => ({ ...w, query: { ...w.query, source: "crm_down" } })) };
      const d = await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: doc });
      expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
      const r = await post("reports", reportBody(d.body.id));
      await proxy.stop();
      await due(r.id);
      // a transient failure is retried in the slot (30 s, then 2 min) before the run ends in error
      await waitFor(async () => (await scheduled("reports", r.id)).some((x) => x.status === "error"), 240_000);
      const v = (await s.api("GET", `/api/v1/reports/${r.id}`)).body;
      expect(v.lastRun).toMatchObject({ status: "error", cards: null, skipReason: null });
    } finally {
      await proxy.stop().catch(() => undefined);
    }
  }, 300_000);
});

describe("jobs-api: usedBy follows visibility, and the 409 names its jobs", () => {
  let w1 = "";
  let w2 = "";
  const ids: string[] = [];
  let onHidden = "";

  beforeAll(async () => {
    w1 = await hook("pt-used");
    w2 = await hook("pt-view-only");
    ids.push((await post("alerts", alertBody(shop, { webhookIds: [w1] }))).id);
    ids.push((await post("alerts", alertBody(shop, { webhookIds: [w1] }))).id);
    ids.push((await post("reports", reportBody(hidden, { webhookIds: [w1] }))).id);
    onHidden = (await post("alerts", alertBody(hidden, { webhookIds: [w2] }))).id;
  });
  const usedBy = async (who: string, id: string) => {
    const list = await s.api("GET", "/api/v1/webhooks", undefined, as(who));
    const one = await s.api("GET", `/api/v1/webhooks/${id}`, undefined, as(who));
    expect([list.status, one.status], who).toEqual([200, 200]);
    const items = (list.body.webhooks ?? list.body.destinations ?? list.body.items ?? list.body) as Any[];
    return { list: items.find((x) => x.id === id)?.usedBy, one: one.body.usedBy };
  };

  it("usedBy follows visibility: editor E without a grant reads { alerts: 2, reports: 0 }, the admin { alerts: 2, reports: 1 }, in the list and by id", async () => {
    expect(await usedBy("E", w1)).toEqual({ list: { alerts: 2, reports: 0 }, one: { alerts: 2, reports: 0 } });
    expect(await usedBy("admin", w1)).toEqual({ list: { alerts: 2, reports: 1 }, one: { alerts: 2, reports: 1 } });
  });

  it("A view grant counts nothing: V (view on the hidden dashboard) reads { alerts: 0, reports: 0 }, and GET of that alert is 403 for V", async () => {
    expect(await usedBy("V", w2)).toEqual({ list: { alerts: 0, reports: 0 }, one: { alerts: 0, reports: 0 } });
    expect(await usedBy("E", w2)).toEqual({ list: { alerts: 0, reports: 0 }, one: { alerts: 0, reports: 0 } });
    expect(await usedBy("admin", w2)).toEqual({ list: { alerts: 1, reports: 0 }, one: { alerts: 1, reports: 0 } });
    const r = await s.api("GET", `/api/v1/alerts/${onHidden}`, undefined, as("V"));
    expect([r.status, r.body]).toEqual([403, { error: "forbidden" }]);
  });

  it("usedBy holds no job id and no name (only the two counts, when present)", async () => {
    for (const who of ["E", "V", "admin"]) {
      const { list, one } = await usedBy(who, w1);
      for (const u of [list, one]) if (u !== undefined) expect(Object.keys(u).sort(), who).toEqual(["alerts", "reports"]);
      const text = JSON.stringify((await s.api("GET", "/api/v1/webhooks", undefined, as(who))).body);
      for (const id of ids) expect(text, `${who}: a job id`).not.toContain(id);
    }
  });

  it("usedBy follows a grant as it is lowered and removed, for a group-mapped person and a token; an expired token reads nothing", async () => {
    const d = await newDash({ ...shopDoc(), title: "pt grants" });
    await q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [d]);
    const w = await hook("pt-grants");
    await post("reports", reportBody(d, { webhookIds: [w] }));
    const P = person("pt-fin-analyst", ["analytics", "finance"]);
    const t = await s.api("POST", "/api/v1/tokens", { name: "pt-T", role: "editor", expiresInDays: 1 });
    const T = { token: t.body.token };
    const read = async (auth: Any) => {
      const one = await s.api("GET", `/api/v1/webhooks/${w}`, undefined, auth);
      const list = await s.api("GET", "/api/v1/webhooks", undefined, auth);
      const items = (list.body.webhooks ?? list.body.destinations ?? list.body.items ?? list.body) as Any[];
      expect(items.find((x) => x.id === w)?.usedBy, "the list agrees").toEqual(one.body.usedBy);
      return one.body.usedBy;
    };
    const grant = (kind: string, id: string, level: string) => q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, $2, $3, $4) ON CONFLICT (dashboard_id, principal_kind, principal_id) DO UPDATE SET level = EXCLUDED.level", [d, kind, id, level]);
    const ungrant = (kind: string, id: string) => q("DELETE FROM dashboard_grants WHERE dashboard_id = $1 AND principal_kind = $2 AND principal_id = $3", [d, kind, id]);
    expect([await read(P), await read(T)], "no grant").toEqual([{ alerts: 0, reports: 0 }, { alerts: 0, reports: 0 }]);
    await grant("group", "finance", "edit");
    await grant("token", t.body.id, "edit");
    expect([await read(P), await read(T)], "edit").toEqual([{ alerts: 0, reports: 1 }, { alerts: 0, reports: 1 }]);
    await grant("group", "finance", "view");
    await grant("token", t.body.id, "view");
    expect([await read(P), await read(T)], "lowered to view").toEqual([{ alerts: 0, reports: 0 }, { alerts: 0, reports: 0 }]);
    await grant("group", "finance", "manage");
    expect(await read(P), "manage counts").toEqual({ alerts: 0, reports: 1 });
    await ungrant("group", "finance");
    await ungrant("token", t.body.id);
    expect([await read(P), await read(T)], "removed").toEqual([{ alerts: 0, reports: 0 }, { alerts: 0, reports: 0 }]);
    expect(await read(person("pt-platform", ["platform"])), "a group-mapped admin sees all").toEqual({ alerts: 0, reports: 1 });
    await q("UPDATE api_tokens SET expires_at = now() - interval '1 minute' WHERE id = $1", [t.body.id]);
    const expired = await s.api("GET", `/api/v1/webhooks/${w}`, undefined, T);
    expect(expired.status, "an expired token is not authenticated").toBe(401);
    expect(JSON.stringify(expired.body)).not.toContain("usedBy");
  });

  it("The refusal names its jobs: an admin's DELETE is 409 webhook_in_use with jobIds and jobs { id, kind, name } in the same order", async () => {
    const e = await s.api("DELETE", `/api/v1/webhooks/${w1}`, undefined, as("E"));
    expect(e.status).toBe(403);
    const r = await s.api("DELETE", `/api/v1/webhooks/${w1}`, undefined, as("admin"));
    expect([r.status, r.body.error]).toEqual([409, "webhook_in_use"]);
    expect([...r.body.jobIds].sort()).toEqual([...ids].sort());
    expect((r.body.jobs as Any[]).map((j) => j.id)).toEqual(r.body.jobIds);
    const names = Object.fromEntries(await Promise.all(ids.map(async (id, i) => [id, (await s.api("GET", `/api/v1/${i < 2 ? "alerts" : "reports"}/${id}`)).body.name])));
    for (const j of r.body.jobs as Any[]) {
      expect(Object.keys(j).sort()).toEqual(["id", "kind", "name"]);
      expect(j.kind).toBe(ids.indexOf(j.id) < 2 ? "alert" : "report");
      expect(j.name).toBe(names[j.id]);
    }
    expect((await s.api("GET", `/api/v1/webhooks/${w1}`)).status, "nothing deleted").toBe(200);
  });
});

describe("jobs-api: Nothing is run by the views", () => {
  /** Scans of the crm tables so far, from the source database's own statistics (idle source sessions are ended so they flush). */
  const scans = async (): Promise<number> => {
    const u = new URL(DATABASE_URL);
    u.pathname = "/pa_src";
    const c = new pg.Client({ connectionString: u.toString() });
    await c.connect();
    try {
      await c.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'pa_src' AND pid <> pg_backend_pid() AND usename = 'pa_reader' AND state = 'idle'");
      await new Promise((r) => setTimeout(r, 300));
      await c.query("SELECT pg_stat_force_next_flush()");
      const r = await c.query("SELECT coalesce(sum(coalesce(seq_scan, 0) + coalesce(idx_scan, 0)), 0) AS n FROM pg_stat_user_tables WHERE schemaname = 'crm'");
      return Number(r.rows[0].n);
    } finally {
      await c.end();
    }
  };
  const counters = async () => {
    const text = await (await fetch(`http://127.0.0.1:${s.metricsPort}/metrics`)).text();
    const sum = (name: string) => text.split("\n").filter((l) => l.startsWith(name)).reduce((n, l) => n + Number(l.split(" ").at(-1)), 0);
    const tables = (await q("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND (table_name ILIKE '%budget%' OR table_name = 'usage') ORDER BY 1")).map((r) => r.table_name as string);
    const budget: Record<string, string> = {};
    for (const t of tables) budget[t] = JSON.stringify(await q(`SELECT * FROM "${t}" t ORDER BY t::text`));
    return { jobRuns: sum("paneloom_job_runs_total"), sourceQueries: sum("paneloom_source_queries_total"), runs: sum("paneloom_runs_total"), stored: Number((await q("SELECT count(*)::int AS n FROM job_runs"))[0].n), budget };
  };

  it("100 jobs on one source: the five views run no statement, move no counter and store no run; a Run now control moves them", async () => {
    const have = Number((await q("SELECT count(*)::int AS n FROM jobs"))[0].n);
    for (let i = have; i < 100; i++) await post("alerts", alertBody(shop));
    // nothing comes due during the reads
    await q("UPDATE jobs SET next_run_at = now() + interval '1 hour' WHERE enabled");
    const a = ((await s.api("GET", "/api/v1/alerts?limit=1")).body.alerts as Any[])[0];
    const r = ((await s.api("GET", "/api/v1/reports?limit=1")).body.reports as Any[])[0];
    const scans0 = await scans();
    const c0 = await counters();
    expect(Object.keys(c0.budget).length, "a budget table of the store").toBeGreaterThan(0);
    for (const p of ["/api/v1/alerts?limit=200", "/api/v1/reports?limit=200", `/api/v1/alerts/${a.id}`, `/api/v1/reports/${r.id}`, "/api/v1/webhooks"]) {
      expect((await s.api("GET", p)).status, p).toBe(200);
    }
    expect(await scans(), "no statement on the source").toBe(scans0);
    expect(await counters(), "no counter moved, no run stored").toEqual(c0);
    // the control: one Run now is seen by the same probes
    expect((await s.api("POST", `/api/v1/alerts/${a.id}/run`, {})).status).toBe(200);
    expect(await scans(), "the probe sees a query").toBeGreaterThan(scans0);
    const c1 = await counters();
    expect(c1.stored).toBe(c0.stored + 1);
    expect(c1.budget, "the budget counter sees a run").not.toEqual(c0.budget);
  }, 120_000);
});

describe("sources-api: Nothing configured", () => {
  it("no SMTP and no allowed hosts: both available false and both lists empty", async () => {
    await s.stop();
    s = await startService({ SMTP_HOST: undefined, WEBHOOK_ALLOWED_HOSTS: undefined, SCHEDULER_ENABLED: "false" }, { reset: false });
    const r = await s.api("GET", "/api/v1/settings");
    expect(r.status).toBe(200);
    expect(r.body.jobs).toMatchObject({ email: { available: false, allowedDomains: [] }, webhooks: { available: false, allowedHosts: [] } });
  }, 60_000);
});
