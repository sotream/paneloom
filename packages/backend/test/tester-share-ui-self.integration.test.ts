import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { withClient } from "./helpers.js";

/*
 * Black-box tests of share-ui group 2 (`self` in the grants answers), written by the tester from the share-ui delta of
 * resource-access ("A grant shows what it gives" scenarios The caller's own grant, Nobody else's self, A token caller,
 * Read-only; "The grant list names the owner's level" scenario The owner reads the list) and the existing scenarios of
 * limit / effectiveLevel. People are bearer JWTs of fake-issuer.ts.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let issuer: FakeIssuer;
let sourceId = "";
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const P = (sub: string, groups: string[], name = `Su ${sub}`) => ({ token: issuer.token({ sub, name, groups }) });
const ownerAuth = () => P("su-owner", ["analytics"], "Olga Owner");
const newDash = async (title: string, auth: Any = ownerAuth()) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title } }, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body.id as string;
};
const uidOf = async (auth: Any) => {
  const id = await newDash(`su uid ${Math.random().toString(36).slice(2, 7)}`, auth);
  return (await q("SELECT owner_id FROM dashboards WHERE id = $1", [id]))[0].owner_id as string;
};
const post = (d: string, body: unknown, auth: Any = ownerAuth()) => s.api("POST", `/api/v1/dashboards/${d}/grants`, body, auth);
const list = (d: string, auth: Any = ownerAuth()) => s.api("GET", `/api/v1/dashboards/${d}/grants`, undefined, auth);
const uids: Record<string, string> = {};
const A = () => P("su-a", ["analytics", "analysts"], "Ann A");

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
  s = await startService({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform" });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  uids.owner = await uidOf(ownerAuth());
  uids.a = await uidOf(A());
  uids.b = await uidOf(P("su-b", ["analytics"], "Bob B"));
}, 120_000);
afterAll(async () => {
  await s?.stop();
  await issuer?.close();
});

describe("self in the grants answers", () => {
  it("The caller's own grant: A's user grant and the analysts group grant carry self: true, B's has no self key, no new ids", async () => {
    const d = await newDash("su own");
    await s.api("PATCH", `/api/v1/dashboards/${d}/access`, { mode: "restricted" }, ownerAuth());
    await post(d, { principal: { kind: "user", id: uids.a }, level: "manage" });
    await post(d, { principal: { kind: "user", id: uids.b }, level: "edit" });
    await post(d, { principal: { kind: "group", id: "analysts" }, level: "view" });
    const before = await list(d);
    expect(before.status).toBe(200);
    const r = await list(d, A());
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const by = (id: string) => r.body.grants.find((g: Any) => g.principal.id === id);
    expect(by(uids.a!).self).toBe(true);
    expect(by("analysts").self).toBe(true);
    expect("self" in by(uids.b!)).toBe(false);
    expect(r.body.owner && "self" in r.body.owner).toBe(false);
    const ids = (x: Any) => [x.body.owner?.principal.id, ...x.body.grants.map((g: Any) => g.principal.id)].sort();
    expect(ids(r)).toEqual(ids(before));
    // the other fields are those of the owner's own read
    for (const g of r.body.grants) {
      const rest = { ...g };
      delete rest.self;
      expect(rest).toEqual(before.body.grants.find((h: Any) => h.id === g.id));
    }
  });

  it("Nobody else's self: an admin holding no grant and in no granted group sees no self anywhere", async () => {
    const d = await newDash("su nobody");
    await post(d, { principal: { kind: "user", id: uids.a }, level: "manage" });
    await post(d, { principal: { kind: "group", id: "analysts" }, level: "view" });
    const r = await list(d, P("su-admin", ["platform"], "Ada Admin"));
    expect(r.status).toBe(200);
    expect(r.body.grants.length).toBe(2);
    for (const g of r.body.grants) expect("self" in g, JSON.stringify(g)).toBe(false);
    expect("self" in r.body.owner).toBe(false);
  });

  it("A token caller: another admin token sees no self on T's source grant, T itself sees self: true", async () => {
    const mk = async (name: string) => (await s.api("POST", "/api/v1/tokens", { name, role: "admin", expiresInDays: 1 })).body;
    const t = await mk("su-token-t");
    const other = await mk("su-token-other");
    expect(t.token, "the created token is returned once").toBeTruthy();
    const src = (await s.api("POST", "/api/v1/sources", { name: "Su src", key: "su_src", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
    const g = await s.api("POST", `/api/v1/sources/${src}/grants`, { principal: { kind: "token", id: t.id }, level: "use" });
    expect(g.status, JSON.stringify(g.body)).toBe(201);
    expect("self" in g.body, "never in the POST answer").toBe(false);
    const first = await s.api("GET", `/api/v1/sources/${src}/grants`, undefined, { token: other.token });
    expect(first.status).toBe(200);
    expect(first.body.grants.map((x: Any) => "self" in x)).toEqual([false]);
    const second = await s.api("GET", `/api/v1/sources/${src}/grants`, undefined, { token: t.token });
    expect(second.status).toBe(200);
    expect(second.body.grants[0].self).toBe(true);
  });

  it("The owner reads the list: owner carries self: true for the owner and no self key for an admin", async () => {
    const d = await newDash("su owner reads");
    const mine = await list(d);
    expect(mine.body.owner.self).toBe(true);
    const adm = await list(d, P("su-admin", ["platform"], "Ada Admin"));
    expect("self" in adm.body.owner).toBe(false);
  });

  it("Never in the POST answer: a grant written by the caller has no self", async () => {
    const d = await newDash("su post");
    const r = await post(d, { principal: { kind: "user", id: uids.b }, level: "view" });
    expect(r.status).toBe(201);
    expect("self" in r.body).toBe(false);
    const again = await post(d, { principal: { kind: "user", id: uids.b }, level: "edit" });
    expect(again.status).toBe(200);
    expect("self" in again.body).toBe(false);
  });

  it("Read-only: a POST body carrying self (also at the top level or on the principal) is 400 and nothing is stored", async () => {
    const d = await newDash("su readonly");
    for (const b of [
      { principal: { kind: "user", id: uids.b }, level: "view", self: true },
      { principal: { kind: "user", id: uids.b, self: true }, level: "view" },
    ]) expect((await post(d, b)).status, JSON.stringify(b)).toBe(400);
    expect((await list(d)).body.grants).toEqual([]);
    expect((await q("SELECT 1 FROM dashboard_grants WHERE dashboard_id = $1", [d])).length).toBe(0);
  });
});

describe("effectiveLevel and limit (the scenarios of the same requirement)", () => {
  it("A viewer's edit grant: level edit, effectiveLevel view, limit role, in the POST answer and the list; the read is 200 and PUT 403", async () => {
    const d = await newDash("su viewer edit");
    const v = P("su-viewer", ["eng"], "Vera V");
    await s.api("GET", "/api/v1/dashboards", undefined, v);
    const vid = (await q("SELECT id FROM people WHERE label = 'Vera V'"))[0].id as string;
    await s.api("PATCH", `/api/v1/dashboards/${d}/access`, { mode: "restricted" }, ownerAuth());
    const p = await post(d, { principal: { kind: "user", id: vid }, level: "edit" });
    expect(p.body).toMatchObject({ level: "edit", effectiveLevel: "view", limit: "role" });
    const l = await list(d);
    expect(l.body.grants[0]).toMatchObject({ level: "edit", effectiveLevel: "view", limit: "role" });
    expect((await s.api("GET", `/api/v1/dashboards/${d}`, undefined, v)).status).toBe(200);
    expect((await s.api("PUT", `/api/v1/dashboards/${d}`, { dashboard: { ...D, title: "x" } }, v)).status).toBe(403);
  });

  it("Unknown role, a group and a revoked token", async () => {
    const d = await newDash("su limits");
    await q("INSERT INTO people (id, label, role) VALUES ('su-norole', 'No Role', NULL) ON CONFLICT (id) DO UPDATE SET role = NULL");
    await post(d, { principal: { kind: "user", id: "su-norole" }, level: "view" });
    await post(d, { principal: { kind: "group", id: "finance" }, level: "edit" });
    const t = (await s.api("POST", "/api/v1/tokens", { name: "su-revoked", role: "viewer", expiresInDays: 1 })).body;
    await post(d, { principal: { kind: "token", id: t.id }, level: "manage" }, {});
    const live = (await list(d)).body.grants.find((g: Any) => g.principal.id === t.id);
    expect(live).toMatchObject({ effectiveLevel: "view", limit: "role" });
    await s.api("DELETE", `/api/v1/tokens/${t.id}`);
    const l = (await list(d)).body.grants;
    const by = (id: string) => l.find((g: Any) => g.principal.id === id);
    expect(by("su-norole")).toMatchObject({ effectiveLevel: null, limit: "unknown_role" });
    expect(by("finance")).toMatchObject({ effectiveLevel: "edit" });
    expect("limit" in by("finance")).toBe(false);
    expect(by(t.id)).toMatchObject({ effectiveLevel: null, limit: "inactive" });
  });
});
