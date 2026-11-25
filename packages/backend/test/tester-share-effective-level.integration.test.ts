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
  it("a viewer's edit grant: POST and list show level edit, effectiveLevel view; the key set is the old one plus effectiveLevel and limit", async () => {
    const d = await newDash("se viewer edit");
    const r = await post(d, { principal: { kind: "user", id: ids.viewer }, level: "edit" });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body).toMatchObject({ level: "edit", effectiveLevel: "view" });
    const g = grantOf(await list(d), ids.viewer!);
    expect(g).toMatchObject({ level: "edit", effectiveLevel: "view" });
    expect(Object.keys(g).sort()).toEqual(["createdAt", "createdBy", "effectiveLevel", "id", "level", "limit", "principal"]);
    expect(r.body.limit).toBe("role");
    expect(g.limit).toBe("role");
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


// ---- share-effective-level-corrections (#476): grants carry `limit`; the grant list carries `owner` ----
const ADMIN = {} as Any; // the static token: admin
const noLimit = (g: Any, why = "") => expect(Object.keys(g), `no limit key ${why}`).not.toContain("limit");
const ownerOf = async (d: string, auth: Any = ADMIN) => {
  const r = await s.api("GET", `/api/v1/dashboards/${d}/grants`, undefined, auth);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body as Any;
};
const setMode = (d: string, restricted: boolean) => q("UPDATE dashboards SET access = $2 WHERE id = $1", [d, restricted ? "restricted" : "open"]);
/** A dashboard created by `auth` (open), the owner being that actor. */
const dashBy = async (title: string, auth: Any) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title } }, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body.id as string;
};
const uidOfDash = async (d: string) => (await q("SELECT owner_id FROM dashboards WHERE id = $1", [d]))[0].owner_id as string;

describe("corrections: limit on a grant (dashboard)", () => {
  it("person grants: viewer edit/manage role, viewer view none, editor none, no role unknown_role, not in people inactive; POST and list agree", async () => {
    const d = await newDash("se limit person");
    const cases: Array<[string, string, string | undefined, string | null]> = [
      [ids.viewer!, "edit", "role", "view"],
      [ids.editor!, "manage", undefined, "manage"],
      [ids.norole!, "edit", "unknown_role", null],
      ["u_se_lim_missing", "view", "inactive", null],
    ];
    for (const [id, level, limit, eff] of cases) {
      const r = await post(d, { principal: { kind: "user", id }, level });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      expect(r.body.effectiveLevel).toBe(eff);
      if (limit) expect(r.body.limit, id).toBe(limit);
      else noLimit(r.body, id);
    }
    const l = await list(d);
    expect(grantOf(l, ids.viewer!).limit).toBe("role");
    noLimit(grantOf(l, ids.editor!));
    expect(grantOf(l, ids.norole!).limit).toBe("unknown_role");
    expect(grantOf(l, "u_se_lim_missing").limit).toBe("inactive");
    // a viewer's grant of view: nothing is lowered
    const d2 = await newDash("se limit viewer view");
    const v = await post(d2, { principal: { kind: "user", id: ids.viewer }, level: "view" });
    expect(v.body).toMatchObject({ level: "view", effectiveLevel: "view" });
    noLimit(v.body);
    noLimit(grantOf(await list(d2), ids.viewer!));
  });

  it("a repeat POST re-computes limit (manage then view for a viewer: role, then none)", async () => {
    const d = await newDash("se limit repeat");
    expect((await post(d, { principal: { kind: "user", id: ids.viewer }, level: "manage" })).body.limit).toBe("role");
    const r = await post(d, { principal: { kind: "user", id: ids.viewer }, level: "view" });
    expect(r.status).toBe(200);
    noLimit(r.body);
    noLimit(grantOf(await list(d), ids.viewer!));
  });

  it("token grants: viewer manage role; editor none; revoked and expired inactive", async () => {
    const d = await newDash("se limit tokens");
    const mk = async (name: string, role: string) => {
      const t = await tokenOf(name, role);
      const r = await post(d, { principal: { kind: "token", id: t.id }, level: "manage" }, {});
      expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
      return { t, r };
    };
    const v = await mk("se-l-viewer", "viewer");
    const e = await mk("se-l-editor", "editor");
    const rv = await mk("se-l-revoked", "editor");
    const ex = await mk("se-l-expired", "editor");
    expect(v.r.body).toMatchObject({ effectiveLevel: "view", limit: "role" });
    expect(e.r.body).toMatchObject({ effectiveLevel: "manage" });
    noLimit(e.r.body);
    await s.api("DELETE", `/api/v1/tokens/${rv.t.id}`);
    await q("UPDATE api_tokens SET expires_at = now() - interval '1 minute' WHERE id = $1", [ex.t.id]);
    const l = await list(d);
    expect(grantOf(l, v.t.id)).toMatchObject({ effectiveLevel: "view", limit: "role" });
    noLimit(grantOf(l, e.t.id));
    expect(grantOf(l, rv.t.id)).toMatchObject({ effectiveLevel: null, limit: "inactive" });
    expect(grantOf(l, ex.t.id)).toMatchObject({ effectiveLevel: null, limit: "inactive" });
  });

  it("a group never has limit, at any level", async () => {
    const d = await newDash("se limit group");
    for (const level of ["view", "edit", "manage"]) {
      const r = await post(d, { principal: { kind: "group", id: "se-lim-grp" }, level });
      expect(r.body).toMatchObject({ level, effectiveLevel: level });
      noLimit(r.body, level);
    }
    noLimit(grantOf(await list(d), "se-lim-grp"));
  });

  it("limit does not depend on the mode: an open dashboard lists the same", async () => {
    const d = await newDash("se limit open", false);
    await post(d, { principal: { kind: "user", id: ids.viewer }, level: "edit" });
    expect(grantOf(await list(d), ids.viewer!)).toMatchObject({ effectiveLevel: "view", limit: "role" });
  });

  it("limit in a POST body is 400 and nothing is stored", async () => {
    const d = await newDash("se limit readonly");
    for (const body of [
      { principal: { kind: "user", id: ids.editor }, level: "view", limit: "role" },
      { principal: { kind: "user", id: ids.editor }, level: "view", limit: null },
      { principal: { kind: "group", id: "se-grp" }, level: "view", limit: "inactive" },
      { principal: { kind: "user", id: ids.editor }, level: "view", effectiveLevel: "view", limit: "role" },
    ]) expect((await post(d, body)).status, JSON.stringify(body)).toBe(400);
    expect(await list(d)).toEqual([]);
  });
});

describe("corrections: limit on a grant (source)", () => {
  it("source grants: role-reaching use has no limit; no role unknown_role; not in people and revoked token inactive; group none", async () => {
    const mk = (principal: Any) => s.api("POST", `/api/v1/sources/${sourceId}/grants`, { principal, level: "use" });
    const t = await tokenOf("se-lim-src-t", "viewer");
    const rv = await tokenOf("se-lim-src-r", "editor");
    const a = await mk({ kind: "user", id: ids.viewer });
    expect(a.status, JSON.stringify(a.body)).toBeLessThan(300);
    noLimit(a.body, "viewer on a source");
    noLimit((await mk({ kind: "user", id: ids.editor })).body);
    noLimit((await mk({ kind: "token", id: t.id })).body);
    noLimit((await mk({ kind: "group", id: "se-lim-src-grp" })).body);
    expect((await mk({ kind: "user", id: ids.norole })).body).toMatchObject({ effectiveLevel: null, limit: "unknown_role" });
    expect((await mk({ kind: "user", id: "u_se_lim_src_missing" })).body).toMatchObject({ effectiveLevel: null, limit: "inactive" });
    await mk({ kind: "token", id: rv.id });
    await s.api("DELETE", `/api/v1/tokens/${rv.id}`);
    const l = (await s.api("GET", `/api/v1/sources/${sourceId}/grants`)).body.grants as Any[];
    expect(grantOf(l, rv.id)).toMatchObject({ effectiveLevel: null, limit: "inactive" });
    expect(grantOf(l, ids.norole!).limit).toBe("unknown_role");
    noLimit(grantOf(l, ids.viewer!));
    noLimit(grantOf(l, t.id));
  });

  it("limit in a source POST body is 400", async () => {
    const r = await s.api("POST", `/api/v1/sources/${sourceId}/grants`, { principal: { kind: "group", id: "se-g2" }, level: "use", limit: "role" });
    expect(r.status).toBe(400);
  });
});

describe("corrections: owner in the grant list", () => {
  it("an editor owner: person, role editor, manage, no limit; label has no @; the POST answer has no owner", async () => {
    const d = await newDash("se owner editor");
    const b = await ownerOf(d);
    expect(b.owner).toMatchObject({ principal: { kind: "user", id: await uidOfDash(d), label: "Olga Se" }, role: "editor", effectiveLevel: "manage" });
    noLimit(b.owner);
    expect(JSON.stringify(b.owner)).not.toContain("@");
    expect(Object.keys(b).sort()).toEqual(["grants", "mode", "owner"]);
    const r = await post(d, { principal: { kind: "group", id: "se-own-grp" }, level: "view" });
    expect(r.status).toBe(201);
    expect(Object.keys(r.body)).not.toContain("owner");
    // the owner reading its own list sees the same, plus self: true (share-ui, "The grant list names the owner's level")
    expect((await ownerOf(d, owner())).owner).toEqual({ ...b.owner, self: true });
  });

  it("an admin owner (by group): role admin, manage, no limit", async () => {
    const a = P("se-adm-owner", ["platform"], "Ada Se");
    const d = await dashBy("se owner admin", a);
    const b = await ownerOf(d);
    expect(b.owner).toMatchObject({ role: "admin", effectiveLevel: "manage" });
    noLimit(b.owner);
  });

  it("the static token as owner: role admin, manage, no limit", async () => {
    const d = await dashBy("se owner static", ADMIN);
    const b = await ownerOf(d);
    expect(b.owner).toMatchObject({ role: "admin", effectiveLevel: "manage" });
    noLimit(b.owner);
    expect(JSON.stringify(b.owner)).not.toContain("@");
  });

  it("a demoted viewer owner: open view, restricted null, limit role; agrees with the owner's own GET and PUT in both modes", async () => {
    for (const restricted of [false, true]) {
      const sub = `se-dem-${restricted ? "r" : "o"}`;
      const d = await dashBy(`se demoted ${restricted}`, P(sub, ["analytics"], `Dem ${sub}`));
      await q("UPDATE people SET role = 'viewer' WHERE id = $1", [await uidOfDash(d)]);
      await setMode(d, restricted);
      const as = P(sub, ["eng"], `Dem ${sub}`);
      const b = await ownerOf(d);
      expect(b.mode).toBe(restricted ? "restricted" : "open");
      expect(b.owner, `restricted=${restricted}`).toMatchObject({ role: "viewer", limit: "role", effectiveLevel: restricted ? null : "view" });
      const read = await get(d, as);
      const write = await put(d, as);
      if (restricted) {
        expect([403, 404], "reads nothing").toContain(read.status);
        expect([403, 404], "writes nothing").toContain(write.status);
      } else {
        expect(read.status).toBe(200);
        expect(write.status).toBe(403);
      }
    }
  });

  it("an editor owner agrees with its own GET 200 and PUT 200 in both modes", async () => {
    for (const restricted of [false, true]) {
      const d = await dashBy(`se agree editor ${restricted}`, P("se-agree-ed", ["analytics"], "Agree Ed"));
      await setMode(d, restricted);
      expect((await ownerOf(d)).owner).toMatchObject({ role: "editor", effectiveLevel: "manage" });
      expect((await get(d, P("se-agree-ed", ["analytics"], "Agree Ed"))).status).toBe(200);
      expect((await put(d, P("se-agree-ed", ["analytics"], "Agree Ed"))).status).toBe(200);
    }
  });

  it("an owner with an unknown role: role null, effectiveLevel null, limit unknown_role; the owner's own request gets nothing", async () => {
    for (const restricted of [false, true]) {
      const d = await dashBy(`se owner norole ${restricted}`, P("se-own-nr", ["analytics"], "Own Nr"));
      await q("UPDATE people SET role = NULL WHERE id = $1", [await uidOfDash(d)]);
      await setMode(d, restricted);
      expect((await ownerOf(d)).owner, `restricted=${restricted}`).toMatchObject({ role: null, effectiveLevel: null, limit: "unknown_role" });
      const as = P("se-own-nr", ["nobody-group"], "Own Nr");
      expect([401, 403, 404], "read").toContain((await get(d, as)).status);
      expect([401, 403, 404], "write").toContain((await put(d, as)).status);
    }
  });

  it("a token owner (editor): role editor, manage, no limit; its own GET and PUT are 200", async () => {
    const t = await tokenOf("se-own-tok", "editor");
    const d = await dashBy("se owner token", { token: t.token });
    const b = await ownerOf(d);
    expect(b.owner).toMatchObject({ principal: { kind: "token", id: t.id }, role: "editor", effectiveLevel: "manage" });
    noLimit(b.owner);
    expect((await get(d, { token: t.token })).status).toBe(200);
    expect((await put(d, { token: t.token })).status).toBe(200);
  });

  it("a token owner whose role fell to viewer: limit role; open view, restricted null; agrees with its own requests", async () => {
    const t = await tokenOf("se-own-tok-v", "editor");
    const d = await dashBy("se owner token viewer", { token: t.token });
    await q("UPDATE api_tokens SET role = 'viewer' WHERE id = $1", [t.id]);
    await setMode(d, false);
    expect((await ownerOf(d)).owner).toMatchObject({ role: "viewer", effectiveLevel: "view", limit: "role" });
    expect((await get(d, { token: t.token })).status).toBe(200);
    expect((await put(d, { token: t.token })).status).toBe(403);
    await setMode(d, true);
    expect((await ownerOf(d)).owner).toMatchObject({ role: "viewer", effectiveLevel: null, limit: "role" });
    expect([403, 404]).toContain((await get(d, { token: t.token })).status);
    expect([403, 404]).toContain((await put(d, { token: t.token })).status);
  });

  it("a token owner revoked, or expired: effectiveLevel null, limit inactive; the token gets nothing", async () => {
    const rv = await tokenOf("se-own-rev", "editor");
    const ex = await tokenOf("se-own-exp", "editor");
    for (const [t, how] of [[rv, "revoked"], [ex, "expired"]] as const) {
      const d = await dashBy(`se owner ${how}`, { token: t.token });
      if (how === "revoked") await s.api("DELETE", `/api/v1/tokens/${t.id}`);
      else await q("UPDATE api_tokens SET expires_at = now() - interval '1 minute' WHERE id = $1", [t.id]);
      for (const restricted of [false, true]) {
        await setMode(d, restricted);
        const b = await ownerOf(d);
        expect(b.owner, `${how} restricted=${restricted}`).toMatchObject({ principal: { kind: "token", id: t.id }, effectiveLevel: null, limit: "inactive" });
        expect(JSON.stringify(b.owner)).not.toContain("@");
        expect([401, 403, 404], "the dead token").toContain((await get(d, { token: t.token })).status);
      }
    }
  });

  it("a dashboard with no owner: owner is null", async () => {
    const d = await newDash("se owner none", false);
    await q("UPDATE dashboards SET owner_id = NULL, owner_kind = NULL WHERE id = $1", [d]);
    const b = await ownerOf(d);
    expect(b).toHaveProperty("owner", null);
    expect(b).toHaveProperty("grants");
  });

  it("owner never contains an @, for any owner kind", async () => {
    const t = await tokenOf("se-own-at", "editor");
    for (const auth of [owner(), ADMIN, { token: t.token }, P("se-at-p", ["analytics"], "At Person")]) {
      const d = await dashBy("se owner at", auth);
      expect(JSON.stringify((await ownerOf(d)).owner)).not.toContain("@");
    }
  });

  it("a viewer holding a grant is not the owner: owner stays the creator and grants keep their own limit", async () => {
    const d = await newDash("se owner and grants");
    await post(d, { principal: { kind: "user", id: ids.viewer }, level: "edit" });
    const b = await ownerOf(d);
    expect(b.owner.principal.id).toBe(await uidOfDash(d));
    expect(b.grants).toHaveLength(1);
    expect(b.grants[0].limit).toBe("role");
    noLimit(b.owner);
  });
});
