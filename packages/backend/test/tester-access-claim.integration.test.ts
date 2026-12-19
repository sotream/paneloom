import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { waitFor, withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box tests of per-resource-access 1f (#403: jobs re-authorized at every claim, row J), written by the tester from
 * resource-access "Jobs are re-authorized at every claim" (and per-resource-access-corrections: "Only restricted
 * dashboards are checked", "A NULL stored role", "A token ignores the stored role", "An unknown creator kind fails
 * closed", "A non-admin change does not refresh the stamp", "Resuming", "The paused view", "The sentence", "Nothing
 * personal"), the jobs-api delta and the 1f note. Claims are made due with SQL (`next_run_at = now()`) and the scheduler
 * picks them up within a tick. security-before-public: the creator's role and groups are read live from `people` (the stamp no longer decides) and open dashboards are checked too;
 * the `it.fails` tests encode that and fail until it is merged (remove `.fails` then). Token roles and `restricted` are set with SQL: there is no route for either.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let smtp: FakeSmtp;
let issuer: FakeIssuer;
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const tok: Record<string, { token: string; id: string }> = {};
let sourceId = "";
const KPI = (D.widgets as Any[]).find((w) => w.component === "KpiCard").id as string;
const person = (sub: string, groups: string[]) => issuer.token({ sub, name: `Person ${sub}`, groups });
const newDash = async (title: string, auth: Any = {}) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title } }, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body.id as string;
};
// a condition that is never met: a run writes a record and sends nothing
const alert = async (dashboardId: string, auth: Any = {}) => {
  const r = await s.api("POST", "/api/v1/alerts", { name: `pt ${Math.random().toString(36).slice(2, 8)}`, dashboardId, widgetId: KPI, condition: { operator: "lt", threshold: -1 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"] }, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body.id as string;
};
const restrict = (id: string) => q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [id]);
const grant = (id: string, kind: string, principal: string, level: string) => q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, $2, $3, $4) ON CONFLICT (dashboard_id, principal_kind, principal_id) DO UPDATE SET level = EXCLUDED.level", [id, kind, principal, level]);
const role = (who: string, r: string) => q("UPDATE api_tokens SET role = $1 WHERE id = $2", [r, tok[who]!.id]);
// The creator's live role and groups: the claim reads `people` (as of the last sign-in), not the stamp on the job. `groups` is left alone where the column does not exist yet.
const live = async (jobId: string, r: string | null, groups?: string[]) => {
  const pid = (await q("SELECT created_by_id FROM jobs WHERE id = $1", [jobId]))[0].created_by_id as string;
  await q("UPDATE people SET role = $1 WHERE id = $2", [r, pid]);
  if (groups && (await q("SELECT 1 FROM information_schema.columns WHERE table_name = 'people' AND column_name = 'groups'")).length) await q("UPDATE people SET groups = $1 WHERE id = $2", [groups, pid]);
};
const due = (ids: string[]) => q("UPDATE jobs SET next_run_at = now() - interval '1 second' WHERE id = ANY($1::uuid[])", [ids]);
const view = async (id: string) => (await s.api("GET", `/api/v1/alerts/${id}`)).body;
const scheduledRuns = async (id: string) => ((await s.api("GET", `/api/v1/alerts/${id}/runs`)).body.runs as Any[]).filter((r) => r.trigger === "scheduled").length;
const jobAudit = async () => (await s.api("GET", "/api/v1/runs?kind=job&limit=200")).body.runs as Any[];
const mk = async (name: string, role: string) => {
  const t = await s.api("POST", "/api/v1/tokens", { name: `pt-${name}`, role, expiresInDays: 1 });
  expect(t.status, JSON.stringify(t.body)).toBe(201);
  tok[name] = { token: t.body.token, id: t.body.id };
  return { token: t.body.token };
};

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({
    AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform",
    SMTP_HOST: "localhost", SMTP_PORT: String(smtp.port), SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test",
    RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "true", JOBS_MAX: "500",
  });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
  smtp?.close();
  await issuer?.close();
});

describe("the claim re-checks the creator's live level on an open or restricted dashboard", () => {
  const expectPaused: Record<string, string> = {};
  const expectRuns: Record<string, string> = {};
  let audit0 = 0;
  const before: Record<string, Any> = {};
  let mails0 = 0;
  let owned = "";

  beforeAll(async () => {
    const grantee = await mk("grantee", "editor");
    const lowered = await mk("lowered", "editor");
    const owner = await mk("owner", "editor");
    const demotedOwner = await mk("demoted-owner", "editor");
    const demotedGrantee = await mk("demoted-grantee", "editor");
    const adminTok = await mk("admin-tok", "admin");
    const nullRoleTok = await mk("null-role-tok", "editor");
    const openTok = await mk("open-tok", "editor");
    const openOkTok = await mk("open-ok-tok", "editor");

    // the grant revoked
    const d1 = await newDash("pt revoked");
    const j1 = await alert(d1, grantee);
    await restrict(d1);
    expectPaused["the grant revoked (none left)"] = j1;
    // the grant lowered to view on the same row
    const d2 = await newDash("pt lowered");
    const j2 = await alert(d2, lowered);
    await restrict(d2);
    await grant(d2, "token", tok.lowered!.id, "view");
    expectPaused["the grant lowered to view"] = j2;
    // an owner's job survives the grants being removed
    owned = await newDash("pt owner", owner);
    const j3 = await alert(owned, owner);
    await restrict(owned);
    expectRuns["the owner, no grant at all"] = j3;
    // an owner token demoted
    const d4 = await newDash("pt demoted owner", demotedOwner);
    const j4 = await alert(d4, demotedOwner);
    await restrict(d4);
    await role("demoted-owner", "viewer");
    expectPaused["an owner token demoted to viewer"] = j4;
    // a grantee token demoted
    const d5 = await newDash("pt demoted grantee");
    const j5 = await alert(d5, demotedGrantee);
    await restrict(d5);
    await grant(d5, "token", tok["demoted-grantee"]!.id, "edit");
    await role("demoted-grantee", "viewer");
    expectPaused["a grantee token with edit demoted to viewer"] = j5;
    // an admin token demoted
    const d6 = await newDash("pt demoted admin");
    const j6 = await alert(d6, adminTok);
    await restrict(d6);
    await role("admin-tok", "viewer");
    expectPaused["an admin token demoted to viewer"] = j6;
    // a token ignores the stored role
    const d7 = await newDash("pt null role token", nullRoleTok);
    const j7 = await alert(d7, nullRoleTok);
    await restrict(d7);
    await q("UPDATE jobs SET created_by_role = NULL WHERE id = $1", [j7]);
    expectRuns["an editor token owner with created_by_role NULL"] = j7;
    // open dashboards are checked too
    const d8 = await newDash("pt open demoted");
    const j8 = await alert(d8, openTok);
    await role("open-tok", "viewer");
    expectPaused["an open dashboard, the creator token demoted"] = j8;
    const d8b = await newDash("pt open editor");
    expectRuns["an open dashboard, the creator token still editor"] = await alert(d8b, openOkTok);
    // an unknown creator kind fails closed
    const d9 = await newDash("pt unknown kind");
    const j9 = await alert(d9);
    await restrict(d9);
    await q("UPDATE jobs SET created_by_kind = NULL WHERE id = $1", [j9]);
    expectPaused["created_by_kind NULL"] = j9;
    const d9b = await newDash("pt kind job");
    const j9b = await alert(d9b);
    await restrict(d9b);
    await q("UPDATE jobs SET created_by_kind = 'job' WHERE id = $1", [j9b]);
    expectPaused["created_by_kind job"] = j9b;
    // persons: groups stored with the job; a person whose stored role is NULL
    const pFin = person("pt-fin", ["analytics", "finance"]);
    const pNo = person("pt-nofin", ["analytics"]);
    const d10 = await newDash("pt groups");
    const j10 = await alert(d10, { token: pFin });
    const j11 = await alert(d10, { token: pNo });
    await restrict(d10);
    await grant(d10, "group", "finance", "edit");
    expectRuns["a person whose stored group has edit"] = j10;
    expectPaused["a person without the group"] = j11;
    // the creator's role and groups are read from `people` at the claim; the stamp on the job does not decide
    const p12 = person("pt-owner-null", ["analytics"]);
    const d12 = await newDash("pt person owner", { token: p12 });
    const j12 = await alert(d12, { token: p12 });
    await restrict(d12);
    await live(j12, null);
    expectPaused["a person owner whose people.role is NULL, restricted"] = j12;
    const p12b = person("pt-owner-viewer", ["analytics"]);
    const d12b = await newDash("pt person owner viewer", { token: p12b });
    const j12b = await alert(d12b, { token: p12b });
    await restrict(d12b);
    await live(j12b, "viewer");
    expectPaused["a person owner whose people.role is viewer, restricted"] = j12b;
    const p13 = person("pt-open-null", ["analytics"]);
    const d13 = await newDash("pt person owner open", { token: p13 });
    const j13 = await alert(d13, { token: p13 });
    await live(j13, null);
    expectPaused["a person whose people.role is NULL, open dashboard"] = j13;
    const p13b = person("pt-open-viewer", ["analytics"]);
    const d13b = await newDash("pt person open viewer", { token: p13b });
    const j13b = await alert(d13b, { token: p13b });
    await live(j13b, "viewer");
    expectPaused["a person whose people.role is viewer, open dashboard"] = j13b;
    const p13c = person("pt-open-editor", ["analytics"]);
    const d13c = await newDash("pt person open editor", { token: p13c });
    expectRuns["a person editor, open dashboard"] = await alert(d13c, { token: p13c });
    // stamp says viewer, live row says editor: runs; stamp says editor, live row says viewer: pauses
    const p14 = person("pt-stamp-viewer", ["analytics"]);
    const d14 = await newDash("pt stamp viewer", { token: p14 });
    const j14 = await alert(d14, { token: p14 });
    await restrict(d14);
    await q("UPDATE jobs SET created_by_role = 'viewer' WHERE id = $1", [j14]);
    expectRuns["a stamp of viewer, people.role editor"] = j14;
    const p15 = person("pt-stamp-editor", ["analytics"]);
    const d15 = await newDash("pt stamp editor", { token: p15 });
    const j15 = await alert(d15, { token: p15 });
    await restrict(d15);
    await q("UPDATE jobs SET created_by_role = 'editor' WHERE id = $1", [j15]);
    await live(j15, "viewer");
    expectPaused["a stamp of editor, people.role viewer"] = j15;
    // groups: the live row decides, not the stamp
    const p16 = person("pt-gain-fin", ["analytics"]);
    const d16 = await newDash("pt gained group");
    const j16 = await alert(d16, { token: p16 });
    await restrict(d16);
    await grant(d16, "group", "finance", "edit");
    await live(j16, "editor", ["analytics", "finance"]);
    expectRuns["a person whose live groups gained finance (stamp has none)"] = j16;
    const p17 = person("pt-lose-fin", ["analytics", "finance"]);
    const d17 = await newDash("pt lost group");
    const j17 = await alert(d17, { token: p17 });
    await restrict(d17);
    await grant(d17, "group", "finance", "edit");
    await live(j17, "editor", ["analytics"]);
    expectPaused["a person whose live groups lost finance (stamp has it)"] = j17;

    for (const id of Object.values(expectPaused)) before[id] = await view(id);
    audit0 = (await jobAudit()).length;
    mails0 = smtp.messages.length;
    await due([...Object.values(expectPaused), ...Object.values(expectRuns)]);
    // the due time the claim sees: the paused view keeps it
    for (const id of Object.values(expectPaused)) before[id].nextRunAt = (await q("SELECT next_run_at FROM jobs WHERE id = $1", [id]))[0].next_run_at.toISOString();
    await waitFor(async () => {
      for (const id of Object.values(expectPaused)) if ((await view(id)).disabledReason !== "access_lost") return false;
      for (const id of Object.values(expectRuns)) if ((await scheduledRuns(id)) < 1) return false;
      return true;
    }, 90_000).catch(() => undefined);
  }, 180_000);

  it.fails("each case pauses with access_lost or runs, as the spec says", async () => {
    const got: Record<string, string> = {};
    const want: Record<string, string> = {};
    for (const [k, id] of Object.entries(expectPaused)) {
      const v = await view(id);
      got[k] = `${v.enabled}/${v.disabledReason ?? "-"}/${await scheduledRuns(id)}`;
      want[k] = "false/access_lost/0";
    }
    for (const [k, id] of Object.entries(expectRuns)) {
      const v = await view(id);
      got[k] = `${v.enabled}/${v.disabledReason ?? "-"}/${(await scheduledRuns(id)) > 0 ? "ran" : "no run"}`;
      want[k] = "true/-/ran";
    }
    expect(got).toEqual(want);
  });

  it.fails("a pause sends nothing and writes exactly one job entry per job, the fixed sentence with no id, group or email", async () => {
    expect(smtp.messages.length - mails0, "nothing sent").toBe(0);
    const entries = (await jobAudit()).slice(0, (await jobAudit()).length - audit0);
    const pauses = entries.filter((e) => /Paused job/.test(e.text ?? ""));
    expect(pauses).toHaveLength(Object.keys(expectPaused).length);
    for (const e of pauses) {
      expect(e.text).toBe("Paused job alert: access_lost");
      expect(JSON.stringify(e.text)).not.toMatch(/finance|analytics|@|u_[0-9a-f]{8}|[0-9a-f]{8}-[0-9a-f]{4}/);
    }
  });

  it.fails("The paused view keeps what it had: nextRunAt, state, stateSince, lastCheckedAt, lastValue and lastErrorClass are those of before the claim", async () => {
    for (const [k, id] of Object.entries(expectPaused)) {
      const b = before[id];
      const a = await view(id);
      for (const f of ["nextRunAt", "state", "stateSince", "lastCheckedAt", "lastValue", "lastErrorClass"]) expect(a[f], `${k}: ${f}`).toEqual(b[f]);
    }
  });

  it("The paused view: enabled false, disabledReason access_lost, the nextRunAt it had (past), createdBy kind and label only", async () => {
    const v = await view(expectPaused["the grant revoked (none left)"]!);
    expect(v.enabled).toBe(false);
    expect(v.disabledReason).toBe("access_lost");
    expect(typeof v.nextRunAt).toBe("string");
    expect(Date.parse(v.nextRunAt)).toBeLessThan(Date.now());
    expect(Object.keys(v.createdBy).sort()).toEqual(["kind", "label"]);
    expect(JSON.stringify(v)).not.toMatch(/created_by_groups|createdByGroups|created_by_role|createdByRole|"groups"/);
  });
});

describe("resuming and the creator stamp", () => {
  it("an edit holder resumes (200) and the next claim re-pauses with one new entry; an admin PATCH restamps the creator (audit lists creator) and the next claim runs", async () => {
    const lost = await mk("lost", "editor");
    const keeper = await mk("keeper", "editor");
    const d = await newDash("pt resume");
    const j = await alert(d, lost);
    await restrict(d);
    await grant(d, "token", tok.keeper!.id, "edit");
    await due([j]);
    await waitFor(async () => (await view(j)).disabledReason === "access_lost", 30_000);
    const n0 = (await jobAudit()).filter((e) => e.text === "Paused job alert: access_lost").length;
    // a non-admin PATCH never restamps
    const stamp0 = (await q("SELECT created_by_id, created_by_kind, created_by_role, created_by_groups FROM jobs WHERE id = $1", [j]))[0];
    const r = await s.api("PATCH", `/api/v1/alerts/${j}`, { enabled: true, name: "pt resumed" }, keeper);
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
    expect((await q("SELECT created_by_id, created_by_kind, created_by_role, created_by_groups FROM jobs WHERE id = $1", [j]))[0]).toEqual(stamp0);
    expect(JSON.stringify((await jobAudit()).slice(0, 3)), "a non-admin change lists no creator").not.toMatch(/creator/);
    await due([j]);
    await waitFor(async () => (await view(j)).disabledReason === "access_lost", 30_000);
    expect((await jobAudit()).filter((e) => e.text === "Paused job alert: access_lost").length).toBe(n0 + 1);
    // the admin's no-op PATCH (only enabled) restamps
    const a = await s.api("PATCH", `/api/v1/alerts/${j}`, { enabled: true });
    expect(a.status).toBe(200);
    const stamp1 = (await q("SELECT created_by_id, created_by_kind FROM jobs WHERE id = $1", [j]))[0];
    expect(stamp1).toEqual({ created_by_id: "static", created_by_kind: "static" });
    expect(JSON.stringify((await jobAudit()).slice(0, 3)), "the admin change lists creator").toMatch(/creator/);
    const runs0 = await scheduledRuns(j);
    await due([j]);
    await waitFor(async () => (await scheduledRuns(j)) > runs0, 30_000);
    expect((await view(j)).enabled).toBe(true);
  }, 120_000);
});

describe("row J: the job routes need edit by the caller", () => {
  it("hidden equals unknown (404), view is 403, and a body error comes after the access check", async () => {
    const ed = await mk("rowj", "editor");
    const d = await newDash("pt row j");
    const j = await alert(d);
    await restrict(d);
    const UNKNOWN = "00000000-0000-4000-8000-0000000000cc";
    const calls: [string, string, unknown?][] = [["GET", ""], ["PATCH", "", { name: "x" }], ["PATCH", "", { nope: 1 }], ["DELETE", ""], ["GET", "/runs"]];
    for (const [m, p, b] of calls) {
      const hidden = await s.api(m, `/api/v1/alerts/${j}${p}`, b, ed);
      const unknown = await s.api(m, `/api/v1/alerts/${UNKNOWN}${p}`, b, ed);
      expect([hidden.status, hidden.body], `${m} ${p} ${JSON.stringify(b)}`).toEqual([unknown.status, unknown.body]);
      expect(hidden.body.error, `${m} ${p}`).toBe("alert_not_found");
    }
    await grant(d, "token", tok.rowj!.id, "view");
    for (const [m, p, b] of calls) {
      const r = await s.api(m, `/api/v1/alerts/${j}${p}`, b, ed);
      expect([r.status, r.body], `${m} ${p} ${JSON.stringify(b)}`).toEqual([403, { error: "forbidden" }]);
    }
    expect((await view(j)).name, "nothing changed").not.toBe("x");
    await grant(d, "token", tok.rowj!.id, "edit");
    expect((await s.api("GET", `/api/v1/alerts/${j}`, undefined, ed)).status).toBe(200);
    expect((await s.api("PATCH", `/api/v1/alerts/${j}`, { nope: 1 }, ed)).status, "with edit the body is checked").toBe(400);
  });
});

// per-resource-access-corrections area 5: the cases the files above leave open
describe("the stamp of a person: only an admin PATCH rewrites it", () => {
  const stamp = async (id: string) => (await q("SELECT created_by_kind, created_by_role, created_by_groups FROM jobs WHERE id = $1", [id]))[0];

  it("A non-admin change does not refresh the stamp: the creator signs in again with finance (which has edit) and changes the name, another edit holder too; the groups stay those of creation and the claim pauses", async () => {
    const d = await newDash("pt person stamp");
    const j = await alert(d, { token: person("pt-later-fin", ["analytics"]) });
    const ctl = await alert(d, { token: person("pt-fin-at-start", ["analytics", "finance"]) });
    const other = await mk("stamp-other", "editor");
    await restrict(d);
    await grant(d, "group", "finance", "edit");
    await grant(d, "token", tok["stamp-other"]!.id, "edit");
    const s0 = await stamp(j);
    expect(s0.created_by_kind).toBe("user");
    expect(s0.created_by_groups, "the groups of the creation sign-in").not.toContain("finance");
    // the creator, now in finance, has edit through the group and may PATCH; the stamp is not refreshed
    const own = await s.api("PATCH", `/api/v1/alerts/${j}`, { name: "pt renamed by creator" }, { token: person("pt-later-fin", ["analytics", "finance"]) });
    expect(own.status, JSON.stringify(own.body).slice(0, 200)).toBe(200);
    expect(await stamp(j), "the creator's own non-admin PATCH").toEqual(s0);
    const by = await s.api("PATCH", `/api/v1/alerts/${j}`, { name: "pt renamed by other" }, other);
    expect(by.status).toBe(200);
    expect(await stamp(j), "another edit holder's PATCH").toEqual(s0);
    await due([j, ctl]);
    await waitFor(async () => (await view(j)).disabledReason === "access_lost" && (await scheduledRuns(ctl)) > 0, 90_000);
    expect((await view(ctl)).enabled, "the control created with finance runs").toBe(true);
    expect(await scheduledRuns(j)).toBe(0);
  }, 150_000);

  it("Resuming by a person admin: the stamp becomes the admin's kind, role and groups, and the next claim runs", async () => {
    const lost = await mk("lost-p", "editor");
    const d = await newDash("pt admin restamp");
    const j = await alert(d, lost);
    await restrict(d);
    await due([j]);
    await waitFor(async () => (await view(j)).disabledReason === "access_lost", 90_000);
    const r = await s.api("PATCH", `/api/v1/alerts/${j}`, { enabled: true }, { token: person("pt-admin-p", ["platform", "ops"]) });
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
    const st = await stamp(j);
    expect(st.created_by_kind).toBe("user");
    expect(st.created_by_role).toBe("admin");
    expect([...st.created_by_groups].sort()).toEqual(["ops", "platform"]);
    expect((await view(j)).createdBy, "the view holds kind and label only").toEqual({ kind: "user", label: expect.any(String) });
    const runs0 = await scheduledRuns(j);
    await due([j]);
    await waitFor(async () => (await scheduledRuns(j)) > runs0, 90_000);
    expect((await view(j)).enabled).toBe(true);
  }, 200_000);
});

describe("Test applies the claim rule to the creator (open or restricted); Run now does not", () => {
  const ACCESS_LOST = { error: "access_lost", message: "The creator of this job no longer has access to its dashboard." };
  const test = (id: string) => s.api("POST", `/api/v1/alerts/${id}/test`, {});
  const run = (id: string) => s.api("POST", `/api/v1/alerts/${id}/run`, {});

  it.fails("409 access_lost for a NULL kind, the kind job, a person owner whose people.role is NULL or viewer (open or restricted) and a demoted token, open or restricted; 200 for a token owner with a NULL stored role and for an editor person on an open dashboard", async () => {
    const pn = person("pt-test-null", ["analytics"]);
    const pv = person("pt-test-viewer", ["analytics"]);
    const po = person("pt-test-open", ["analytics"]);
    const pe = person("pt-test-open-editor", ["analytics"]);
    await mk("t-demoted", "editor");
    await mk("t-nullrole", "editor");
    await mk("t-open", "editor");
    const cases: [string, number, () => Promise<string>][] = [
      ["created_by_kind NULL", 409, async () => { const d = await newDash("pt t kind null"); const j = await alert(d); await restrict(d); await q("UPDATE jobs SET created_by_kind = NULL WHERE id = $1", [j]); return j; }],
      ["created_by_kind job", 409, async () => { const d = await newDash("pt t kind job"); const j = await alert(d); await restrict(d); await q("UPDATE jobs SET created_by_kind = 'job' WHERE id = $1", [j]); return j; }],
      ["a person owner, role NULL", 409, async () => { const d = await newDash("pt t p null", { token: pn }); const j = await alert(d, { token: pn }); await restrict(d); await live(j, null); return j; }],
      ["a person owner, role viewer", 409, async () => { const d = await newDash("pt t p viewer", { token: pv }); const j = await alert(d, { token: pv }); await restrict(d); await live(j, "viewer"); return j; }],
      ["an owner token demoted to viewer", 409, async () => { const a = { token: tok["t-demoted"]!.token }; const d = await newDash("pt t demoted", a); const j = await alert(d, a); await restrict(d); await role("t-demoted", "viewer"); return j; }],
      ["a token owner, created_by_role NULL", 200, async () => { const a = { token: tok["t-nullrole"]!.token }; const d = await newDash("pt t tok null", a); const j = await alert(d, a); await restrict(d); await q("UPDATE jobs SET created_by_role = NULL WHERE id = $1", [j]); return j; }],
      ["a token demoted to viewer, open dashboard", 409, async () => { const a = { token: tok["t-open"]!.token }; const d = await newDash("pt t open"); const j = await alert(d, a); await role("t-open", "viewer"); return j; }],
      ["a person, people.role NULL, open dashboard", 409, async () => { const d = await newDash("pt t open p null", { token: po }); const j = await alert(d, { token: po }); await live(j, null); return j; }],
      ["a person editor, open dashboard", 200, async () => { const d = await newDash("pt t open p editor", { token: pe }); return alert(d, { token: pe }); }],
    ];
    const got: Record<string, unknown> = {};
    const want: Record<string, unknown> = {};
    for (const [name, status, make] of cases) {
      const j = await make();
      const mails0 = smtp.messages.length;
      const t = await test(j);
      got[name] = status === 409 ? [t.status, t.body, smtp.messages.length - mails0] : t.status;
      want[name] = status === 409 ? [409, ACCESS_LOST, 0] : 200;
      const r = await run(j);
      got[`${name}: Run now`] = r.status;
      want[`${name}: Run now`] = 200;
    }
    expect(got).toEqual(want);
  }, 120_000);
});

describe("not tested here", () => {
  it.todo("the re-check before an in-slot retry (needs a transient failure and a grant change inside the 30 s retry window)");
});
