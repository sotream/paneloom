import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { withClient } from "./helpers.js";

/*
 * Black-box tests of share-effective-level (#464): resource-access "A grant shows what it gives" and "The people
 * directory carries the role". HTTP only; SQL only to restrict a dashboard and to revoke/expire a token (as the other
 * tester-access files do). People are bearer JWTs of fake-issuer.ts (OIDC_ROLE_MAP viewer=eng, editor=analytics, admin=platform).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let issuer: FakeIssuer;
let sourceId = "";
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const P = (sub: string, groups: string[], name = `Se ${sub}`) => ({ token: issuer.token({ sub, name, groups }) });
const owner = () => P("se-owner", ["analytics"], "Olga Se");
const newDash = async (title: string, restricted = true) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title } }, owner());
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  if (restricted) await q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [r.body.id]);
  return r.body.id as string;
};
const post = (d: string, body: unknown, auth: Any = owner()) => s.api("POST", `/api/v1/dashboards/${d}/grants`, body, auth);
const list = async (d: string) => (await s.api("GET", `/api/v1/dashboards/${d}/grants`, undefined, owner())).body.grants as Any[];
const put = (d: string, auth: Any) => s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: 1, dashboard: { version: 2, title: "se put", widgets: [] } }, auth);
const get = (d: string, auth: Any) => s.api("GET", `/api/v1/dashboards/${d}`, undefined, auth);
/** The id in people of a person: written on the first request (a viewer cannot create a dashboard). */
const pid = async (auth: Any, label: string) => {
  await s.api("GET", "/api/v1/dashboards", undefined, auth);
  const r = await q("SELECT id FROM people WHERE label = $1", [label]);
  expect(r.length, `${label} is in people`).toBe(1);
  return r[0].id as string;
};
const peopleOf = async (qs: string, auth: Any = owner()) => {
  const r = await s.api("GET", `/api/v1/people?q=${encodeURIComponent(qs)}`, undefined, auth);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.people as Any[];
};
const tokenOf = async (name: string, role: string) => {
  const t = await s.api("POST", "/api/v1/tokens", { name, role, expiresInDays: 1 });
  expect(t.status, JSON.stringify(t.body)).toBe(201);
  return { token: t.body.token as string, id: t.body.id as string };
};
/** A real sign-in (the code flow against the fake issuer), which records the person with the role of the groups. */
async function signIn(sub: string, groups: string[], name: string) {
  issuer.user = { sub, name, groups } as Any;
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
}
const grantOf = (grants: Any[], id: string) => grants.find((g) => g.principal.id === id);

const A = {} as Record<"viewer" | "editor" | "norole", Any>;
const ids: Record<string, string> = {};

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
  s = await startService({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform", RATE_LIMIT_JOB_ACTIONS: "0" });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  A.viewer = P("se-viewer", ["eng"]);
  A.editor = P("se-editor", ["analytics"]);
  A.norole = P("se-norole", ["nobody-group"]);
  await s.api("GET", "/api/v1/dashboards", undefined, owner());
  ids.viewer = await pid(A.viewer, "Se se-viewer");
  ids.editor = await pid(A.editor, "Se se-editor");
  await s.api("GET", "/api/v1/dashboards", undefined, A.norole); // may be refused; the row is written or inserted below
  const nr = await q("SELECT id FROM people WHERE label = 'Se se-norole'");
  if (nr.length === 0) await q("INSERT INTO people (id, label) VALUES ('u_se_norole', 'Se se-norole')");
  ids.norole = nr[0]?.id ?? "u_se_norole";
}, 120_000);
afterAll(async () => {
  await s?.stop();
  await issuer?.close();
});

describe("a grant shows what it gives (dashboard)", () => {
  it("a viewer's edit grant: POST and list show level edit, effectiveLevel view; the key set is the old one plus effectiveLevel", async () => {
    const d = await newDash("se viewer edit");
    const r = await post(d, { principal: { kind: "user", id: ids.viewer }, level: "edit" });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body).toMatchObject({ level: "edit", effectiveLevel: "view" });
    const g = grantOf(await list(d), ids.viewer!);
    expect(g).toMatchObject({ level: "edit", effectiveLevel: "view" });
    expect(Object.keys(g).sort()).toEqual(["createdAt", "createdBy", "effectiveLevel", "id", "level", "principal"]);
  });

  it("an editor's manage grant is unchanged; view and edit grants too", async () => {
    const d = await newDash("se editor");
    for (const level of ["view", "edit", "manage"]) {
      const r = await post(d, { principal: { kind: "user", id: ids.editor }, level });
      expect(r.status).toBeLessThan(300);
      expect(r.body, level).toMatchObject({ level, effectiveLevel: level });
      expect(grantOf(await list(d), ids.editor!), level).toMatchObject({ level, effectiveLevel: level });
    }
  });

  it("a person with no role, and a person not in people: effectiveLevel is null", async () => {
    const d = await newDash("se unknown");
    const a = await post(d, { principal: { kind: "user", id: ids.norole }, level: "edit" });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect(a.body.effectiveLevel).toBeNull();
    const b = await post(d, { principal: { kind: "user", id: "u_se_not_in_people" }, level: "view" });
    expect(b.status).toBe(201);
    expect(b.body.effectiveLevel).toBeNull();
    const l = await list(d);
    expect(grantOf(l, ids.norole!).effectiveLevel).toBeNull();
    expect(grantOf(l, "u_se_not_in_people").effectiveLevel).toBeNull();
  });

  it("a token of role viewer with manage shows view; a revoked, an expired and an editor token", async () => {
    const d = await newDash("se tokens");
    const viewer = await tokenOf("se-t-viewer", "viewer");
    const editor = await tokenOf("se-t-editor", "editor");
    const revoked = await tokenOf("se-t-revoked", "editor");
    const expired = await tokenOf("se-t-expired", "editor");
    for (const t of [viewer, editor, revoked, expired]) expect((await post(d, { principal: { kind: "token", id: t.id }, level: "manage" }, {})).status).toBeLessThan(300);
    expect((await s.api("DELETE", `/api/v1/tokens/${revoked.id}`)).status).toBeLessThan(300);
    await q("UPDATE api_tokens SET expires_at = now() - interval '1 minute' WHERE id = $1", [expired.id]);
    const l = await list(d);
    expect(grantOf(l, viewer.id)).toMatchObject({ level: "manage", effectiveLevel: "view" });
    expect(grantOf(l, editor.id)).toMatchObject({ level: "manage", effectiveLevel: "manage" });
    expect(grantOf(l, revoked.id)).toMatchObject({ level: "manage", effectiveLevel: null });
    expect(grantOf(l, expired.id)).toMatchObject({ level: "manage", effectiveLevel: null });
  });

  it("a token grant POSTed for a token revoked later: the POST answer for a live viewer token says view", async () => {
    const d = await newDash("se token post");
    const t = await tokenOf("se-t-post", "viewer");
    const r = await post(d, { principal: { kind: "token", id: t.id }, level: "edit" }, {});
    expect(r.body).toMatchObject({ level: "edit", effectiveLevel: "view" });
  });

  it("a group: effectiveLevel equals level", async () => {
    const d = await newDash("se group");
    for (const level of ["view", "edit", "manage"]) {
      const r = await post(d, { principal: { kind: "group", id: "se-grp" }, level });
      expect(r.body, level).toMatchObject({ level, effectiveLevel: level });
    }
    expect(grantOf(await list(d), "se-grp")).toMatchObject({ level: "manage", effectiveLevel: "manage" });
  });

  it("effectiveLevel ignores the mode: an open dashboard lists the same values", async () => {
    const d = await newDash("se open", false);
    await post(d, { principal: { kind: "user", id: ids.viewer }, level: "edit" });
    const l = await s.api("GET", `/api/v1/dashboards/${d}/grants`, undefined, owner());
    expect(l.body.mode).toBe("open");
    expect(grantOf(l.body.grants, ids.viewer!)).toMatchObject({ level: "edit", effectiveLevel: "view" });
  });

  it("a repeat POST changing the level re-computes effectiveLevel", async () => {
    const d = await newDash("se repeat");
    await post(d, { principal: { kind: "user", id: ids.viewer }, level: "manage" });
    const r = await post(d, { principal: { kind: "user", id: ids.viewer }, level: "view" });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ level: "view", effectiveLevel: "view" });
  });

  it("effectiveLevel in a POST body is 400 and stores nothing", async () => {
    const d = await newDash("se readonly");
    for (const body of [
      { principal: { kind: "user", id: ids.editor }, level: "view", effectiveLevel: "view" },
      { principal: { kind: "user", id: ids.editor }, level: "view", effectiveLevel: null },
      { principal: { kind: "group", id: "se-grp" }, level: "view", effectiveLevel: "edit" },
    ]) expect((await post(d, body)).status, JSON.stringify(body)).toBe(400);
    expect(await list(d)).toEqual([]);
  });
});

describe("a grant shows what it gives (source)", () => {
  it("a source grant: every role reaches use; a revoked token and an unknown person are null; a group equals level", async () => {
    const t = await tokenOf("se-src-viewer", "viewer");
    const r = await tokenOf("se-src-revoked", "editor");
    const mk = (principal: Any) => s.api("POST", `/api/v1/sources/${sourceId}/grants`, { principal, level: "use" });
    const a = await mk({ kind: "user", id: ids.viewer });
    expect(a.status, JSON.stringify(a.body)).toBeLessThan(300);
    expect(a.body).toMatchObject({ level: "use", effectiveLevel: "use" });
    expect((await mk({ kind: "token", id: t.id })).body.effectiveLevel).toBe("use");
    expect((await mk({ kind: "group", id: "se-src-grp" })).body.effectiveLevel).toBe("use");
    expect((await mk({ kind: "user", id: ids.norole })).body.effectiveLevel).toBeNull();
    expect((await mk({ kind: "user", id: "u_se_src_unknown" })).body.effectiveLevel).toBeNull();
    await mk({ kind: "token", id: r.id });
    await s.api("DELETE", `/api/v1/tokens/${r.id}`);
    const l = (await s.api("GET", `/api/v1/sources/${sourceId}/grants`)).body.grants as Any[];
    expect(grantOf(l, r.id)).toMatchObject({ level: "use", effectiveLevel: null });
    expect(grantOf(l, t.id).effectiveLevel).toBe("use");
    for (const g of l) expect(Object.keys(g)).toContain("effectiveLevel");
  });

  it("effectiveLevel in a source POST body is 400", async () => {
    const r = await s.api("POST", `/api/v1/sources/${sourceId}/grants`, { principal: { kind: "group", id: "se-g" }, level: "use", effectiveLevel: "use" });
    expect(r.status).toBe(400);
  });
});

describe("the answer agrees with the request", () => {
  const cases: Array<[string, () => Promise<{ auth: Any; principal: Any; level: string }>]> = [
    ["a viewer person with edit", async () => ({ auth: A.viewer, principal: { kind: "user", id: ids.viewer }, level: "edit" })],
    ["an editor person with edit", async () => ({ auth: A.editor, principal: { kind: "user", id: ids.editor }, level: "edit" })],
    ["an editor person with view", async () => ({ auth: A.editor, principal: { kind: "user", id: ids.editor }, level: "view" })],
    ["a person with no role with edit", async () => ({ auth: A.norole, principal: { kind: "user", id: ids.norole }, level: "edit" })],
    ["a token of role viewer with manage", async () => {
      const t = await tokenOf(`se-ag-v-${Math.random().toString(36).slice(2, 7)}`, "viewer");
      return { auth: { token: t.token }, principal: { kind: "token", id: t.id }, level: "manage" };
    }],
    ["a token of role editor with edit", async () => {
      const t = await tokenOf(`se-ag-e-${Math.random().toString(36).slice(2, 7)}`, "editor");
      return { auth: { token: t.token }, principal: { kind: "token", id: t.id }, level: "edit" };
    }],
    ["a revoked token with manage", async () => {
      const t = await tokenOf(`se-ag-r-${Math.random().toString(36).slice(2, 7)}`, "editor");
      return { auth: { token: t.token }, principal: { kind: "token", id: t.id }, level: "manage", revoke: t.id } as Any;
    }],
    ["a group (an editor member) with edit", async () => ({ auth: P("se-editor", ["analytics", "se-grp-ag"]), principal: { kind: "group", id: "se-grp-ag" }, level: "edit" })],
  ];
  for (const [name, make] of cases)
    it(`${name}: effectiveLevel matches read and PUT on the restricted dashboard`, async () => {
      const c = (await make()) as Any;
      const d = await newDash(`se agree ${name}`);
      const r = await post(d, { principal: c.principal, level: c.level }, c.principal.kind === "token" ? {} : owner());
      expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
      if (c.revoke) await s.api("DELETE", `/api/v1/tokens/${c.revoke}`);
      const eff = grantOf(await list(d), c.principal.id).effectiveLevel as string | null;
      const read = await get(d, c.auth);
      const write = await put(d, c.auth);
      if (eff === null) {
        expect([404, 401, 403], "reads nothing").toContain(read.status);
        expect([404, 401, 403], "writes nothing").toContain(write.status);
      } else {
        expect(read.status, `read at ${eff}`).toBe(200);
        expect(write.status, `PUT at ${eff}: ${JSON.stringify(write.body).slice(0, 120)}`).toBe(eff === "view" ? 403 : 200);
      }
      // the expectations the spec states outright
      if (name === "a viewer person with edit") expect([eff, read.status, write.status]).toEqual(["view", 200, 403]);
      if (name === "an editor person with edit") expect([eff, read.status, write.status]).toEqual(["edit", 200, 200]);
      if (name === "a token of role viewer with manage") expect(eff).toBe("view");
      if (name === "a revoked token with manage") expect(eff).toBeNull();
    });
});

describe("GET /people carries the role", () => {
  it("role of the last sign-in: viewer, then editor; no role is null; no email; the keys are id, label, role", async () => {
    await signIn("se-switch", ["eng"], "Swi Tch");
    expect((await peopleOf("Swi Tch")).find((p) => p.label === "Swi Tch")?.role).toBe("viewer");
    await signIn("se-switch", ["analytics"], "Swi Tch");
    const row = (await peopleOf("Swi Tch")).find((p) => p.label === "Swi Tch");
    expect(row?.role, "after a later sign-in as editor").toBe("editor");
    expect(Object.keys(row!).sort()).toEqual(["id", "label", "role"]);
    expect(JSON.stringify(await peopleOf(""))).not.toMatch(/@/);
  });

  it("a person with no role is listed with role null (or a null row recorded before the migration)", async () => {
    const mine = (await peopleOf("se-norole")).find((p) => p.id === ids.norole);
    expect(mine, "listed").toBeDefined();
    expect(mine!.role).toBeNull();
  });

  it("a row with no role stored reads role null, not a missing key", async () => {
    await q("INSERT INTO people (id, label) VALUES ('u_se_old', 'Se Old Row') ON CONFLICT (id) DO UPDATE SET role = NULL");
    const row = (await peopleOf("Se Old Row")).find((p) => p.id === "u_se_old");
    expect(row).toEqual({ id: "u_se_old", label: "Se Old Row", role: null });
  });

  it("at most 20 rows and the role is one of viewer, editor, admin or null", async () => {
    const all = await peopleOf("");
    expect(all.length).toBeLessThanOrEqual(20);
    for (const p of all) expect([null, "viewer", "editor", "admin"]).toContain(p.role);
  });

  it("a viewer (and a person with no role) gets 403 on /people; an editor 200", async () => {
    for (const who of [A.viewer, A.norole]) {
      const r = await s.api("GET", "/api/v1/people?q=", undefined, who);
      expect([403, 401], JSON.stringify(r.body)).toContain(r.status);
    }
    expect((await s.api("GET", "/api/v1/people?q=", undefined, A.viewer)).status).toBe(403);
    expect((await s.api("GET", "/api/v1/people?q=", undefined, A.editor)).status).toBe(200);
  });
});
