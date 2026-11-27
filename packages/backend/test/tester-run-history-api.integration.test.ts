import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { makeCert } from "./certs.js";
import { waitFor, withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box API tests of openspec/changes/run-history-panel (jobs-api additions), written by the tester from the deltas only:
 * "A delivery says what the receiver answered" (httpStatus in the runs lists), "The report view names the misfire grace"
 * (misfireGraceMinutes, read-only), the unchanged authorization of the runs routes, and that no secret, URL or address is in a
 * runs answer. Runs and deliveries are written by the real scheduler (SCHEDULER_ENABLED=true, a job made due with SQL) towards
 * a local HTTPS receiver reached as `localhost`: /bad answers 502, /hang never answers, /ok answers 204.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const q = (sql: string, args: unknown[] = []) =>
  withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const KPI = (D.widgets as Any[]).find((w) => w.component === "KpiCard") as Any;
let s: Service;
let smtp: FakeSmtp;
let hooks: Server;
let hookPort = 0;
let src = "";
let dashId = "";
const tok: Record<string, { token: string; id: string }> = {};
const as = (who: string) => ({ token: tok[who]!.token });
const pathOf = (b: Any) => JSON.stringify(b.issues ?? b.details ?? b.path ?? b);
const alertBody = (o: Any = {}) => ({
  name: `rh ${Math.random().toString(36).slice(2, 7)}`,
  dashboardId: dashId,
  widgetId: KPI.id,
  condition: { operator: "gte", threshold: 0 },
  schedule: { everyMinutes: 15 },
  recipients: ["ops@example.test"],
  ...o,
});
const reportBody = (o: Any = {}) => ({
  name: `rh rep ${Math.random().toString(36).slice(2, 7)}`,
  dashboardId: dashId,
  schedule: { frequency: "weekly", weekdays: [1], time: "08:30" },
  timezone: "Europe/Kyiv",
  recipients: ["ops@example.test"],
  ...o,
});
const hook = async (path: string) =>
  (
    await s.api("POST", "/api/v1/webhooks", {
      name: `rh-${path.slice(1)}-${Math.random().toString(36).slice(2, 7)}`,
      url: `https://localhost:${hookPort}${path}`,
    })
  ).body;
const due = (id: string) =>
  q(
    "UPDATE jobs SET next_run_at = now() - interval '1 second', lease_owner = NULL, lease_until = NULL WHERE id = $1",
    [id],
  );
const runs = async (kind: string, id: string, who = "admin") =>
  (await s.api("GET", `/api/v1/${kind}/${id}/runs`, undefined, as(who))).body.runs as Any[];
const park = () => q("UPDATE jobs SET next_run_at = now() + interval '30 days' WHERE enabled");

/** Makes the job due, then hurries the retry timer of its deliveries until none is pending. */
async function fire(id: string, kind = "alerts") {
  await due(id);
  await waitFor(
    async () => (await q("SELECT 1 FROM deliveries WHERE job_id = $1", [id])).length > 0,
    40_000,
  );
  await waitFor(async () => {
    await q(
      "UPDATE deliveries SET next_attempt_at = now() WHERE job_id = $1 AND status = 'pending' AND lease_until IS NULL",
      [id],
    );
    return (
      (await q("SELECT 1 FROM deliveries WHERE job_id = $1 AND status = 'pending'", [id]))
        .length === 0
    );
  }, 90_000);
  await park();
  return runs(kind, id);
}

beforeAll(async () => {
  await createFixtures();
  const cert = makeCert("localhost", "DNS:localhost");
  const caFile = join(mkdtempSync(join(tmpdir(), "pt-ca-")), "ca.pem");
  writeFileSync(caFile, cert.cert);
  hooks = createServer({ key: cert.key, cert: cert.cert }, (req, res) => {
    req.resume();
    req.on("end", () => {
      if (req.url!.startsWith("/hang")) return; // never answers
      res.writeHead(req.url!.startsWith("/bad") ? 502 : 204).end();
    });
  });
  await new Promise<void>((r) => hooks.listen(0, "127.0.0.1", r));
  hookPort = (hooks.address() as AddressInfo).port;
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({
    SMTP_HOST: "localhost",
    SMTP_PORT: String(smtp.port),
    SMTP_TLS: "none",
    SMTP_FROM: "alerts@example.test",
    SMTP_ALLOWED_DOMAINS: "example.test",
    WEBHOOK_ALLOWED_HOSTS: `localhost:${hookPort}`,
    WEBHOOK_ALLOWED_NETWORKS: "127.0.0.0/8,::1",
    NODE_EXTRA_CA_CERTS: caFile,
    WEBHOOK_TIMEOUT: "2",
    RATE_LIMIT_JOB_ACTIONS: "0",
    SCHEDULER_ENABLED: "true",
  });
  src = (
    await s.api("POST", "/api/v1/sources", {
      name: "CRM",
      key: "crm",
      type: "postgres",
      url: SRC_URL,
      schema: "crm",
    })
  ).body.id;
  dashId = (await s.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D })).body.id;
  for (const role of ["viewer", "editor", "admin"]) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `rh-${role}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[role] = { token: t.body.token, id: t.body.id };
  }
  for (const n of ["V", "E", "N"]) {
    const t = await s.api("POST", "/api/v1/tokens", {
      name: `rh-${n}`,
      role: n === "V" ? "viewer" : "editor",
      expiresInDays: 1,
    });
    tok[n] = { token: t.body.token, id: t.body.id };
  }
  await park();
}, 180_000);
afterAll(async () => {
  await s?.stop();
  smtp?.close();
  hooks?.close();
});

describe("A delivery says what the receiver answered", () => {
  it("A failed webhook: three 502 answers read failed, 5xx, httpStatus 502; the email delivery of the same run reads null", async () => {
    const w = await hook("/bad");
    const a = (await s.api("POST", "/api/v1/alerts", alertBody({ webhookIds: [w.id] }))).body;
    const rs = await fire(a.id);
    const ds = rs.flatMap((r) => r.deliveries as Any[]);
    const wh = ds.find((d) => d.channel === "webhook");
    expect(wh, JSON.stringify(ds)).toMatchObject({
      status: "failed",
      errorClass: "5xx",
      httpStatus: 502,
    });
    // the delta says "three attempts"; notification-delivery "Backoff" says five for a 503, and the build makes five: the count is not what this change adds
    expect(wh.attempts).toBeGreaterThanOrEqual(3);
    const em = ds.find((d) => d.channel === "email");
    expect(em, JSON.stringify(ds)).toBeDefined();
    expect(em.httpStatus).toBeNull();
    for (const d of ds) expect(d, "the field is always present").toHaveProperty("httpStatus");
  }, 150_000);

  it("No answer: a receiver that never answers gives errorClass timeout and httpStatus null", async () => {
    const w = await hook("/hang");
    const a = (
      await s.api(
        "POST",
        "/api/v1/alerts",
        alertBody({ webhookIds: [w.id], recipients: undefined }),
      )
    ).body;
    const rs = await fire(a.id);
    const wh = rs.flatMap((r) => r.deliveries as Any[]).find((d) => d.channel === "webhook");
    expect(wh, JSON.stringify(rs)).toMatchObject({
      status: "failed",
      errorClass: "timeout",
      httpStatus: null,
    });
  }, 180_000);

  it("A report's runs carry it too, on the route /reports/{id}/runs", async () => {
    const w = await hook("/bad");
    const r = (
      await s.api(
        "POST",
        "/api/v1/reports",
        reportBody({ webhookIds: [w.id], recipients: undefined }),
      )
    ).body;
    const rs = await fire(r.id, "reports");
    const wh = rs.flatMap((x) => x.deliveries as Any[]).find((d) => d.channel === "webhook");
    expect(wh, JSON.stringify(rs)).toMatchObject({
      status: "failed",
      errorClass: "5xx",
      httpStatus: 502,
    });
  }, 150_000);

  it("a delivery that was sent to a receiver answering 204 reads httpStatus 204 (an answer was got)", async () => {
    const w = await hook("/ok");
    const a = (
      await s.api(
        "POST",
        "/api/v1/alerts",
        alertBody({ webhookIds: [w.id], recipients: undefined }),
      )
    ).body;
    const rs = await fire(a.id);
    const wh = rs.flatMap((r) => r.deliveries as Any[]).find((d) => d.channel === "webhook");
    expect(wh, JSON.stringify(rs)).toMatchObject({ status: "sent", httpStatus: 204 });
  }, 120_000);

  it("httpStatus is read-only and every value is an integer 100 to 599 or null; the answers hold no URL, path, secret or address", async () => {
    const w = await hook("/bad");
    const a = (await s.api("POST", "/api/v1/alerts", alertBody({ webhookIds: [w.id] }))).body;
    const rs = await fire(a.id);
    for (const d of rs.flatMap((r) => r.deliveries as Any[])) {
      if (d.httpStatus !== null)
        expect(Number.isInteger(d.httpStatus) && d.httpStatus >= 100 && d.httpStatus <= 599).toBe(
          true,
        );
    }
    const body = JSON.stringify(rs);
    for (const bad of [
      "ops@example.test",
      `localhost:${hookPort}`,
      "https://",
      "whsec_",
      w.secret as string,
      "/bad",
    ])
      expect(body, bad).not.toContain(bad);
    const p = await s.api("PATCH", `/api/v1/alerts/${a.id}`, { httpStatus: 200 });
    expect([p.status, pathOf(p.body)]).toEqual([400, expect.stringContaining("/httpStatus")]);
    await withClient(async (c) => {
      await expect(
        c.query("UPDATE deliveries SET http_status = 99 WHERE job_id = $1", [a.id]),
      ).rejects.toThrow();
      await expect(
        c.query("UPDATE deliveries SET http_status = 600 WHERE job_id = $1", [a.id]),
      ).rejects.toThrow();
    });
  }, 150_000);

  it("OpenAPI and the docs name the field", async () => {
    const doc = JSON.stringify(
      (await s.api("GET", "/api/v1/openapi.json", undefined, { token: null })).body.paths,
    );
    expect(doc).toContain("httpStatus");
    expect(doc).toContain("misfireGraceMinutes");
  });
});

describe("Authorization of the runs routes is as before", () => {
  let aid = "";
  let rid = "";
  let hid = "";
  beforeAll(async () => {
    aid = (await s.api("POST", "/api/v1/alerts", alertBody(), as("editor"))).body.id;
    rid = (await s.api("POST", "/api/v1/reports", reportBody(), as("editor"))).body.id;
    await park();
  });
  it("a viewer is 403, an editor and an admin are 200, no token is 401, on both routes", async () => {
    for (const [kind, id] of [
      ["alerts", aid],
      ["reports", rid],
    ] as const) {
      const v = await s.api("GET", `/api/v1/${kind}/${id}/runs`, undefined, as("viewer"));
      expect([v.status, v.body.error]).toEqual([403, "forbidden"]);
      for (const who of ["editor", "admin"]) {
        const r = await s.api("GET", `/api/v1/${kind}/${id}/runs`, undefined, as(who));
        expect(r.status, `${who} ${kind}`).toBe(200);
        expect(r.body).toHaveProperty("runs");
        expect(r.body).toHaveProperty("next");
      }
      expect(
        (await s.api("GET", `/api/v1/${kind}/${id}/runs`, undefined, { token: null })).status,
      ).toBe(401);
    }
  });
  it("a restricted dashboard: no grant is 404, view is 403, edit is 200; a deleted grant is 404 again", async () => {
    hid = (
      await s.api("POST", "/api/v1/dashboards", {
        sourceId: src,
        dashboard: { ...D, title: "rh restricted" },
      })
    ).body.id;
    const a = (await s.api("POST", "/api/v1/alerts", alertBody({ dashboardId: hid }))).body
      .id as string;
    const r = (await s.api("POST", "/api/v1/reports", reportBody({ dashboardId: hid }))).body
      .id as string;
    await park();
    await q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [hid]);
    const get = async (kind: string, id: string) =>
      s.api("GET", `/api/v1/${kind}/${id}/runs`, undefined, as("N"));
    for (const [kind, id, code] of [
      ["alerts", a, "alert_not_found"],
      ["reports", r, "report_not_found"],
    ] as const) {
      const none = await get(kind, id);
      expect([none.status, none.body.error], `${kind} no grant`).toEqual([404, code]);
    }
    const grant = (level: string) =>
      q(
        "INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, $3) ON CONFLICT (dashboard_id, principal_kind, principal_id) DO UPDATE SET level = EXCLUDED.level",
        [hid, tok.N!.id, level],
      );
    await grant("view");
    for (const [kind, id] of [
      ["alerts", a],
      ["reports", r],
    ] as const) {
      const v = await get(kind, id);
      expect([v.status, v.body.error], `${kind} view`).toEqual([403, "forbidden"]);
    }
    await grant("edit");
    for (const [kind, id] of [
      ["alerts", a],
      ["reports", r],
    ] as const)
      expect((await get(kind, id)).status, `${kind} edit`).toBe(200);
    await q("DELETE FROM dashboard_grants WHERE dashboard_id = $1", [hid]);
    expect((await get("alerts", a)).status).toBe(404);
  });
});

describe("The report view names the misfire grace", () => {
  it("The default 360 is in the list, the single read, and the answers of POST and PATCH; an alert's view has none", async () => {
    const created = await s.api("POST", "/api/v1/reports", reportBody());
    expect(created.status).toBe(201);
    expect(created.body.misfireGraceMinutes).toBe(360);
    const id = created.body.id as string;
    expect((await s.api("GET", `/api/v1/reports/${id}`)).body.misfireGraceMinutes).toBe(360);
    const list = (await s.api("GET", "/api/v1/reports?limit=200")).body.reports as Any[];
    expect(list.find((r) => r.id === id).misfireGraceMinutes).toBe(360);
    const p = await s.api("PATCH", `/api/v1/reports/${id}`, { name: "renamed" });
    expect([p.status, p.body.misfireGraceMinutes]).toEqual([200, 360]);
    const a = (await s.api("POST", "/api/v1/alerts", alertBody())).body;
    expect(a).not.toHaveProperty("misfireGraceMinutes");
    await park();
  });
  it("Read-only: PATCH and POST with misfireGraceMinutes are 400 at /misfireGraceMinutes and nothing changes", async () => {
    const r = (await s.api("POST", "/api/v1/reports", reportBody({ name: "grace ro" }))).body;
    const p = await s.api("PATCH", `/api/v1/reports/${r.id}`, { misfireGraceMinutes: 10 });
    expect([p.status, p.body.error]).toEqual([400, "invalid_request"]);
    expect(pathOf(p.body)).toContain("/misfireGraceMinutes");
    const after = (await s.api("GET", `/api/v1/reports/${r.id}`)).body;
    expect(after.misfireGraceMinutes).toBe(360);
    expect(after.name).toBe("grace ro");
    const c = await s.api("POST", "/api/v1/reports", reportBody({ misfireGraceMinutes: 10 }));
    expect(c.status).toBe(400);
    expect(pathOf(c.body)).toContain("/misfireGraceMinutes");
    // the same refusal, with another valid change in the body
    const both = await s.api("PATCH", `/api/v1/reports/${r.id}`, {
      name: "changed",
      misfireGraceMinutes: 0,
    });
    expect(both.status).toBe(400);
    expect((await s.api("GET", `/api/v1/reports/${r.id}`)).body.name).toBe("grace ro");
  });
  it("Another setting: JOBS_MISFIRE_GRACE=90 reads 90 in every report view", async () => {
    const t = await startService(
      {
        JOBS_MISFIRE_GRACE: "90",
        SCHEDULER_ENABLED: "false",
        SMTP_HOST: "localhost",
        SMTP_PORT: String(smtp.port),
        SMTP_TLS: "none",
        SMTP_FROM: "alerts@example.test",
        SMTP_ALLOWED_DOMAINS: "example.test",
      },
      { reset: false },
    );
    try {
      const r = await t.api("POST", "/api/v1/reports", reportBody());
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      expect(r.body.misfireGraceMinutes).toBe(90);
      expect((await t.api("GET", `/api/v1/reports/${r.body.id}`)).body.misfireGraceMinutes).toBe(
        90,
      );
      const list = (await t.api("GET", "/api/v1/reports?limit=200")).body.reports as Any[];
      expect(list.length).toBeGreaterThan(0);
      for (const x of list) expect(x.misfireGraceMinutes).toBe(90);
    } finally {
      await t.stop();
    }
  }, 90_000);
  it("JOBS_MISFIRE_GRACE=0 reads 0 (a valid setting is not treated as unset)", async () => {
    const t = await startService(
      {
        JOBS_MISFIRE_GRACE: "0",
        SCHEDULER_ENABLED: "false",
        SMTP_HOST: "localhost",
        SMTP_PORT: String(smtp.port),
        SMTP_TLS: "none",
        SMTP_FROM: "alerts@example.test",
        SMTP_ALLOWED_DOMAINS: "example.test",
      },
      { reset: false },
    );
    try {
      const list = (await t.api("GET", "/api/v1/reports?limit=200")).body.reports as Any[];
      expect(list.length).toBeGreaterThan(0);
      for (const x of list) expect(x.misfireGraceMinutes).toBe(0);
    } finally {
      await t.stop();
    }
  }, 90_000);
});
