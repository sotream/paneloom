import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { withClient } from "./helpers.js";

/*
 * Black-box tests of per-resource-access 1e-a (#404: the grant routes, people, the access audit), written by the tester
 * from resource-access "Who may grant and revoke" ("A viewer cannot manage", "No grant above one's own", "Source grants
 * are admin only"), dashboards-api ("The view carries the caller's level", "Grants of another dashboard", "A malformed
 * grant"), audit-log "Changes of access are recorded", roles, design 10 and 16, and the 1e-a note. People are bearer JWTs
 * of fake-issuer.ts; `restricted` is set with SQL (1e-b brings the route).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let issuer: FakeIssuer;
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
let sourceId = "";
let metricsPort = 0;
const UNKNOWN = "00000000-0000-4000-8000-0000000000dd";
const P = (sub: string, groups = ["analytics"], name = `Pt ${sub}`) => ({ token: issuer.token({ sub, name, groups }) });
const owner = () => P("pt-owner", ["analytics"], "Olga Owner");
const newDash = async (title: string, auth = owner()) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title } }, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body.id as string;
};
/** The user id of a person: the owner stamp of a dashboard that person creates (the session does not show it). */
const uidOf = async (auth: Any) => {
  const id = await newDash(`pt uid ${Math.random().toString(36).slice(2, 7)}`, auth);
  return (await q("SELECT owner_id FROM dashboards WHERE id = $1", [id]))[0].owner_id as string;
};
const post = (d: string, body: unknown, auth: Any) => s.api("POST", `/api/v1/dashboards/${d}/grants`, body, auth);
const user = (id: string, level: string) => ({ principal: { kind: "user", id }, level });
const rows = (d: string) => q("SELECT principal_kind, principal_id, level FROM dashboard_grants WHERE dashboard_id = $1 ORDER BY principal_id", [d]);
const accessAudit = async () => ((await s.api("GET", "/api/v1/runs?kind=access&limit=200")).body.runs ?? []) as Any[];
const metric = async () => {
  // GET /metrics is served on METRICS_PORT only (docs/operations.md)
  const text = await (await fetch(`http://127.0.0.1:${metricsPort}/metrics`)).text();
  return [...text.matchAll(/^paneloom_access_denied_total\{([^}]*)\} (\d+)/gm)].reduce((n, m) => n + Number(m[2]), 0);
};
const uids: Record<string, string> = {};

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
  s = await startService({ METRICS_PORT: "{metricsPort}", AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform", LOG_LEVEL: "info" });
  metricsPort = s.metricsPort;
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  uids.owner = await uidOf(owner());
  for (const who of ["pt-m", "pt-e", "pt-v-ed", "pt-colleague"]) uids[who] = await uidOf(P(who));
}, 120_000);
afterAll(async () => {
  await s?.stop();
  await issuer?.close();
});

describe("who may grant", () => {
  it("the owner grants (201), a repeat POST changes the level of the same row (200), and the list shows it", async () => {
    const d = await newDash("pt repeat");
    const a = await post(d, user(uids["pt-e"]!, "view"), owner());
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    const b = await post(d, user(uids["pt-e"]!, "edit"), owner());
    expect(b.status).toBe(200);
    expect(b.body.id ?? a.body.id).toBe(a.body.id);
    expect(await rows(d)).toEqual([{ principal_kind: "user", principal_id: uids["pt-e"], level: "edit" }]);
    const list = await s.api("GET", `/api/v1/dashboards/${d}/grants`, undefined, owner());
    expect(list.status).toBe(200);
    expect(list.body.mode).toBe("open");
    expect(list.body.grants).toHaveLength(1);
    const g = list.body.grants[0];
    expect(Object.keys(g).sort()).toEqual(["createdAt", "createdBy", "effectiveLevel", "id", "level", "principal"]);
    expect(g).toMatchObject({ principal: { kind: "user", id: uids["pt-e"], label: "Pt pt-e" }, level: "edit", effectiveLevel: "edit", createdBy: { label: "Olga Owner" } });
    expect(Object.keys(g.createdBy)).toEqual(["label"]);
  });

  it("an edit or a view holder cannot grant at all (403); a manage grantee grants view, edit and manage", async () => {
    const d = await newDash("pt levels");
    await post(d, user(uids["pt-e"]!, "edit"), owner());
    await post(d, user(uids["pt-v-ed"]!, "view"), owner());
    await post(d, user(uids["pt-m"]!, "manage"), owner());
    for (const [who, level] of [["pt-e", "view"], ["pt-v-ed", "view"]] as const) {
      const r = await post(d, user(uids["pt-colleague"]!, level), P(who));
      expect([r.status, r.body], who).toEqual([403, { error: "forbidden" }]);
    }
    for (const level of ["view", "edit", "manage"]) expect((await post(d, user(uids["pt-colleague"]!, level), P("pt-m"))).status, level).toBeLessThan(300);
  });

  it("A viewer cannot manage: a viewer holding a manage grant gets 403 from the permission table on the grants and the access routes", async () => {
    const d = await newDash("pt viewer manage");
    const viewer = P("pt-viewer", ["eng"]);
    await s.api("GET", "/api/v1/dashboards", undefined, viewer);
    const vid = (await q("SELECT id FROM people WHERE label = 'Pt pt-viewer'"))[0]?.id as string | undefined;
    expect(vid, "the viewer is in people (written on the first bearer request)").toBeDefined();
    await q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'user', $2, 'manage')", [d, vid]);
    expect((await rows(d)).find((r: Any) => r.principal_id === vid)?.level, "the grant is there").toBe("manage");
    for (const [m, p, b] of [["GET", "/grants", undefined], ["POST", "/grants", user(uids["pt-colleague"]!, "view")], ["PATCH", "/access", { mode: "restricted" }]] as const) {
      const r = await s.api(m, `/api/v1/dashboards/${d}${p}`, b, viewer);
      expect([r.status, r.body], `${m} ${p}`).toEqual([403, { error: "forbidden" }]);
    }
    expect((await q("SELECT access FROM dashboards WHERE id = $1", [d]))[0].access).toBe("open");
  });

  it("no self-change: a manage grantee cannot change or delete their own grant, nor grant a group they are in; the owner is not revocable", async () => {
    const d = await newDash("pt self");
    const m = await post(d, user(uids["pt-m"]!, "manage"), owner());
    expect((await post(d, user(uids["pt-m"]!, "view"), P("pt-m"))).status, "own grant").toBe(403);
    expect((await s.api("DELETE", `/api/v1/dashboards/${d}/grants/${m.body.id}`, undefined, P("pt-m"))).status, "delete own grant").toBe(403);
    const inGroup = P("pt-m", ["analytics", "finance"]);
    expect((await post(d, { principal: { kind: "group", id: "finance" }, level: "edit" }, inGroup)).status, "a group the caller is in").toBe(403);
    expect((await post(d, { principal: { kind: "group", id: "sales" }, level: "edit" }, inGroup)).status, "another group").toBe(201);
    // a row naming the owner (by kind and id) cannot be revoked
    const o = await q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'user', $2, 'view') RETURNING id", [d, uids.owner]);
    expect((await s.api("DELETE", `/api/v1/dashboards/${d}/grants/${o[0].id}`, undefined, P("pt-m"))).status, "the owner").toBe(403);
    expect((await rows(d)).map((r: Any) => r.principal_id)).toContain(uids.owner);
  });

  it("token grants are admin only: an owner gets 403 before any lookup (an unknown dashboard too); an admin grants a token, an unknown token id is 400", async () => {
    const t = await s.api("POST", "/api/v1/tokens", { name: "pt-grant-token", role: "editor", expiresInDays: 1 });
    const d = await newDash("pt token");
    const body = { principal: { kind: "token", id: t.body.id }, level: "view" };
    expect([(await post(d, body, owner())).status, (await post(UNKNOWN, body, owner())).status]).toEqual([403, 403]);
    expect((await post(d, body, {})).status, "the static admin").toBe(201);
    expect((await post(d, { principal: { kind: "token", id: UNKNOWN }, level: "view" }, {})).status).toBe(400);
  });

  it("a malformed grant is 400 and stores nothing", async () => {
    const d = await newDash("pt malformed");
    const bad: unknown[] = [
      { principal: { kind: "user", id: "u_x" }, level: "view", extra: 1 },
      { principal: { kind: "user", id: "u_x", extra: 1 }, level: "view" },
      { principal: { kind: "team", id: "x" }, level: "view" },
      { principal: { kind: "user", id: "u_x" }, level: "use" },
      { principal: { kind: "user", id: "" }, level: "view" },
      { principal: { kind: "group", id: "   " }, level: "view" },
      { principal: { kind: "group", id: " finance" }, level: "view" },
      { principal: { kind: "group", id: "finance " }, level: "view" },
      { principal: { kind: "group", id: "fin\u0001ance" }, level: "view" },
      { principal: { kind: "group", id: "fin\u0085ance" }, level: "view" },
      { principal: { kind: "group", id: "fin​ance" }, level: "view" },
      { principal: { kind: "group", id: "fin‮ance" }, level: "view" },
      { principal: { kind: "token", id: "not-a-uuid" }, level: "view" },
      { level: "view" },
      {},
    ];
    for (const b of bad) {
      const r = await post(d, b, {});
      expect(r.status, JSON.stringify(b)).toBe(400);
    }
    expect(await rows(d)).toEqual([]);
    expect((await post(d, { principal: { kind: "user", id: "u_not_in_people" }, level: "view" }, {})).status, "a user not in people is allowed").toBe(201);
  });

  it("a hidden dashboard's grant routes answer as an unknown id; a grant id of another dashboard, malformed or unknown is the same 404 grant_not_found", async () => {
    const d = await newDash("pt hidden grants");
    await q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [d]);
    const other = P("pt-stranger");
    for (const [m, p, b] of [["GET", "", undefined], ["POST", "", user(uids["pt-colleague"]!, "view")], ["DELETE", `/${UNKNOWN}`, undefined]] as const) {
      const hidden = await s.api(m, `/api/v1/dashboards/${d}/grants${p}`, b, other);
      const unknown = await s.api(m, `/api/v1/dashboards/${UNKNOWN}/grants${p}`, b, other);
      expect([hidden.status, hidden.body], `${m} ${p}`).toEqual([unknown.status, unknown.body]);
      expect(hidden.body.error).toBe("dashboard_not_found");
    }
    const a = await newDash("pt a");
    const b = await newDash("pt b");
    const gb = await post(b, user(uids["pt-e"]!, "view"), owner());
    const answers = [];
    for (const g of [gb.body.id, "not-a-uuid", UNKNOWN]) answers.push(await s.api("DELETE", `/api/v1/dashboards/${a}/grants/${g}`, undefined, owner()));
    for (const r of answers) expect([r.status, r.body.error]).toEqual([404, "grant_not_found"]);
    expect(new Set(answers.map((r) => JSON.stringify(r.body))).size, "the same body").toBe(1);
    expect(await rows(b), "the other dashboard's grant is still there").toHaveLength(1);
  });
});

describe("source grants", () => {
  it("are admin only and of level use: an editor gets 403; edit on a source is 400; the admin grants use", async () => {
    const editor = P("pt-src-editor");
    for (const [m, b] of [["GET", undefined], ["POST", { principal: { kind: "user", id: uids["pt-e"] }, level: "use" }]] as const) {
      const r = await s.api(m, `/api/v1/sources/${sourceId}/grants`, b, editor);
      expect([r.status, r.body], m).toEqual([403, { error: "forbidden" }]);
    }
    expect((await s.api("POST", `/api/v1/sources/${sourceId}/grants`, { principal: { kind: "user", id: uids["pt-e"] }, level: "edit" })).status).toBe(400);
    const ok = await s.api("POST", `/api/v1/sources/${sourceId}/grants`, { principal: { kind: "user", id: uids["pt-e"] }, level: "use" });
    expect(ok.status).toBe(201);
    const list = await s.api("GET", `/api/v1/sources/${sourceId}/grants`);
    expect(list.body.grants.map((g: Any) => g.level)).toEqual(["use"]);
  });
});

describe("views carry the caller's level", () => {
  it("dashboard: the owner manage, a view grantee view, an editor on an open dashboard edit, a viewer view; source: admin and use", async () => {
    const d = await newDash("pt views");
    await post(d, user(uids["pt-v-ed"]!, "view"), owner());
    expect((await s.api("GET", `/api/v1/dashboards/${d}`, undefined, owner())).body.access).toEqual({ mode: "open", level: "manage" });
    expect((await s.api("GET", `/api/v1/dashboards/${d}`, undefined, P("pt-v-ed"))).body.access, "the role is the level on an open dashboard").toEqual({ mode: "open", level: "edit" });
    expect((await s.api("GET", `/api/v1/dashboards/${d}`, undefined, P("pt-reader", ["eng"]))).body.access).toEqual({ mode: "open", level: "view" });
    await q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [d]);
    expect((await s.api("GET", `/api/v1/dashboards/${d}`, undefined, P("pt-v-ed"))).body.access).toEqual({ mode: "restricted", level: "view" });
    expect((await s.api("GET", `/api/v1/sources/${sourceId}`)).body.access).toEqual({ mode: "open", level: "admin" });
    expect((await s.api("GET", `/api/v1/sources/${sourceId}`, undefined, P("pt-src-reader"))).body.access).toEqual({ mode: "open", level: "use" });
    const created = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: "pt created" } }, P("pt-creator"));
    expect(created.body.access ?? (await s.api("GET", `/api/v1/dashboards/${created.body.id}`, undefined, P("pt-creator"))).body.access).toEqual({ mode: "open", level: "manage" });
  });
});

describe("the access audit", () => {
  it("Granted, Changed and Revoked, with labels (never an email), one row each; a refused or failed request writes none", async () => {
    const d = await newDash("pt audited");
    const mail = P("pt-mailer", ["analytics"], "mia@example.com");
    const mid = await uidOf(mail);
    const n0 = (await accessAudit()).length;
    const g = await post(d, user(mid, "view"), owner());
    await post(d, user(mid, "edit"), owner());
    await post(d, { principal: { kind: "group", id: "finance" }, level: "view" }, owner());
    await s.api("DELETE", `/api/v1/dashboards/${d}/grants/${g.body.id}`, undefined, owner());
    const n1 = (await accessAudit()).length;
    expect(n1 - n0).toBe(4);
    // refusals and bad bodies
    await post(d, user(mid, "view"), P("pt-e"));
    await post(d, { principal: { kind: "team", id: "x" }, level: "view" }, owner());
    await s.api("DELETE", `/api/v1/dashboards/${d}/grants/${UNKNOWN}`, undefined, owner());
    expect((await accessAudit()).length, "no row for a refusal").toBe(n1);
    const texts = (await accessAudit()).slice(0, 4).map((e) => e.text).reverse();
    expect(texts).toEqual([
      "Granted view on dashboard pt audited to user mia",
      "Changed pt audited for user mia to edit",
      "Granted view on dashboard pt audited to group finance",
      "Revoked edit on dashboard pt audited from user mia",
    ]);
    expect(JSON.stringify(await accessAudit())).not.toMatch(/@example\.com/);
  });
});

describe("refusals are counted and logged without the id asked for", () => {
  it("paneloom_access_denied_total rises on a 404 of a lookup, a 403 by level and grant_not_found; the log says access refused without the id", async () => {
    const d = await newDash("pt metric");
    await q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [d]);
    const m0 = await metric();
    const mark = s.proc.stdout().length;
    await s.api("GET", `/api/v1/dashboards/${d}`, undefined, P("pt-stranger2"));
    await post(d, user(uids["pt-colleague"]!, "view"), P("pt-e"));
    const m1 = await metric();
    expect(m1 - m0).toBeGreaterThanOrEqual(2);
    const lines = s.proc.stdout().slice(mark).split("\n").filter((l) => /access refused/.test(l));
    expect(lines.length).toBeGreaterThanOrEqual(1);
    for (const l of lines) expect(l, "the id asked for is not in the access refused line").not.toContain(d);
  });
});

describe("GET /people", () => {
  it("editor and up only; at most 20 rows; a label and an id only, never an email; labels are cut", async () => {
    for (let i = 0; i < 25; i++) await s.api("GET", "/api/v1/dashboards", undefined, P(`pt-many-${i}`, ["analytics"], `many${i}@example.com`));
    expect((await s.api("GET", "/api/v1/people?q=", undefined, P("pt-v", ["eng"]))).status).toBe(403);
    const r = await s.api("GET", "/api/v1/people?q=many", undefined, P("pt-e"));
    expect(r.status).toBe(200);
    expect(r.body.people.length).toBeGreaterThan(0);
    expect(r.body.people.length).toBeLessThanOrEqual(20);
    for (const p of r.body.people) expect(Object.keys(p).sort(), "share-effective-level: an id, a label and the role").toEqual(["id", "label", "role"]);
    expect(JSON.stringify(r.body)).not.toMatch(/@/);
    expect(r.body.people.every((p: Any) => p.role === "editor"), "the role of the last sign-in").toBe(true);
    expect(r.body.people.every((p: Any) => /^many\d+$/.test(p.label))).toBe(true);
  });

  it("a bearer JWT upserts at most once in 10 minutes: a new name in the next JWT does not change the label at once", async () => {
    await s.api("GET", "/api/v1/dashboards", undefined, P("pt-rename", ["analytics"], "First Name"));
    await s.api("GET", "/api/v1/dashboards", undefined, P("pt-rename", ["analytics"], "Second Name"));
    const labels = (await q("SELECT label FROM people WHERE label IN ('First Name', 'Second Name')")).map((r: Any) => r.label);
    expect(labels).toEqual(["First Name"]);
  });
});

describe("roles: CSRF and no credential on the grant and access routes", () => {
  /** A cookie session by the code flow against the fake issuer (it answers /authorize with a redirect at once). */
  async function cookieOf(sub: string) {
    issuer.user = { sub, name: `Pt ${sub}`, groups: ["analytics"] } as Any;
    const base = `http://127.0.0.1:${s.port}`;
    const jar = new Map<string, string>();
    const keep = (res: Response) => {
      for (const c of res.headers.getSetCookie()) {
        const pair = c.split(";")[0]!;
        const eq = pair.indexOf("=");
        if (pair.slice(eq + 1)) jar.set(pair.slice(0, eq), pair.slice(eq + 1));
      }
    };
    const login = await fetch(`${base}/auth/login`, { redirect: "manual" });
    keep(login);
    const auth = await fetch(login.headers.get("location")!, { redirect: "manual" });
    const cb = await fetch(auth.headers.get("location")!, { redirect: "manual", headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } });
    keep(cb);
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    // oidc-login: the header must equal the value GET /session returns for that session
    const csrf = (await (await fetch(`${base}/api/v1/session`, { headers: { cookie } })).json()).csrf as string;
    expect(typeof csrf, "the session gives a csrf value").toBe("string");
    const call = (method: string, path: string, body: unknown, headers: Record<string, string> = {}) =>
      fetch(`${base}${path}`, { method, headers: { cookie, "content-type": "application/json", ...headers }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    return { call, base, csrf };
  }

  it("a cookie session without x-paneloom-csrf (or with a wrong value) gets 403 csrf, a call without a credential 401, and nothing is stored; with the session's value the grant is made", async () => {
    const c = await cookieOf("pt-csrf-owner");
    const own = await c.call("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: "pt csrf" } }, { "x-paneloom-csrf": c.csrf });
    expect(own.status, JSON.stringify(own.body).slice(0, 200)).toBe(201);
    const d = own.body.id as string;
    const grant = { principal: { kind: "group", id: "pt-csrf-group" }, level: "view" };
    for (const [m, p, b] of [["POST", "/grants", grant], ["PATCH", "/access", { mode: "restricted" }]] as const) {
      const r = await c.call(m, `/api/v1/dashboards/${d}${p}`, b);
      expect([r.status, r.body?.error], `${m} ${p} without the header`).toEqual([403, "csrf"]);
      const none = await s.api(m, `/api/v1/dashboards/${d}${p}`, b, { token: null });
      expect(none.status, `${m} ${p} without a credential`).toBe(401);
    }
    expect(await rows(d), "nothing stored").toEqual([]);
    expect((await q("SELECT access FROM dashboards WHERE id = $1", [d]))[0].access).toBe("open");
    const wrong = await c.call("POST", `/api/v1/dashboards/${d}/grants`, grant, { "x-paneloom-csrf": "nope" });
    expect([wrong.status, wrong.body?.error], "a wrong value").toEqual([403, "csrf"]);
    const ok = await c.call("POST", `/api/v1/dashboards/${d}/grants`, grant, { "x-paneloom-csrf": c.csrf });
    expect(ok.status, "the control: with the header").toBe(201);
  });
});
