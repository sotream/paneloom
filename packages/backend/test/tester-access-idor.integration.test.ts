import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { withClient } from "./helpers.js";

/*
 * Black-box tests of per-resource-access 1d-i (the lookups enforce access), written by the tester from resource-access
 * "What a caller cannot see does not exist" ("Hidden equals unknown", "Visible but not allowed", "A hidden source in a
 * body"), "Resources are open or restricted and carry grants" (the role is the ceiling, group and user grants combine,
 * admin and the static token see everything, the owner by kind and id), "A dashboard grant runs what is saved; the
 * schema needs the source grant", and the 1d-i note. `restricted` and the grants are set with SQL: there is no route yet.
 * The paths that land later are it.todo with the slice.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let issuer: FakeIssuer;
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const UNKNOWN = "00000000-0000-4000-8000-0000000000aa";
const tok: Record<string, { token: string; id: string }> = {};
const as = (who: string) => ({ token: tok[who]!.token });
let sourceId = "";
let source2 = "";
const W = (D.widgets as Any[]).find((w) => w.component === "KpiCard").id as string;
const doc = (title: string, src = "crm") => ({ ...D, title, widgets: (D.widgets as Any[]).map((w) => ({ ...w, query: { ...w.query, source: src } })) });
const newDash = async (title: string, src = sourceId, key = "crm") => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: doc(title, key) });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body.id as string;
};
const restrict = (id: string) => q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [id]);
const restrictSource = (id: string) => q("UPDATE sources SET access = 'restricted' WHERE id = $1", [id]);
const grant = (dashboardId: string, kind: string, principal: string, level: string) =>
  q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, $2, $3, $4) ON CONFLICT (dashboard_id, principal_kind, principal_id) DO UPDATE SET level = EXCLUDED.level", [dashboardId, kind, principal, level]);
const exportCount = async () => ((await s.api("GET", "/api/v1/runs?kind=export&limit=200")).body.runs ?? []).length as number;
const runCount = async () => ((await s.api("GET", "/api/v1/runs?kind=run&limit=200")).body.runs ?? []).length as number;
/** Status, body and headers of an answer, without the per-request headers. */
const shape = (r: Any) => {
  const h: Record<string, string> = {};
  r.headers.forEach((v: string, k: string) => {
    if (!["x-request-id", "traceparent", "date", "content-length"].includes(k)) h[k] = v;
  });
  return { status: r.status, body: r.body, headers: h };
};

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
  s = await startService({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform", RATE_LIMIT_JOB_ACTIONS: "0" });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  source2 = (await s.api("POST", "/api/v1/sources", { name: "HR", key: "hr", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  for (const [name, role] of [["viewer", "viewer"], ["editor", "editor"], ["editor2", "editor"], ["admin", "admin"]] as const) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-${name}`, role, expiresInDays: 1 });
    expect(t.status, JSON.stringify(t.body)).toBe(201);
    tok[name] = { token: t.body.token, id: t.body.id };
  }
}, 120_000);
afterAll(async () => {
  await s?.stop();
  await issuer?.close();
});

describe("hidden equals unknown", () => {
  let A = "";
  beforeAll(async () => {
    A = await newDash("pt hidden A");
    await restrict(A);
  });

  for (const who of ["viewer", "editor"])
    it(`${who} with no grant: every dashboard route answers for the hidden id exactly as for an unknown id, and nothing runs`, async () => {
      const calls: [string, string, unknown?][] = [
        ["GET", ""],
        ["PUT", "", { baseVersion: 1, dashboard: doc("x") }],
        ["DELETE", ""],
        ["POST", "/revert", { toVersion: 1 }],
        ["GET", "/versions"],
        ["GET", "/versions/1"],
        ["POST", `/widgets/${W}/run`, {}],
        ["POST", `/widgets/${W}/export?format=csv`, {}],
        ["GET", `/widgets/${W}/choices`],
        ["POST", `/widgets/${W}/edit`, { instruction: "Rename it" }],
        ["POST", "/chat", { message: "Add a count", baseVersion: 1 }],
        ["GET", "/chat"],
        ["POST", `/widgets/${W}/copy`, {}],
      ];
      const runs0 = await runCount();
      const exports0 = await exportCount();
      const model0 = s.fake.requests.length;
      for (const [method, path, body] of calls) {
        const hidden = shape(await s.api(method, `/api/v1/dashboards/${A}${path}`, body, as(who)));
        const unknown = shape(await s.api(method, `/api/v1/dashboards/${UNKNOWN}${path}`, body, as(who)));
        expect(hidden, `${who} ${method} ${path}`).toEqual(unknown);
        expect(hidden.status, `${who} ${method} ${path}`).not.toBe(200);
      }
      expect(await runCount(), "no widget ran").toBe(runs0);
      expect(await exportCount(), "no export reached the source").toBe(exports0);
      expect(s.fake.requests.length, "no model call").toBe(model0);
      expect((await s.api("GET", `/api/v1/dashboards/${A}`)).status, "the dashboard is still there (admin)").toBe(200);
    });

  it("a malformed id answers the same 404 body as an unknown one", async () => {
    const bad = shape(await s.api("GET", "/api/v1/dashboards/not-a-uuid", undefined, as("editor")));
    const unknown = shape(await s.api("GET", `/api/v1/dashboards/${UNKNOWN}`, undefined, as("editor")));
    expect(bad).toEqual(unknown);
    expect(unknown.body).toEqual({ error: "dashboard_not_found", message: "No such dashboard." });
  });

  it("a 400 for a bad body comes first and is the same for a hidden and an unknown id", async () => {
    const hidden = shape(await s.api("PUT", `/api/v1/dashboards/${A}`, { nope: 1 }, as("editor")));
    const unknown = shape(await s.api("PUT", `/api/v1/dashboards/${UNKNOWN}`, { nope: 1 }, as("editor")));
    expect(hidden.status).toBe(400);
    expect(hidden).toEqual(unknown);
  });

  it("a hidden source: GET, schema and suggestions answer as for an unknown id", async () => {
    const S = (await s.api("POST", "/api/v1/sources", { name: "pt secret", key: "pt_secret", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
    await restrictSource(S);
    for (const path of ["", "/schema", "/suggestions"]) {
      const hidden = shape(await s.api("GET", `/api/v1/sources/${S}${path}`, undefined, as("editor")));
      const unknown = shape(await s.api("GET", `/api/v1/sources/${UNKNOWN}${path}`, undefined, as("editor")));
      expect(hidden, path).toEqual(unknown);
      expect(hidden.body?.error, path).toBe("source_not_found");
    }
  });

  it("a hidden source in a body: POST /dashboards and POST /generate are 404 source_not_found as for an unknown id; no model call, nothing stored", async () => {
    const S = (await s.api("POST", "/api/v1/sources", { name: "pt secret2", key: "pt_secret2", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
    await restrictSource(S);
    const n0 = (await q("SELECT count(*)::int AS n FROM dashboards"))[0].n;
    const model0 = s.fake.requests.length;
    s.script([json(doc("gen", "pt_secret2"))]);
    for (const [path, body] of [["/api/v1/dashboards", (id: string) => ({ sourceId: id, dashboard: doc("x", "pt_secret2") })], ["/api/v1/generate", (id: string) => ({ sourceId: id, request: "Leads per month" })]] as const) {
      const hidden = shape(await s.api("POST", path, body(S), as("editor")));
      const unknown = shape(await s.api("POST", path, body(UNKNOWN), as("editor")));
      expect(hidden, path).toEqual(unknown);
      expect(hidden.status, path).toBe(404);
      expect(hidden.body.error, path).toBe("source_not_found");
    }
    expect(s.fake.requests.length, "the model was not called").toBe(model0);
    expect((await q("SELECT count(*)::int AS n FROM dashboards"))[0].n, "nothing stored").toBe(n0);
  });
});

describe("visible but not allowed, and the role as the ceiling", () => {
  it("a viewer with view: run and export 200; DELETE and PUT 403 forbidden", async () => {
    const A = await newDash("pt view V");
    await restrict(A);
    await grant(A, "token", tok.viewer!.id, "view");
    expect((await s.api("GET", `/api/v1/dashboards/${A}`, undefined, as("viewer"))).status).toBe(200);
    expect((await s.api("POST", `/api/v1/dashboards/${A}/widgets/${W}/run`, {}, as("viewer"))).status).toBe(200);
    expect((await s.api("POST", `/api/v1/dashboards/${A}/widgets/${W}/export?format=csv`, {}, as("viewer"))).status).toBe(200);
    for (const [m, p, b] of [["DELETE", "", undefined], ["PUT", "", { baseVersion: 1, dashboard: doc("x") }]] as const) {
      const r = await s.api(m, `/api/v1/dashboards/${A}${p}`, b, as("viewer"));
      expect([r.status, r.body], m).toEqual([403, { error: "forbidden" }]);
    }
  });

  it("an editor with view: run 200; PUT, DELETE and revert 403 forbidden; the dashboard is unchanged", async () => {
    const A = await newDash("pt view E");
    await restrict(A);
    await grant(A, "token", tok.editor2!.id, "view");
    expect((await s.api("POST", `/api/v1/dashboards/${A}/widgets/${W}/run`, {}, as("editor2"))).status).toBe(200);
    for (const [m, p, b] of [["PUT", "", { baseVersion: 1, dashboard: doc("changed") }], ["DELETE", "", undefined], ["POST", "/revert", { toVersion: 1 }]] as const) {
      const r = await s.api(m, `/api/v1/dashboards/${A}${p}`, b, as("editor2"));
      expect([r.status, r.body], `${m} ${p}`).toEqual([403, { error: "forbidden" }]);
    }
    expect((await s.api("GET", `/api/v1/dashboards/${A}`)).body.dashboard.title).toBe("pt view E");
  });

  it("a viewer with an edit grant is still a viewer: PUT is 403 forbidden from the permission table", async () => {
    const A = await newDash("pt viewer edit");
    await restrict(A);
    await grant(A, "token", tok.viewer!.id, "edit");
    const r = await s.api("PUT", `/api/v1/dashboards/${A}`, { baseVersion: 1, dashboard: doc("x") }, as("viewer"));
    expect([r.status, r.body]).toEqual([403, { error: "forbidden" }]);
  });

  it("a group edit grant and a user view grant combine to edit (a person by bearer JWT)", async () => {
    const A = await newDash("pt combine");
    await restrict(A);
    const jwt = issuer.token({ sub: "pt-combine", name: "Combo", groups: ["analytics", "finance"] });
    // the session does not show the actor id; the owner stamp of a dashboard the person creates does
    const own = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc("pt combine scratch") }, { token: jwt });
    expect(own.status, JSON.stringify(own.body).slice(0, 200)).toBe(201);
    const stamp = (await q("SELECT owner_id, owner_kind FROM dashboards WHERE id = $1", [own.body.id]))[0];
    expect(stamp.owner_kind).toBe("user");
    const uid = stamp.owner_id as string;
    expect(uid).toMatch(/^u_/);
    expect((await s.api("GET", `/api/v1/dashboards/${A}`, undefined, { token: jwt })).status, "no grant yet").toBe(404);
    await grant(A, "user", uid, "view");
    await grant(A, "group", "finance", "edit");
    const r = await s.api("PUT", `/api/v1/dashboards/${A}`, { baseVersion: 1, dashboard: doc("combined") }, { token: jwt });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const other = issuer.token({ sub: "pt-combine-2", name: "Other", groups: ["analytics"] });
    expect((await s.api("PUT", `/api/v1/dashboards/${A}`, { baseVersion: 2, dashboard: doc("x") }, { token: other })).status, "a person without the group").toBe(404);
  });

  it("admin token, admin person and the static token read a restricted dashboard with no grant", async () => {
    const A = await newDash("pt admins");
    await restrict(A);
    expect((await s.api("GET", `/api/v1/dashboards/${A}`)).status, "static").toBe(200);
    expect((await s.api("GET", `/api/v1/dashboards/${A}`, undefined, as("admin"))).status, "admin token").toBe(200);
    expect((await s.api("GET", `/api/v1/dashboards/${A}`, undefined, { token: issuer.token({ sub: "pt-adm", groups: ["platform"] }) })).status, "admin person").toBe(200);
  });
});

describe("the owner", () => {
  it("a dashboard created by an editor token is stamped with owner_kind token and its id; restricted, the owner reads and edits it and another editor gets 404", async () => {
    const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc("pt owned") }, as("editor"));
    expect(r.status).toBe(201);
    expect((await q("SELECT owner_id, owner_kind FROM dashboards WHERE id = $1", [r.body.id]))[0]).toEqual({ owner_id: tok.editor!.id, owner_kind: "token" });
    const p = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc("pt owned by static") });
    expect((await q("SELECT owner_id, owner_kind FROM dashboards WHERE id = $1", [p.body.id]))[0]).toEqual({ owner_id: "static", owner_kind: "static" });
    await restrict(r.body.id);
    expect((await s.api("GET", `/api/v1/dashboards/${r.body.id}`, undefined, as("editor"))).status).toBe(200);
    const put = await s.api("PUT", `/api/v1/dashboards/${r.body.id}`, { baseVersion: 1, dashboard: doc("pt owned 2") }, as("editor"));
    expect(put.status, JSON.stringify(put.body).slice(0, 200)).toBe(200);
    expect((await s.api("GET", `/api/v1/dashboards/${r.body.id}`, undefined, as("editor2"))).status).toBe(404);
  });

  it("owner by kind and id: an owner row of kind token or static whose id is a person's own user id gives that person no owner rights; as kind user it does; a real token owner keeps manage", async () => {
    // the person's derived user id, read from the owner stamp of a dashboard the person creates
    const jwt = issuer.token({ sub: "pt-collide", name: "Collide", groups: ["analytics"] });
    const scratch = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc("pt collide scratch") }, { token: jwt });
    expect(scratch.status).toBe(201);
    const uid = (await q("SELECT owner_id, owner_kind FROM dashboards WHERE id = $1", [scratch.body.id]))[0];
    expect(uid.owner_kind).toBe("user");
    const ownerOnly = async (d: string) => {
      const out: number[] = [];
      out.push((await s.api("GET", `/api/v1/dashboards/${d}/grants`, undefined, { token: jwt })).status);
      out.push((await s.api("POST", `/api/v1/dashboards/${d}/grants`, { principal: { kind: "group", id: "pt-collide-group" }, level: "view" }, { token: jwt })).status);
      out.push((await s.api("PATCH", `/api/v1/dashboards/${d}/access`, { mode: "open" }, { token: jwt })).status);
      return out;
    };
    for (const kind of ["token", "static"]) {
      const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc(`pt collide ${kind}`) }, as("editor"));
      await restrict(r.body.id);
      await q("UPDATE dashboards SET owner_id = $1, owner_kind = $2 WHERE id = $3", [uid.owner_id, kind, r.body.id]);
      expect(await ownerOnly(r.body.id), `kind ${kind}: no level at all`).toEqual([404, 404, 404]);
      expect((await s.api("GET", `/api/v1/dashboards/${r.body.id}`, undefined, { token: jwt })).status, kind).toBe(404);
      expect((await q("SELECT count(*)::int AS n FROM dashboard_grants WHERE dashboard_id = $1", [r.body.id]))[0].n, "nothing granted").toBe(0);
      expect((await q("SELECT access FROM dashboards WHERE id = $1", [r.body.id]))[0].access, "still restricted").toBe("restricted");
      expect((await s.api("GET", `/api/v1/dashboards/${r.body.id}/grants`)).status, "an admin still manages").toBe(200);
    }
    // the control: the same row as kind user is the person's own dashboard
    const own = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc("pt collide user") }, as("editor"));
    await restrict(own.body.id);
    await q("UPDATE dashboards SET owner_id = $1, owner_kind = 'user' WHERE id = $2", [uid.owner_id, own.body.id]);
    expect(await ownerOnly(own.body.id), "kind user: the owner manages").toEqual([200, 201, 200]);
    // a real token owner keeps manage
    const tokOwned = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc("pt token owned") }, as("editor"));
    await restrict(tokOwned.body.id);
    expect((await s.api("GET", `/api/v1/dashboards/${tokOwned.body.id}/grants`, undefined, as("editor"))).status).toBe(200);
    expect((await s.api("PATCH", `/api/v1/dashboards/${tokOwned.body.id}/access`, { mode: "open" }, as("editor"))).status).toBe(200);
  });
});

describe("a dashboard grant runs what is saved; the schema needs the source grant", () => {
  let B = "";
  let C = "";
  beforeAll(async () => {
    B = await newDash("pt on hidden source", source2, "hr");
    C = await newDash("pt on hidden source 2", source2, "hr");
    for (const id of [B, C]) await restrict(id);
    await restrictSource(source2);
    await grant(B, "token", tok.viewer!.id, "view");
    for (const id of [B, C]) await grant(id, "token", tok.editor!.id, "edit");
  });

  it("A viewer runs a dashboard over a hidden source: run and export 200; GET source, schema and suggestions 404 source_not_found", async () => {
    expect((await s.api("POST", `/api/v1/dashboards/${B}/widgets/${W}/run`, {}, as("viewer"))).status).toBe(200);
    expect((await s.api("POST", `/api/v1/dashboards/${B}/widgets/${W}/export?format=csv`, {}, as("viewer"))).status).toBe(200);
    for (const path of ["", "/schema", "/suggestions"]) {
      const r = await s.api("GET", `/api/v1/sources/${source2}${path}`, undefined, as("viewer"));
      expect([r.status, r.body.error], path).toEqual([404, "source_not_found"]);
    }
  });

  it("An editor without the source cannot change the dashboard: PUT, chat and widget edit are 404 source_not_found with no model call", async () => {
    const model0 = s.fake.requests.length;
    for (const [m, p, b] of [["PUT", "", { baseVersion: 1, dashboard: doc("x", "hr") }], ["POST", "/chat", { message: "Add a count", baseVersion: 1 }], ["POST", `/widgets/${W}/edit`, { instruction: "Rename it" }]] as const) {
      const r = await s.api(m, `/api/v1/dashboards/${B}${p}`, b, as("editor"));
      expect([r.status, r.body.error], `${m} ${p}`).toEqual([404, "source_not_found"]);
    }
    expect(s.fake.requests.length).toBe(model0);
  });

  it("Delete and revert need no source grant: both succeed with edit; with view only both are 403", async () => {
    // a version 2 by the static admin, so the revert has something to do
    const v2 = await s.api("PUT", `/api/v1/dashboards/${C}`, { baseVersion: 1, dashboard: doc("pt on hidden source 2 v2", "hr") });
    expect(v2.status, JSON.stringify(v2.body).slice(0, 200)).toBe(200);
    const rv = await s.api("POST", `/api/v1/dashboards/${C}/revert`, { toVersion: 1 }, as("editor"));
    expect(rv.status, JSON.stringify(rv.body).slice(0, 200)).toBe(200);
    expect((await s.api("GET", `/api/v1/dashboards/${C}`)).body.dashboard.title, "reverted: a restore keeps the current name").toBe("pt on hidden source 2 v2");
    expect((await s.api("DELETE", `/api/v1/dashboards/${C}`, undefined, as("editor"))).status).toBe(204);
    for (const [m, p, b] of [["DELETE", "", undefined], ["POST", "/revert", { toVersion: 1 }]] as const) {
      const r = await s.api(m, `/api/v1/dashboards/${B}${p}`, b, as("viewer"));
      expect(r.status, `${m} ${p}`).toBe(403);
    }
  });
});

describe("later slices (it.todo until they land)", () => {
  // 1d-ii (f43d384f): chat GET, Copy for AI, hints/repeats and the source move are tested in tester-access-source-use;
  // 1d-iii (01eba961): the lists and the jobs' run, test and creation order in tester-access-jobs-lists
  it.todo("1d-ii: DELETE /sources/{id} gives a bare 409 source_in_use when a dashboard is hidden from the actor; the route is admin-only, so not reachable through the API yet");
});
