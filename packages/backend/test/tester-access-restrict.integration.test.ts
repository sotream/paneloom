import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, type Service } from "./api-harness.js";
import { DATABASE_URL, withClient } from "./helpers.js";

/*
 * Black-box tests of per-resource-access 1e-b (#407: the access PATCH routes, the restricted-source invariant, the lock
 * order), written by the tester from resource-access "A restricted source is not exposed through a dashboard" ("A use
 * grantee creates a dashboard on an HR source", "Restricting a source with open dashboards", "A create races a
 * restriction", "A dashboard opened while its source is restricted", "The jobs at risk are counted", "A move onto a
 * restricted source"), "Who may grant and revoke" ("The owner of an open dashboard restricts it"), audit-log and the
 * 1e-b note. The races are held by locks of the test's own store session, released as soon as the service's statements
 * wait (pg_stat_activity), well within the service's 2 s statement timeout.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const tok: Record<string, { token: string; id: string }> = {};
const as = (who: string) => ({ token: tok[who]!.token });
let crm = "";
const KPI = (D.widgets as Any[]).find((w) => w.component === "KpiCard").id as string;
let n = 0;
const newSource = async (name = `pt src ${++n}`) => {
  const r = await s.api("POST", "/api/v1/sources", { name, key: `pt_src_${n}_${Date.now() % 100000}`, type: "postgres", url: SRC_URL, schema: "crm" });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return { id: r.body.id as string, key: r.body.key as string, name };
};
const newDash = async (src: { id: string; key: string }, title: string, who?: string, widgets: Any[] = []) => {
  const doc = { version: 2, title, widgets: widgets.map((w) => ({ ...w, query: { ...w.query, source: src.key } })) };
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: doc }, who ? as(who) : {});
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body.id as string;
};
const access = async (id: string) => (await q("SELECT access FROM dashboards WHERE id = $1", [id]))[0]?.access as string;
const srcAccess = async (id: string) => (await q("SELECT access FROM sources WHERE id = $1", [id]))[0]?.access as string;
const useOn = (src: string, who: string) => q("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use') ON CONFLICT DO NOTHING", [src, tok[who]!.id]);
const auditTexts = async () => (((await s.api("GET", "/api/v1/runs?kind=access&limit=200")).body.runs ?? []) as Any[]).map((e) => e.text as string);
const patchDash = (id: string, body: unknown, auth: Any = {}) => s.api("PATCH", `/api/v1/dashboards/${id}/access`, body, auth);
const patchSrc = (id: string, body: unknown, auth: Any = {}) => s.api("PATCH", `/api/v1/sources/${id}/access`, body, auth);
/** No dashboard is open on a restricted source: the invariant of design 18. */
const invariant = async () => (await q("SELECT d.id FROM dashboards d JOIN sources s ON s.id = d.source_id WHERE s.access = 'restricted' AND d.access = 'open'")).map((r: Any) => r.id);

/** A store session of the test that holds `sql` in a transaction until released. */
async function hold(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: DATABASE_URL });
  await c.connect();
  await c.query("BEGIN");
  await c.query(sql, args);
  return { release: async () => { await c.query("COMMIT"); await c.end(); } };
}
/** Waits until at least `k` sessions of the database wait on a lock. */
async function waiters(k: number, ms = 1500) {
  const end = Date.now() + ms;
  for (;;) {
    const n = (await q("SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()"))[0].n;
    if (n >= k) return n;
    if (Date.now() > end) return n;
    await new Promise((r) => setTimeout(r, 20));
  }
}

beforeAll(async () => {
  await createFixtures();
  // jobs need a channel: SMTP is configured (nothing is sent, the scheduler is off)
  s = await startService({ SMTP_HOST: "localhost", SMTP_PORT: "2525", SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test", RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "false", JOBS_MAX: "500" });
  crm = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  for (const [name, role] of [["owner", "editor"], ["editor", "editor"], ["viewer", "viewer"], ["demoted-owner", "editor"]] as const) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-rs-${name}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[name] = { token: t.body.token, id: t.body.id };
  }
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

describe("PATCH /dashboards/{id}/access", () => {
  it("The owner of an open dashboard restricts it: 200 with access, the owner still reads and edits, another editor gets 404; an unchanged mode writes no entry", async () => {
    const src = { id: crm, key: "crm" };
    const d = await newDash(src, "pt own restrict", "owner");
    const a0 = (await auditTexts()).length;
    const r = await patchDash(d, { mode: "restricted" }, as("owner"));
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
    expect(r.body.access).toEqual({ mode: "restricted", level: "manage" });
    expect((await s.api("GET", `/api/v1/dashboards/${d}`, undefined, as("owner"))).status).toBe(200);
    expect((await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: 1, dashboard: { version: 2, title: "pt own restrict", widgets: [] } }, as("owner"))).status).toBe(200);
    expect((await s.api("GET", `/api/v1/dashboards/${d}`, undefined, as("editor"))).status).toBe(404);
    expect((await auditTexts())[0]).toBe("Set dashboard pt own restrict to restricted");
    const again = await patchDash(d, { mode: "restricted" }, as("owner"));
    expect(again.status).toBe(200);
    expect((await auditTexts()).length, "one entry, none for the unchanged mode").toBe(a0 + 1);
    expect((await patchDash(d, { mode: "open" }, as("owner"))).status).toBe(200);
    expect((await auditTexts())[0]).toBe("Set dashboard pt own restrict to open");
  });

  it("needs manage (an edit grantee and a viewer get 403); the body is closed", async () => {
    const d = await newDash({ id: crm, key: "crm" }, "pt patch needs", "owner");
    const viewerManage = await patchDash(d, { mode: "restricted" }, as("viewer"));
    expect([viewerManage.status, viewerManage.body]).toEqual([403, { error: "forbidden" }]);
    const editorOpen = await patchDash(d, { mode: "restricted" }, as("editor"));
    expect([editorOpen.status, editorOpen.body], "an editor on an open dashboard has edit, not manage").toEqual([403, { error: "forbidden" }]);
    for (const b of [{}, { mode: "private" }, { mode: "restricted", restrictDashboards: true }, { mode: "restricted", extra: 1 }, { mode: 1 }]) {
      const r = await patchDash(d, b, as("owner"));
      expect(r.status, JSON.stringify(b)).toBe(400);
    }
    expect(await access(d)).toBe("open");
  });
});

describe("a restricted source is not exposed through a dashboard", () => {
  it("A use grantee creates a dashboard on an HR source (default open): restricted, the creator owns it, a viewer gets 404, PATCH open is 409 source_restricted (admin too)", async () => {
    const hr = await newSource("pt HR");
    expect((await patchSrc(hr.id, { mode: "restricted" })).status).toBe(200);
    await useOn(hr.id, "owner");
    const d = await newDash(hr, "pt hr dash", "owner");
    expect((await q("SELECT access, owner_id, owner_kind FROM dashboards WHERE id = $1", [d]))[0]).toEqual({ access: "restricted", owner_id: tok.owner!.id, owner_kind: "token" });
    expect((await s.api("GET", `/api/v1/dashboards/${d}`, undefined, as("viewer"))).status).toBe(404);
    for (const auth of [as("owner"), {}]) {
      const r = await patchDash(d, { mode: "open" }, auth);
      expect([r.status, r.body.error]).toEqual([409, "source_restricted"]);
    }
    expect(await access(d)).toBe("restricted");
    expect(await invariant()).toEqual([]);
  });

  it("POST /generate on a restricted source creates the dashboard restricted", async () => {
    const hr = await newSource("pt HR gen");
    await patchSrc(hr.id, { mode: "restricted" });
    await useOn(hr.id, "owner");
    s.script([json({ ...D, widgets: (D.widgets as Any[]).map((w) => ({ ...w, query: { ...w.query, source: hr.key } })) })]);
    const g = await s.api("POST", "/api/v1/generate", { sourceId: hr.id, request: "Leads per month" }, as("owner"));
    expect(g.status, JSON.stringify(g.body).slice(0, 200)).toBe(200);
    expect(g.body.dashboardId).toBeDefined();
    expect(await access(g.body.dashboardId)).toBe("restricted");
  });

  it("A move onto a restricted source: an empty dashboard moved by an editor with use on both is restricted afterwards", async () => {
    const hr = await newSource("pt HR move");
    await patchSrc(hr.id, { mode: "restricted" });
    await useOn(hr.id, "editor");
    const d = await newDash({ id: crm, key: "crm" }, "pt move", "editor");
    expect(await access(d)).toBe("open");
    const r = await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: 1, dashboard: { version: 2, title: "pt move", widgets: [] }, sourceId: hr.id }, as("editor"));
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
    expect(await access(d)).toBe("restricted");
    expect(await invariant()).toEqual([]);
  });

  it("Restricting a source with open dashboards: 409 dashboards_open with the list and the jobs at risk; restrictDashboards restricts all in one go with one entry each; back to open leaves them restricted", async () => {
    const src = await newSource("pt two open");
    const x = await newDash(src, "pt open x", "demoted-owner", [D.widgets.find((w: Any) => w.id === KPI)]);
    const y = await newDash(src, "pt open y");
    // the jobs at risk: one report by an editor who is not the owner, one by an owner token later demoted to viewer
    const r1 = await s.api("POST", "/api/v1/reports", { name: "pt r1", dashboardId: x, schedule: { frequency: "weekly", weekdays: [1], time: "08:30" }, timezone: "UTC", recipients: ["ops@example.test"] }, as("editor"));
    const r2 = await s.api("POST", "/api/v1/reports", { name: "pt r2", dashboardId: x, schedule: { frequency: "weekly", weekdays: [1], time: "08:30" }, timezone: "UTC", recipients: ["ops@example.test"] }, as("demoted-owner"));
    expect([r1.status, r2.status], JSON.stringify([r1.body, r2.body]).slice(0, 300)).toEqual([201, 201]);
    const jobsMade = 2;
    await q("UPDATE api_tokens SET role = 'viewer' WHERE id = $1", [tok["demoted-owner"]!.id]);
    expect((await patchSrc(src.id, { mode: "restricted" }, as("editor"))).status, "admin only").toBe(403);
    const refused = await patchSrc(src.id, { mode: "restricted" });
    expect(refused.status, JSON.stringify(refused.body)).toBe(409);
    expect(refused.body.error).toBe("dashboards_open");
    const list = [...refused.body.dashboards].sort((a: Any, b: Any) => a.title.localeCompare(b.title));
    expect(list).toEqual([{ id: x, title: "pt open x", jobs: jobsMade }, { id: y, title: "pt open y", jobs: 0 }]);
    expect(refused.body.jobs).toBe(jobsMade);
    expect(await srcAccess(src.id)).toBe("open");
    expect((await patchDash(x, { mode: "restricted", restrictDashboards: true })).status, "restrictDashboards only on the source").toBe(400);
    const a0 = await auditTexts();
    const ok = await patchSrc(src.id, { mode: "restricted", restrictDashboards: true });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.access).toEqual({ mode: "restricted", level: "admin" });
    expect([await srcAccess(src.id), await access(x), await access(y)]).toEqual(["restricted", "restricted", "restricted"]);
    const added = (await auditTexts()).slice(0, (await auditTexts()).length - a0.length);
    expect(added.sort()).toEqual(["Set dashboard pt open x to restricted", "Set dashboard pt open y to restricted", `Set source ${src.name} to restricted`].sort());
    expect((await patchSrc(src.id, { mode: "open" })).status).toBe(200);
    expect([await srcAccess(src.id), await access(x), await access(y)]).toEqual(["open", "restricted", "restricted"]);
    for (const b of [{ mode: "restricted", extra: 1 }, { mode: "nope" }, { mode: "restricted", restrictDashboards: "yes" }]) expect((await patchSrc(src.id, b)).status, JSON.stringify(b)).toBe(400);
  });
});

describe("races (design 18), with a lock of the test as the barrier, both orders", () => {
  for (let round = 1; round <= 3; round++) {
    it(`round ${round}: a create races a source restriction (restrictDashboards): the create committed first and was restricted, or it saw restricted`, async () => {
      // order A: the create holds its share lock on the source and waits on the dashboards table; the restriction waits on the create
      const a = await newSource(`pt race A ${round}`);
      await useOn(a.id, "editor");
      const tableA = await hold("LOCK TABLE dashboards IN SHARE MODE");
      const createA = s.api("POST", "/api/v1/dashboards", { sourceId: a.id, dashboard: { version: 2, title: `pt race A ${round}`, widgets: [] } }, as("editor"));
      expect(await waiters(1), "the barrier holds 1 waiting").toBeGreaterThanOrEqual(1);
      const restrictA = patchSrc(a.id, { mode: "restricted", restrictDashboards: true });
      expect(await waiters(2), "the barrier holds 2 waiting").toBeGreaterThanOrEqual(2);
      await tableA.release();
      const [cA, rA] = await Promise.all([createA, restrictA]);
      expect([cA.status, rA.status], JSON.stringify([cA.body, rA.body]).slice(0, 300)).toEqual([201, 200]);
      expect(await access(cA.body.id), "committed first, then restricted by the admin's request").toBe("restricted");
      // order B: the restriction holds the source and waits on a dashboard row; the create waits on the source
      const b = await newSource(`pt race B ${round}`);
      await useOn(b.id, "editor");
      const existing = await newDash(b, `pt race B existing ${round}`);
      const rowB = await hold("SELECT 1 FROM dashboards WHERE id = $1 FOR UPDATE", [existing]);
      const restrictB = patchSrc(b.id, { mode: "restricted", restrictDashboards: true });
      expect(await waiters(1), "the barrier holds 1 waiting").toBeGreaterThanOrEqual(1);
      const createB = s.api("POST", "/api/v1/dashboards", { sourceId: b.id, dashboard: { version: 2, title: `pt race B ${round}`, widgets: [] } }, as("editor"));
      expect(await waiters(2), "the barrier holds 2 waiting").toBeGreaterThanOrEqual(2);
      await rowB.release();
      const [rB, cB] = await Promise.all([restrictB, createB]);
      expect([rB.status, cB.status], JSON.stringify([rB.body, cB.body]).slice(0, 300)).toEqual([200, 201]);
      expect(await access(cB.body.id), "saw restricted and was created restricted").toBe("restricted");
      expect(await invariant()).toEqual([]);
    }, 60_000);

    it(`round ${round}: a dashboard opened while its source is restricted: the dashboard stays restricted or the source PATCH is 409 dashboards_open`, async () => {
      // order A: the owner's open holds the source (share) and waits on its dashboard row; the restriction waits
      const a = await newSource(`pt open race A ${round}`);
      const dA = await newDash(a, `pt open race A ${round}`, "owner");
      await patchDash(dA, { mode: "restricted" }, as("owner"));
      const rowA = await hold("SELECT 1 FROM dashboards WHERE id = $1 FOR UPDATE", [dA]);
      const openA = patchDash(dA, { mode: "open" }, as("owner"));
      expect(await waiters(1), "the barrier holds 1 waiting").toBeGreaterThanOrEqual(1);
      const restrictA = patchSrc(a.id, { mode: "restricted" });
      expect(await waiters(2), "the barrier holds 2 waiting").toBeGreaterThanOrEqual(2);
      await rowA.release();
      const [oA, rA] = await Promise.all([openA, restrictA]);
      expect(oA.status, JSON.stringify(oA.body)).toBe(200);
      expect([rA.status, rA.body.error], "the dashboard was opened first, so the source is refused").toEqual([409, "dashboards_open"]);
      // order B: the restriction holds the source and waits on another open dashboard's row; the owner's open waits
      const b = await newSource(`pt open race B ${round}`);
      const dB = await newDash(b, `pt open race B ${round}`, "owner");
      await patchDash(dB, { mode: "restricted" }, as("owner"));
      const other = await newDash(b, `pt open race B other ${round}`);
      const rowB = await hold("SELECT 1 FROM dashboards WHERE id = $1 FOR UPDATE", [other]);
      const restrictB = patchSrc(b.id, { mode: "restricted", restrictDashboards: true });
      expect(await waiters(1), "the barrier holds 1 waiting").toBeGreaterThanOrEqual(1);
      const openB = patchDash(dB, { mode: "open" }, as("owner"));
      expect(await waiters(2), "the barrier holds 2 waiting").toBeGreaterThanOrEqual(2);
      await rowB.release();
      const [rB, oB] = await Promise.all([restrictB, openB]);
      expect(rB.status, JSON.stringify(rB.body)).toBe(200);
      expect([oB.status, oB.body.error], "the source was restricted first, so the open is refused").toEqual([409, "source_restricted"]);
      expect(await access(dB)).toBe("restricted");
      expect(await invariant()).toEqual([]);
    }, 60_000);
  }
});
