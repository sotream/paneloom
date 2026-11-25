import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { withClient } from "./helpers.js";

// share-effective-level (resource-access): every grant carries effectiveLevel, the level after the role ceiling by the rule of a request;
// people carry the role of the last sign-in. One OIDC service: the static token is admin, the people get their role from the groups claim.
let svc: Service;
let issuer: FakeIssuer;
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const api = (method: string, path: string, body?: unknown, token?: string) => svc.api(method, path, body, token ? { token } : {});
const jwt = (label: string, groups: string[]) => issuer.token({ sub: label, name: label, preferred_username: label, groups });
const idOf = async (label: string) => (await sql("SELECT id FROM people WHERE label = $1", [label])).rows[0]!.id as string;
const roleOfPerson = async (id: string) => (await sql("SELECT role FROM people WHERE id = $1", [id])).rows[0]!.role as string | null;
const mintToken = async (role: string) => (await api("POST", "/api/v1/tokens", { name: `sel-${role}-${Math.random().toString(36).slice(2, 7)}`, role })).body as { id: string; token: string };
const version = async (id: string) => (await api("GET", `/api/v1/dashboards/${id}`)).body.version as number;

let src: string;
let dashOpen: string;
let dashR: string;
let viewerTok: string;
let editorTok: string;
let adminTok: string;
let noneTok: string;
let viewerId: string;
let editorId: string;
let adminId: string;
let noneId: string;
const UNKNOWN_USER = `u_${"a".repeat(32)}`;

const grantOf = async (path: string, principal: { kind: string; id: string }, level: string) => api("POST", path, { principal, level });
const listed = async (dash: string) => (await api("GET", `/api/v1/dashboards/${dash}/grants`)).body.grants as { principal: { id: string }; level: string; effectiveLevel: string | null }[];
const effectiveOf = (rows: { principal: { id: string }; effectiveLevel: string | null }[], id: string) => rows.find((g) => g.principal.id === id)?.effectiveLevel;

beforeAll(async () => {
  issuer = await startFakeIssuer();
  await createFixtures();
  svc = await startService({
    AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}",
    OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform",
  });
  src = (await api("POST", "/api/v1/sources", crmBody)).body.id as string;
  dashOpen = (await api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D })).body.id as string;
  dashR = (await api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D })).body.id as string;
  expect((await api("PATCH", `/api/v1/dashboards/${dashR}/access`, { mode: "restricted" })).status).toBe(200);
  // one sign-in each (a bearer JWT writes its person): viewer, editor, admin, and a person with no mapped group
  viewerTok = jwt("sel-viewer", ["eng"]);
  editorTok = jwt("sel-editor", ["analytics"]);
  adminTok = jwt("sel-admin", ["platform"]);
  noneTok = jwt("sel-none", []);
  for (const t of [viewerTok, editorTok, adminTok]) expect((await api("GET", "/api/v1/session", undefined, t)).status).toBe(200);
  // no role: the person is recorded at the sign-in, and every route answers 403
  expect((await api("GET", "/api/v1/session", undefined, noneTok)).status).toBe(403);
  [viewerId, editorId, adminId, noneId] = [await idOf("sel-viewer"), await idOf("sel-editor"), await idOf("sel-admin"), await idOf("sel-none")];
}, 120_000);
afterAll(async () => {
  await svc?.stop();
  await issuer?.close();
});

describe("people carry the role", () => {
  it("the role of the sign-in, null for no role; the picker lists it", async () => {
    expect([await roleOfPerson(viewerId), await roleOfPerson(editorId), await roleOfPerson(adminId), await roleOfPerson(noneId)]).toEqual(["viewer", "editor", "admin", null]);
    const list = (await api("GET", "/api/v1/people?q=sel-", undefined, editorTok)).body.people as { id: string; role: string | null }[];
    expect(Object.keys(list[0]!).sort()).toEqual(["id", "label", "role"]);
    expect(list.find((p) => p.id === viewerId)).toEqual({ id: viewerId, label: "sel-viewer", role: "viewer" });
    expect(list.find((p) => p.id === noneId)).toEqual({ id: noneId, label: "sel-none", role: null });
  });

  it("a sign-in writes the role of that sign-in: the last one wins", async () => {
    const base = `http://127.0.0.1:${svc.port}`;
    const signIn = async (groups: string[]) => {
      issuer.user = { sub: "sel-changing", name: "sel-changing", preferred_username: "sel-changing", groups };
      const login = await fetch(`${base}/auth/login`, { redirect: "manual" });
      const loginCookie = login.headers.getSetCookie().find((c) => c.startsWith("paneloom_login="))!.split(";")[0]!;
      const authorize = await fetch(login.headers.get("location")!, { redirect: "manual" });
      const cb = await fetch(authorize.headers.get("location")!, { redirect: "manual", headers: { cookie: loginCookie } });
      expect(cb.status).toBe(302);
    };
    await signIn(["eng"]);
    const id = await idOf("sel-changing");
    expect(await roleOfPerson(id)).toBe("viewer");
    await signIn(["analytics"]);
    expect(await roleOfPerson(id)).toBe("editor");
  });

  it("a row written before the migration (no role) is listed with null", async () => {
    await sql("INSERT INTO people (id, label) VALUES ('u_legacy_sel', 'sel-legacy')");
    const list = (await api("GET", "/api/v1/people?q=sel-legacy", undefined, editorTok)).body.people as { id: string; role: string | null }[];
    expect(list).toEqual([{ id: "u_legacy_sel", label: "sel-legacy", role: null }]);
  });
});

describe("a dashboard grant shows what it gives", () => {
  it("viewer, editor, admin, no role, a person not in people, and a group", async () => {
    const path = `/api/v1/dashboards/${dashR}/grants`;
    const v = await grantOf(path, { kind: "user", id: viewerId }, "edit");
    expect(v.status).toBe(201);
    // "a viewer's edit grant": the POST answer and the list both show the ceiling
    expect(v.body).toMatchObject({ level: "edit", effectiveLevel: "view", limit: "role" });
    expect((await api("GET", path)).body.grants.find((g: { principal: { id: string } }) => g.principal.id === viewerId)).toMatchObject({ level: "edit", effectiveLevel: "view", limit: "role" });
    expect((await grantOf(path, { kind: "user", id: editorId }, "manage")).body).toMatchObject({ level: "manage", effectiveLevel: "manage" });
    expect((await grantOf(path, { kind: "user", id: adminId }, "view")).body).toMatchObject({ level: "view", effectiveLevel: "view" });
    expect((await grantOf(path, { kind: "user", id: noneId }, "edit")).body).toMatchObject({ level: "edit", effectiveLevel: null });
    expect((await grantOf(path, { kind: "user", id: UNKNOWN_USER }, "edit")).body).toMatchObject({ level: "edit", effectiveLevel: null });
    expect((await grantOf(path, { kind: "group", id: "sel-team" }, "edit")).body).toMatchObject({ level: "edit", effectiveLevel: "edit" });
    const rows = await listed(dashR);
    expect(effectiveOf(rows, viewerId)).toBe("view");
    expect(effectiveOf(rows, editorId)).toBe("manage");
    expect(effectiveOf(rows, noneId)).toBe(null);
    expect(effectiveOf(rows, "sel-team")).toBe("edit");
    // rows[0] is the viewer's grant: the role lowers its level, so it carries limit
    expect(Object.keys(rows[0]!).sort()).toEqual(["createdAt", "createdBy", "effectiveLevel", "id", "level", "limit", "principal"]);
  });

  it("a token: the current role, null once revoked", async () => {
    const path = `/api/v1/dashboards/${dashR}/grants`;
    const t = await mintToken("viewer");
    expect((await grantOf(path, { kind: "token", id: t.id }, "manage")).body).toMatchObject({ level: "manage", effectiveLevel: "view" });
    const r = await mintToken("editor");
    await grantOf(path, { kind: "token", id: r.id }, "edit");
    expect(effectiveOf(await listed(dashR), r.id)).toBe("edit");
    expect((await api("DELETE", `/api/v1/tokens/${r.id}`)).status).toBeLessThan(300);
    expect(effectiveOf(await listed(dashR), r.id)).toBe(null);
    expect(effectiveOf(await listed(dashR), t.id)).toBe("view");
  });

  it("the mode does not matter: an open dashboard gives the same effectiveLevel", async () => {
    const path = `/api/v1/dashboards/${dashOpen}/grants`;
    const body = (await grantOf(path, { kind: "user", id: viewerId }, "edit")).body;
    expect(body).toMatchObject({ effectiveLevel: "view" });
    expect((await api("GET", path)).body.mode).toBe("open");
  });
});

describe("the answer agrees with the request", () => {
  it("viewer and editor: a view grant reads and refuses PUT, a manage grant writes", async () => {
    const put = (tok: string) => api("PUT", `/api/v1/dashboards/${dashR}`, { baseVersion: 1, dashboard: D }, tok);
    // the viewer holds edit (effective view): read yes, write no
    expect((await api("GET", `/api/v1/dashboards/${dashR}`, undefined, viewerTok)).status).toBe(200);
    expect((await put(viewerTok)).status).toBe(403);
    // the editor holds manage (effective manage): write yes
    const rows = await listed(dashR);
    expect(effectiveOf(rows, editorId)).toBe("manage");
    expect((await put(editorTok)).status).toBe(200);
  });

  it("no role: the grant gives nothing, the read is refused", async () => {
    expect(effectiveOf(await listed(dashR), noneId)).toBe(null);
    expect((await api("GET", `/api/v1/dashboards/${dashR}`, undefined, noneTok)).status).toBe(403);
  });

  it("a token: a viewer token holding manage (effective view) reads and cannot write", async () => {
    const minted = await mintToken("viewer");
    await grantOf(`/api/v1/dashboards/${dashR}/grants`, { kind: "token", id: minted.id }, "manage");
    expect(effectiveOf(await listed(dashR), minted.id)).toBe("view");
    expect((await api("GET", `/api/v1/dashboards/${dashR}`, undefined, minted.token)).status).toBe(200);
    expect((await api("PUT", `/api/v1/dashboards/${dashR}`, { baseVersion: await version(dashR), dashboard: D }, minted.token)).status).toBe(403);
  });

  it("a revoked token: the grant gives nothing, the token no longer reads", async () => {
    const minted = await mintToken("editor");
    await grantOf(`/api/v1/dashboards/${dashR}/grants`, { kind: "token", id: minted.id }, "edit");
    expect((await api("GET", `/api/v1/dashboards/${dashR}`, undefined, minted.token)).status).toBe(200);
    expect((await api("DELETE", `/api/v1/tokens/${minted.id}`)).status).toBeLessThan(300);
    expect(effectiveOf(await listed(dashR), minted.id)).toBe(null);
    expect((await api("GET", `/api/v1/dashboards/${dashR}`, undefined, minted.token)).status).not.toBe(200);
  });

  it("an expired token: the grant gives nothing, and its requests are 401", async () => {
    const minted = await mintToken("editor");
    await grantOf(`/api/v1/dashboards/${dashR}/grants`, { kind: "token", id: minted.id }, "edit");
    expect((await api("GET", `/api/v1/dashboards/${dashR}`, undefined, minted.token)).status).toBe(200);
    await sql("UPDATE api_tokens SET expires_at = now() - interval '1 minute' WHERE id = $1", [minted.id]);
    expect(effectiveOf(await listed(dashR), minted.id)).toBe(null);
    expect((await api("GET", `/api/v1/dashboards/${dashR}`, undefined, minted.token)).status).toBe(401);
  });

  it("a group: the level, and a member who is an editor writes with it", async () => {
    const memberTok = jwt("sel-member", ["analytics", "sel-team"]);
    expect((await api("GET", "/api/v1/session", undefined, memberTok)).status).toBe(200);
    // the group grant is `edit` (effective edit); the editor member's own ceiling is manage, so the write is allowed
    expect(effectiveOf(await listed(dashR), "sel-team")).toBe("edit");
    expect((await api("PUT", `/api/v1/dashboards/${dashR}`, { baseVersion: await version(dashR), dashboard: D }, memberTok)).status).toBe(200);
  });
});

describe("limit says why effectiveLevel differs", () => {
  it("a dashboard grant: role, unknown_role and inactive; none on an editor's grant and on a group", async () => {
    const path = `/api/v1/dashboards/${dashR}/grants`;
    expect((await grantOf(path, { kind: "user", id: viewerId }, "manage")).body).toMatchObject({ level: "manage", effectiveLevel: "view", limit: "role" });
    const byId = async (id: string) => (await listed(dashR)).find((g) => g.principal.id === id) as Record<string, unknown>;
    expect(await byId(editorId)).not.toHaveProperty("limit");
    expect(await byId("sel-team")).not.toHaveProperty("limit");
    expect(await byId(noneId)).toMatchObject({ effectiveLevel: null, limit: "unknown_role" });
    expect(await byId(UNKNOWN_USER)).toMatchObject({ effectiveLevel: null, limit: "inactive" });
    const minted = await mintToken("viewer");
    expect((await grantOf(path, { kind: "token", id: minted.id }, "manage")).body).toMatchObject({ effectiveLevel: "view", limit: "role" });
    const gone = await mintToken("editor");
    await grantOf(path, { kind: "token", id: gone.id }, "edit");
    expect((await api("DELETE", `/api/v1/tokens/${gone.id}`)).status).toBeLessThan(300);
    expect(await byId(gone.id)).toMatchObject({ effectiveLevel: null, limit: "inactive" });
  });

  it("a source grant: no limit for a viewer, unknown_role for no role, inactive for an unknown person, none for a group", async () => {
    const path = `/api/v1/sources/${src}/grants`;
    await grantOf(path, { kind: "user", id: viewerId }, "use");
    await grantOf(path, { kind: "user", id: noneId }, "use");
    await grantOf(path, { kind: "user", id: UNKNOWN_USER }, "use");
    await grantOf(path, { kind: "group", id: "sel-team" }, "use");
    const rows = (await api("GET", path)).body.grants as (Record<string, unknown> & { principal: { id: string } })[];
    const byId = (id: string) => rows.find((g) => g.principal.id === id)!;
    expect(byId(viewerId)).not.toHaveProperty("limit");
    expect(byId(noneId)).toMatchObject({ effectiveLevel: null, limit: "unknown_role" });
    expect(byId(UNKNOWN_USER)).toMatchObject({ effectiveLevel: null, limit: "inactive" });
    expect(byId("sel-team")).not.toHaveProperty("limit");
  });

  it("the owner is the static token, admin, manage, on a dashboard the static token made", async () => {
    expect((await api("GET", `/api/v1/dashboards/${dashR}/grants`)).body.owner).toEqual({
      principal: { kind: "static", id: "static", label: "static token" },
      role: "admin",
      effectiveLevel: "manage",
      self: true, // the caller is the owner: self is on the caller's own row
    });
  });

  it("an owner with no stored role is unknown_role; a dashboard with no owner has owner null", async () => {
    const dash = (await api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D })).body.id as string;
    await sql("UPDATE dashboards SET owner_id = $2, owner_kind = 'user' WHERE id = $1", [dash, noneId]);
    expect((await api("GET", `/api/v1/dashboards/${dash}/grants`)).body.owner).toEqual({
      principal: { kind: "user", id: noneId, label: "sel-none" },
      role: null,
      effectiveLevel: null,
      limit: "unknown_role",
    });
    await sql("UPDATE dashboards SET owner_id = NULL, owner_kind = NULL WHERE id = $1", [dash]);
    expect((await api("GET", `/api/v1/dashboards/${dash}/grants`)).body.owner).toBeNull();
  });

  it("a revoked token owner is inactive; a live token owner keeps manage", async () => {
    const minted = await mintToken("editor");
    const dash = (await api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D }, minted.token)).body.id as string;
    expect((await api("GET", `/api/v1/dashboards/${dash}/grants`)).body.owner).toMatchObject({ principal: { kind: "token", id: minted.id }, role: "editor", effectiveLevel: "manage" });
    expect((await api("GET", `/api/v1/dashboards/${dash}/grants`)).body.owner).not.toHaveProperty("limit");
    expect((await api("DELETE", `/api/v1/tokens/${minted.id}`)).status).toBeLessThan(300);
    expect((await api("GET", `/api/v1/dashboards/${dash}/grants`)).body.owner).toMatchObject({ principal: { kind: "token", id: minted.id }, effectiveLevel: null, limit: "inactive" });
  });
});

describe("the owner's level is the owner's own level", () => {
  it("an editor owner: manage on an open and on a restricted dashboard; the owner's read and PUT agree", async () => {
    const open = (await api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D }, editorTok)).body.id as string;
    const restricted = (await api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D }, editorTok)).body.id as string;
    expect((await api("PATCH", `/api/v1/dashboards/${restricted}/access`, { mode: "restricted" }, editorTok)).status).toBe(200);
    for (const dash of [open, restricted]) {
      const owner = (await api("GET", `/api/v1/dashboards/${dash}/grants`, undefined, editorTok)).body.owner;
      expect(owner).toEqual({ principal: { kind: "user", id: editorId, label: "sel-editor" }, role: "editor", effectiveLevel: "manage", self: true });
      expect((await api("GET", `/api/v1/dashboards/${dash}`, undefined, editorTok)).status).toBe(200);
      expect((await api("PUT", `/api/v1/dashboards/${dash}`, { baseVersion: await version(dash), dashboard: D }, editorTok)).status).toBe(200);
    }
  });

  it("a demoted owner: view on an open dashboard, none on a restricted one; the owner's read and PUT agree", async () => {
    const ownerTok = jwt("sel-owner", ["analytics"]);
    expect((await api("GET", "/api/v1/session", undefined, ownerTok)).status).toBe(200);
    const ownerId = await idOf("sel-owner");
    const open = (await api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D }, ownerTok)).body.id as string;
    const restricted = (await api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D }, ownerTok)).body.id as string;
    expect((await api("PATCH", `/api/v1/dashboards/${restricted}/access`, { mode: "restricted" }, ownerTok)).status).toBe(200);
    // demoted at the provider: the next sign-in (the login flow writes the role at once; a bearer JWT writes at most every 10 minutes) records viewer
    const base = `http://127.0.0.1:${svc.port}`;
    issuer.user = { sub: "sel-owner", name: "sel-owner", preferred_username: "sel-owner", groups: ["eng"] };
    const login = await fetch(`${base}/auth/login`, { redirect: "manual" });
    const loginCookie = login.headers.getSetCookie().find((c) => c.startsWith("paneloom_login="))!.split(";")[0]!;
    const authorize = await fetch(login.headers.get("location")!, { redirect: "manual" });
    const cb = await fetch(authorize.headers.get("location")!, { redirect: "manual", headers: { cookie: loginCookie } });
    expect(cb.status).toBe(302);
    expect(await roleOfPerson(ownerId)).toBe("viewer");
    const demoted = jwt("sel-owner", ["eng"]);
    expect((await api("GET", "/api/v1/session", undefined, demoted)).status).toBe(200);
    const ownerOf = async (dash: string) => (await api("GET", `/api/v1/dashboards/${dash}/grants`)).body.owner;
    expect(await ownerOf(open)).toEqual({ principal: { kind: "user", id: ownerId, label: "sel-owner" }, role: "viewer", effectiveLevel: "view", limit: "role" });
    expect(await ownerOf(restricted)).toEqual({ principal: { kind: "user", id: ownerId, label: "sel-owner" }, role: "viewer", effectiveLevel: null, limit: "role" });
    // open: the owner reads and cannot write, as effectiveLevel says
    expect((await api("GET", `/api/v1/dashboards/${open}`, undefined, demoted)).status).toBe(200);
    expect((await api("PUT", `/api/v1/dashboards/${open}`, { baseVersion: await version(open), dashboard: D }, demoted)).status).toBe(403);
    // restricted: no level, the owner gets no read and no write
    expect((await api("GET", `/api/v1/dashboards/${restricted}`, undefined, demoted)).status).toBe(404);
    // no level: the read is 404 and the write is 403 (the table of needs answers a write without the level as forbidden)
    expect((await api("PUT", `/api/v1/dashboards/${restricted}`, { baseVersion: await version(restricted), dashboard: D }, demoted)).status).toBe(403);
  });
});

describe("a source grant shows what it gives", () => {
  it("every role reaches use; no role, a revoked token and an unknown person give null; a group is its level", async () => {
    const path = `/api/v1/sources/${src}/grants`;
    expect((await grantOf(path, { kind: "user", id: viewerId }, "use")).body).toMatchObject({ level: "use", effectiveLevel: "use" });
    expect((await grantOf(path, { kind: "user", id: noneId }, "use")).body).toMatchObject({ level: "use", effectiveLevel: null });
    expect((await grantOf(path, { kind: "user", id: UNKNOWN_USER }, "use")).body).toMatchObject({ effectiveLevel: null });
    expect((await grantOf(path, { kind: "group", id: "sel-team" }, "use")).body).toMatchObject({ effectiveLevel: "use" });
    const minted = await mintToken("viewer");
    await grantOf(path, { kind: "token", id: minted.id }, "use");
    expect((await api("DELETE", `/api/v1/tokens/${minted.id}`)).status).toBeLessThan(300);
    const rows = (await api("GET", path)).body.grants as { principal: { id: string }; effectiveLevel: string | null }[];
    expect(effectiveOf(rows, viewerId)).toBe("use");
    expect(effectiveOf(rows, noneId)).toBe(null);
    expect(effectiveOf(rows, minted.id)).toBe(null);
  });

  it("the request agrees: a restricted source is read by its viewer grant and hidden from a person with no role", async () => {
    expect((await api("PATCH", `/api/v1/sources/${src}/access`, { mode: "restricted", restrictDashboards: true })).status).toBe(200);
    expect((await api("GET", `/api/v1/sources/${src}`, undefined, viewerTok)).status).toBe(200);
    expect((await api("GET", `/api/v1/sources/${src}`, undefined, noneTok)).status).not.toBe(200);
  });
});

describe("the body is closed", () => {
  it("a body that carries effectiveLevel is 400", async () => {
    const r = await api("POST", `/api/v1/dashboards/${dashR}/grants`, { principal: { kind: "group", id: "sel-x" }, level: "view", effectiveLevel: "manage" });
    expect(r.status).toBe(400);
  });

  it("a body that carries limit is 400", async () => {
    const r = await api("POST", `/api/v1/dashboards/${dashR}/grants`, { principal: { kind: "group", id: "sel-x" }, level: "view", limit: "role" });
    expect(r.status).toBe(400);
  });
});
