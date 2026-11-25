import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { withClient } from "./helpers.js";

// share-ui 2.4: `self: true` on the caller's own grant (user, group, token), on `owner`, never on others', never in the POST answer.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let issuer: FakeIssuer;
let sourceId = "";
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const P = (sub: string, groups: string[], name: string) => ({ token: issuer.token({ sub, name, groups }) });
const owner = () => P("self-owner", ["analytics"], "Olga Self");
const A = () => P("self-a", ["analytics", "finance"], "Anna Self");
const B = () => P("self-b", ["analytics"], "Boris Self");
const pid = async (auth: Any, label: string) => {
  await s.api("GET", "/api/v1/dashboards", undefined, auth);
  return (await q("SELECT id FROM people WHERE label = $1", [label]))[0].id as string;
};
const grants = (d: string, auth: Any) => s.api("GET", `/api/v1/dashboards/${d}/grants`, undefined, auth);
const post = (d: string, body: unknown, auth: Any = owner()) => s.api("POST", `/api/v1/dashboards/${d}/grants`, body, auth);

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
  s = await startService({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform" });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
  await issuer?.close();
});

describe("self in the grants answers", () => {
  it("marks the caller's user grant, a group they are in and the owner, and nobody else", async () => {
    const d = (await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: "self" } }, owner())).body.id as string;
    await q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [d]);
    const [a, b] = [await pid(A(), "Anna Self"), await pid(B(), "Boris Self")];
    for (const g of [{ kind: "user", id: a, level: "manage" }, { kind: "user", id: b, level: "edit" }, { kind: "group", id: "finance", level: "view" }, { kind: "group", id: "other", level: "view" }]) {
      const r = await post(d, { principal: { kind: g.kind, id: g.id }, level: g.level });
      expect(r.status).toBe(201);
      expect(r.body).not.toHaveProperty("self");
    }
    const asA = (await grants(d, A())).body;
    const selfOf = (body: Any) => Object.fromEntries(body.grants.map((g: Any) => [g.principal.id, g.self]));
    expect(selfOf(asA)).toEqual({ [a]: true, [b]: undefined, finance: true, other: undefined });
    expect(asA.owner).not.toHaveProperty("self");
    expect((await grants(d, owner())).body.owner.self).toBe(true);
    expect(selfOf((await grants(d, owner())).body)).toEqual({ [a]: undefined, [b]: undefined, finance: undefined, other: undefined });
    expect(JSON.stringify(asA)).not.toContain('"self":false');
  });

  it("an admin who holds no grant sees none; a token caller sees its own grant", async () => {
    const d = (await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: "self2" } }, owner())).body.id as string;
    await q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [d]);
    const t1 = (await s.api("POST", "/api/v1/tokens", { name: "t-one", role: "admin" })).body;
    const t2 = (await s.api("POST", "/api/v1/tokens", { name: "t-two", role: "admin" })).body;
    expect((await s.api("POST", `/api/v1/dashboards/${d}/grants`, { principal: { kind: "token", id: t1.id }, level: "view" })).status).toBe(201);
    const as2 = (await s.api("GET", `/api/v1/dashboards/${d}/grants`, undefined, { token: t2.token })).body;
    expect(as2.grants.some((g: Any) => "self" in g)).toBe(false);
    const as1 = (await s.api("GET", `/api/v1/dashboards/${d}/grants`, undefined, { token: t1.token })).body;
    expect(as1.grants.map((g: Any) => g.self)).toEqual([true]);
    const sg = await s.api("POST", `/api/v1/sources/${sourceId}/grants`, { principal: { kind: "token", id: t1.id }, level: "use" });
    expect(sg.status).toBe(201);
    expect((await s.api("GET", `/api/v1/sources/${sourceId}/grants`, undefined, { token: t1.token })).body.grants[0].self).toBe(true);
    expect((await s.api("GET", `/api/v1/sources/${sourceId}/grants`, undefined, { token: t2.token })).body.grants[0]).not.toHaveProperty("self");
  });

  it("self in a POST body is 400", async () => {
    const d = (await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: "self3" } }, owner())).body.id as string;
    const r = await post(d, { principal: { kind: "group", id: "x" }, level: "view", self: true });
    expect(r.status).toBe(400);
    expect((await grants(d, owner())).body.grants).toEqual([]);
  });
});
