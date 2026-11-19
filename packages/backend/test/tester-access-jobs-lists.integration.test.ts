import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box tests of per-resource-access 1d-iii, written by the tester from resource-access ("Lists leave hidden rows
 * out", "Jobs are re-authorized", "A job on a hidden dashboard", "A viewer's grant is not enough to send data out, and
 * learns no widget type"), per-resource-access-corrections ("Run now and Test use the caller's row", "Run and test on a
 * job whose creator lost access", "A view holder lists no jobs", "Hidden jobs do not move a page", "A refused test writes
 * nothing") and the 1d-iii note. `restricted` and the grants are set with SQL. The scheduler is off.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let smtp: FakeSmtp;
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const tok: Record<string, { token: string; id: string }> = {};
const as = (who: string) => ({ token: tok[who]!.token });
let sourceId = "";
const W = (c: string) => (D.widgets as Any[]).find((w) => w.component === c).id as string;
const KPI = W("KpiCard");
const BAR = W("BarChart");
const ACCESS_LOST = { error: "access_lost", message: "The creator of this job no longer has access to its dashboard." };
const newDash = async (title: string) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title } });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body.id as string;
};
const restrict = (id: string) => q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [id]);
const grant = (id: string, who: string, level: string) => q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, $3) ON CONFLICT (dashboard_id, principal_kind, principal_id) DO UPDATE SET level = EXCLUDED.level", [id, tok[who]!.id, level]);
const ungrant = (id: string, who: string) => q("DELETE FROM dashboard_grants WHERE dashboard_id = $1 AND principal_id = $2", [id, tok[who]!.id]);
const alertBody = (dashboardId: string, o: Any = {}) => ({ name: `pt ${Math.random().toString(36).slice(2, 8)}`, dashboardId, widgetId: KPI, condition: { operator: "gte", threshold: 0 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"], ...o });
const reportBody = (dashboardId: string) => ({ name: `pt r ${Math.random().toString(36).slice(2, 8)}`, dashboardId, schedule: { frequency: "weekly", weekdays: [1], time: "08:30" }, timezone: "UTC", recipients: ["ops@example.test"] });
const auditCount = async () => {
  let n = 0;
  for (const kind of ["notify", "alert", "report", "job"]) n += ((await s.api("GET", `/api/v1/runs?kind=${kind}&limit=200`)).body.runs ?? []).length;
  return n;
};
async function pages(path: string, key: string, who: string) {
  const seen: string[] = [];
  const sizes: number[] = [];
  let offset: number | null = 0;
  for (let guard = 0; offset !== null && guard < 50; guard++) {
    const r = await s.api("GET", `${path}${path.includes("?") ? "&" : "?"}limit=5&offset=${offset}`, undefined, as(who));
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
    sizes.push(r.body[key].length);
    seen.push(...r.body[key].map((x: Any) => x.id));
    offset = r.body.next;
  }
  return { seen, sizes };
}

beforeAll(async () => {
  await createFixtures();
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({ SMTP_HOST: "localhost", SMTP_PORT: String(smtp.port), SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test", RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "false", JOBS_MAX: "500" });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  for (const name of ["editor", "editor2", "creator", "viewer", "admin"]) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-${name}`, role: name === "viewer" ? "viewer" : name === "admin" ? "admin" : "editor", expiresInDays: 1 });
    expect(t.status, JSON.stringify(t.body)).toBe(201);
    tok[name] = { token: t.body.token, id: t.body.id };
  }
}, 120_000);
afterAll(async () => {
  await s?.stop();
  smtp?.close();
});

describe("lists leave hidden rows out before paging", () => {
  let visible: string[] = [];
  let hiddenSource = "";
  beforeAll(async () => {
    const ids: string[] = [];
    for (let i = 0; i < 30; i++) ids.push(await newDash(`pt list ${String(i).padStart(2, "0")}`));
    // every other one up to 20 hidden, so hidden rows sit between visible ones on every page
    const hidden = ids.filter((_, i) => i % 3 !== 0).slice(0, 20);
    for (const id of hidden) await restrict(id);
    visible = ids.filter((id) => !hidden.includes(id));
    hiddenSource = (await s.api("POST", "/api/v1/sources", { name: "pt hidden src", key: "pt_hidden_src", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
    await q("UPDATE sources SET access = 'restricted' WHERE id = $1", [hiddenSource]);
  }, 120_000);

  it("GET /dashboards with limit 5: exactly the 10 visible, in full pages, next null after the last", async () => {
    const { seen, sizes } = await pages("/api/v1/dashboards", "dashboards", "editor");
    // the order of the visible rows is the order of the full list (newest first), with the hidden ones left out
    const full = (await pages("/api/v1/dashboards", "dashboards", "admin")).seen;
    expect(seen).toEqual(full.filter((id) => visible.includes(id)));
    expect(sizes, "no page is short because of a hidden row").toEqual([5, 5]);
  });

  it("?sourceId of a hidden source is an empty list, as for a source with no dashboards", async () => {
    const r = await s.api("GET", `/api/v1/dashboards?sourceId=${hiddenSource}`, undefined, as("editor"));
    expect([r.status, r.body.dashboards, r.body.next]).toEqual([200, [], null]);
  });

  it("GET /sources leaves the hidden source out and dashboardCount counts the visible dashboards only", async () => {
    const list = (await s.api("GET", "/api/v1/sources", undefined, as("editor"))).body.sources as Any[];
    expect(list.map((x) => x.id)).not.toContain(hiddenSource);
    expect(list.find((x) => x.id === sourceId).dashboardCount).toBe(10);
    const all = (await s.api("GET", "/api/v1/sources")).body.sources as Any[];
    expect(all.find((x) => x.id === sourceId).dashboardCount, "the static token counts all").toBe(30);
  });
});

describe("jobs and the dashboard's access", () => {
  let open = "";
  let R = "";
  let alertsOnR: string[] = [];
  let reportOnR = "";
  beforeAll(async () => {
    open = await newDash("pt jobs open");
    R = await newDash("pt jobs restricted");
    for (let i = 0; i < 10; i++) expect((await s.api("POST", "/api/v1/alerts", alertBody(open))).status).toBe(201);
    alertsOnR = [];
    for (let i = 0; i < 20; i++) alertsOnR.push((await s.api("POST", "/api/v1/alerts", alertBody(R))).body.id);
    reportOnR = (await s.api("POST", "/api/v1/reports", reportBody(R))).body.id;
    await restrict(R);
  }, 120_000);

  it("Hidden jobs do not move a page: 30 alerts, 20 on a hidden dashboard, limit 5 gives exactly the 10 visible in full pages", async () => {
    const { seen, sizes } = await pages("/api/v1/alerts", "alerts", "editor2");
    expect(seen.filter((id) => alertsOnR.includes(id))).toEqual([]);
    expect(seen).toHaveLength(10);
    expect(sizes).toEqual([5, 5]);
  });

  it("A view holder lists no jobs of that dashboard; an edit holder lists them", async () => {
    await grant(R, "editor2", "view");
    const v = await pages(`/api/v1/alerts?dashboardId=${R}`, "alerts", "editor2");
    expect(v.seen).toEqual([]);
    const rv = (await s.api("GET", `/api/v1/reports?dashboardId=${R}`, undefined, as("editor2"))).body.reports;
    expect(rv).toEqual([]);
    await grant(R, "editor2", "edit");
    const e = await pages(`/api/v1/alerts?dashboardId=${R}`, "alerts", "editor2");
    expect(e.seen.sort()).toEqual([...alertsOnR].sort());
    await ungrant(R, "editor2");
  });

  it("A job on a hidden dashboard: run, test and runs are 404 alert_not_found / report_not_found; with view they are 403", async () => {
    const A = alertsOnR[0]!;
    for (const p of ["/run", "/test"]) {
      const r = await s.api("POST", `/api/v1/alerts/${A}${p}`, {}, as("editor2"));
      expect([r.status, r.body.error], p).toEqual([404, "alert_not_found"]);
      const rr = await s.api("POST", `/api/v1/reports/${reportOnR}${p}`, {}, as("editor2"));
      expect([rr.status, rr.body.error], `report ${p}`).toEqual([404, "report_not_found"]);
    }
    const runs = await s.api("GET", `/api/v1/alerts/${A}/runs`, undefined, as("editor2"));
    expect([runs.status, runs.body.error]).toEqual([404, "alert_not_found"]);
    const unknown = await s.api("POST", "/api/v1/alerts/00000000-0000-4000-8000-0000000000bb/run", {}, as("editor2"));
    expect(unknown.body).toEqual((await s.api("POST", `/api/v1/alerts/${A}/run`, {}, as("editor2"))).body);
    await grant(R, "editor2", "view");
    try {
      for (const p of ["/run", "/test"]) {
        const r = await s.api("POST", `/api/v1/alerts/${A}${p}`, {}, as("editor2"));
        expect([r.status, r.body], p).toEqual([403, { error: "forbidden" }]);
        const rr = await s.api("POST", `/api/v1/reports/${reportOnR}${p}`, {}, as("editor2"));
        expect([rr.status, rr.body], `report ${p}`).toEqual([403, { error: "forbidden" }]);
      }
    } finally {
      await ungrant(R, "editor2");
    }
  });

  it("creation order: a view holder gets 403 for an existing, a missing and a non-alertable widget, before widget_not_found or not_alertable", async () => {
    await grant(R, "editor2", "view");
    const n0 = (await q("SELECT count(*)::int AS n FROM jobs"))[0].n;
    try {
      for (const widgetId of [KPI, "no-such-widget", BAR]) {
        const r = await s.api("POST", "/api/v1/alerts", alertBody(R, { widgetId }), as("editor2"));
        expect([r.status, r.body], widgetId).toEqual([403, { error: "forbidden" }]);
      }
      const rep = await s.api("POST", "/api/v1/reports", reportBody(R), as("editor2"));
      expect([rep.status, rep.body]).toEqual([403, { error: "forbidden" }]);
    } finally {
      await ungrant(R, "editor2");
    }
    expect((await q("SELECT count(*)::int AS n FROM jobs"))[0].n, "nothing stored").toBe(n0);
    // a dashboard the caller cannot see is 404 dashboard_not_found
    const hidden = await s.api("POST", "/api/v1/alerts", alertBody(R), as("editor2"));
    expect([hidden.status, hidden.body.error]).toEqual([404, "dashboard_not_found"]);
  });
});

describe("Test refuses with access_lost when the creator lost access; Run now does not check the creator", () => {
  const sentAndAudited = async () => ({ mails: smtp.messages.length, audit: await auditCount() });

  for (const [what, lose] of [
    ["revoked", (id: string) => s.api("DELETE", `/api/v1/tokens/${id}`)],
    ["expired", (id: string) => q("UPDATE api_tokens SET expires_at = now() - interval '1 minute' WHERE id = $1", [id])],
    ["missing", (id: string) => q("DELETE FROM api_tokens WHERE id = $1", [id])],
  ] as const)
    it(`the creator token is ${what}, on an open dashboard: Test is 409 access_lost and sends nothing; Run now is 200`, async () => {
      const t = await s.api("POST", "/api/v1/tokens", { name: `pt-c-${what}`, role: "editor", expiresInDays: 1 });
      const D1 = await newDash(`pt lost ${what}`);
      const a = await s.api("POST", "/api/v1/alerts", alertBody(D1), { token: t.body.token });
      expect(a.status, JSON.stringify(a.body)).toBe(201);
      await lose(t.body.id);
      const before = await sentAndAudited();
      const r = await s.api("POST", `/api/v1/alerts/${a.body.id}/test`, {}, as("editor"));
      expect([r.status, r.body]).toEqual([409, ACCESS_LOST]);
      expect(await sentAndAudited(), "nothing sent, no audit row").toEqual(before);
      const run = await s.api("POST", `/api/v1/alerts/${a.body.id}/run`, {}, as("editor"));
      expect([run.status, run.body.status]).toEqual([200, "ok"]);
    });

  it("on a restricted dashboard, the creator's edit grant deleted: Test by another edit holder is 409 access_lost, Run now is 200, a caller with no level gets 404 for both", async () => {
    const D2 = await newDash("pt lost grant");
    await restrict(D2);
    await grant(D2, "creator", "edit");
    await grant(D2, "editor", "edit");
    const rep = await s.api("POST", "/api/v1/reports", reportBody(D2), as("creator"));
    expect(rep.status, JSON.stringify(rep.body)).toBe(201);
    const ok = await s.api("POST", `/api/v1/reports/${rep.body.id}/test`, {}, as("editor"));
    expect(ok.status, "the control: the creator still has access").toBe(200);
    await ungrant(D2, "creator");
    const before = await sentAndAudited();
    const t = await s.api("POST", `/api/v1/reports/${rep.body.id}/test`, {}, as("editor"));
    expect([t.status, t.body]).toEqual([409, ACCESS_LOST]);
    expect(await sentAndAudited()).toEqual(before);
    const runsOf = async () => ((await s.api("GET", `/api/v1/reports/${rep.body.id}/runs`)).body.runs as Any[]).filter((r) => r.trigger === "manual").length;
    const view0 = (await s.api("GET", `/api/v1/reports/${rep.body.id}`)).body;
    const manual0 = await runsOf();
    const mails0 = smtp.messages.length;
    const run = await s.api("POST", `/api/v1/reports/${rep.body.id}/run`, {}, as("editor"));
    expect(run.status).toBe(200);
    expect(await runsOf(), "one manual run").toBe(manual0 + 1);
    expect(smtp.messages.length, "nothing queued or sent").toBe(mails0);
    const view1 = (await s.api("GET", `/api/v1/reports/${rep.body.id}`)).body;
    for (const f of ["state", "stateSince", "enabled", "nextRunAt"]) expect(view1[f], `no state change: ${f}`).toEqual(view0[f]);
    for (const p of ["/run", "/test"]) {
      const r = await s.api("POST", `/api/v1/reports/${rep.body.id}${p}`, {}, as("editor2"));
      expect([r.status, r.body.error], p).toEqual([404, "report_not_found"]);
    }
  });

  it("the creator's grant lowered to view on a restricted dashboard: Test is 409 access_lost", async () => {
    const D3 = await newDash("pt lowered");
    await restrict(D3);
    await grant(D3, "creator", "edit");
    await grant(D3, "editor", "edit");
    const a = await s.api("POST", "/api/v1/alerts", alertBody(D3), as("creator"));
    expect(a.status).toBe(201);
    await grant(D3, "creator", "view");
    const r = await s.api("POST", `/api/v1/alerts/${a.body.id}/test`, {}, as("editor"));
    expect([r.status, r.body]).toEqual([409, ACCESS_LOST]);
  });
});

// 1f (d1ae9e5a): the job routes at edit (row J) and the claim pause are tested in tester-access-claim
