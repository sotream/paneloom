import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

// per-resource-access 1e-a: the grant routes, the access audit entry, GET /people and the denied counter. Nothing in the API can set `restricted` yet
// (slice 1e-b), so the tests that need it set it through SQL.
let svc: Service;
let src: string;
let dash: string;
let metricsPort: number;
type Who = { id: string; token: string };
let editorA: Who; // manage by a grant
let editorB: Who; // edit by a grant
let editorC: Who; // no grant
let viewer: Who;
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const as = async (who: Who | null, method: string, path: string, body?: unknown) => {
  const r = await svc.api(method, path, body, who ? { token: who.token } : {});
  return { status: r.status, body: r.body };
};
const UNKNOWN = "00000000-0000-4000-8000-000000000000";
const mint = async (role: string): Promise<Who> => {
  const b = (await svc.api("POST", "/api/v1/tokens", { name: `${role}-${Math.random().toString(36).slice(2, 7)}`, role })).body;
  return { id: b.id as string, token: b.token as string };
};
const count = async (table: string) => Number((await sql(`SELECT count(*) AS n FROM ${table}`)).rows[0].n);
const accessAudit = async () => ((await svc.api("GET", "/api/v1/runs?kind=access&limit=200")).body.runs as { text: string; actor: { kind: string }; dashboardId: string | null; sourceId: string | null; status: string }[]).map((r) => r);
const denied = async () => {
  const t = await (await fetch(`http://127.0.0.1:${metricsPort}/metrics`)).text();
  return Object.fromEntries(t.split("\n").filter((l) => l.startsWith("paneloom_access_denied_total")).map((l) => [l.slice(l.indexOf("{"), l.indexOf("}") + 1), Number(l.split(" ").pop())]));
};
const newDash = async (who?: Who) => (await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D }, who ? { token: who.token } : {})).body.id as string;

beforeAll(async () => {
  await createFixtures();
  svc = await startService({ METRICS_PORT: "{metricsPort}" });
  metricsPort = svc.metricsPort;
  src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  dash = await newDash();
  [editorA, editorB, editorC, viewer] = [await mint("editor"), await mint("editor"), await mint("editor"), await mint("viewer")];
  await sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'manage'), ($1, 'token', $3, 'edit')", [dash, editorA.id, editorB.id]);
}, 120_000);
afterAll(async () => {
  await svc?.stop();
});

describe("closed bodies store nothing", () => {
  it("an unknown key, a wrong kind, use on a dashboard, edit on a source, a blank principal", async () => {
    const before = [await count("dashboard_grants"), await count("source_grants"), await count("audit")];
    const g = { principal: { kind: "group", id: "finance" }, level: "view" };
    const bad: [string, unknown][] = [
      [`/api/v1/dashboards/${dash}/grants`, { ...g, extra: 1 }],
      [`/api/v1/dashboards/${dash}/grants`, { principal: { ...g.principal, label: "x" }, level: "view" }],
      [`/api/v1/dashboards/${dash}/grants`, { principal: { kind: "team", id: "finance" }, level: "view" }],
      [`/api/v1/dashboards/${dash}/grants`, { ...g, level: "use" }],
      [`/api/v1/dashboards/${dash}/grants`, { ...g, level: "owner" }],
      [`/api/v1/dashboards/${dash}/grants`, { principal: { kind: "group", id: "" }, level: "view" }],
      [`/api/v1/dashboards/${dash}/grants`, { principal: { kind: "group", id: "   " }, level: "view" }],
      [`/api/v1/dashboards/${dash}/grants`, { principal: { kind: "user", id: "\t" }, level: "view" }],
      [`/api/v1/dashboards/${dash}/grants`, { principal: { kind: "token", id: "not-a-uuid" }, level: "view" }],
      [`/api/v1/dashboards/${dash}/grants`, { level: "view" }],
      [`/api/v1/dashboards/${dash}/grants`, []],
      [`/api/v1/sources/${src}/grants`, { ...g, level: "edit" }],
      [`/api/v1/sources/${src}/grants`, { ...g, level: "view" }],
      [`/api/v1/sources/${src}/grants`, { ...g, level: "use", extra: true }],
    ];
    for (const [path, body] of bad) expect((await as(null, "POST", path, body)).status, JSON.stringify(body)).toBe(400);
    expect([await count("dashboard_grants"), await count("source_grants"), await count("audit")]).toEqual(before);
  });
});

describe("principal ids", () => {
  it("a space at either end and every control, format or separator character is 400", async () => {
    const before = await count("dashboard_grants");
    for (const id of [" dev", "dev ", " dev ", "d\u0000ev", "d\u0085ev", "d\u202Eev", "d\u200Bev", "d\u2028ev", "d\u2029ev", "d\nev", "\u00A0"])
      for (const kind of ["group", "user"]) expect((await as(null, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind, id }, level: "view" })).status, JSON.stringify(id)).toBe(400);
    expect(await count("dashboard_grants")).toBe(before);
    // an inner space is a group name like any other
    expect((await as(null, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind: "group", id: "data team" }, level: "view" })).status).toBe(201);
  });
});

describe("token grants on a dashboard are admin only", () => {
  it("a non-admin manager gets the same 403 for an existing and a missing token, before any lookup; an admin can", async () => {
    const name = (await sql("SELECT name FROM api_tokens WHERE id = $1", [viewer.id])).rows[0].name as string;
    const a = await as(editorA, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind: "token", id: viewer.id }, level: "view" });
    const b = await as(editorA, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind: "token", id: UNKNOWN }, level: "view" });
    const c = await as(editorA, "POST", `/api/v1/dashboards/${UNKNOWN}/grants`, { principal: { kind: "token", id: viewer.id }, level: "view" });
    expect(a).toEqual(b);
    expect(a).toEqual(c);
    expect(a.status).toBe(403);
    expect(JSON.stringify([a, b, c])).not.toContain(name);
    const fresh = await mint("viewer");
    expect((await as(null, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind: "token", id: fresh.id }, level: "view" })).status).toBe(201);
  });
});

describe("granting", () => {
  it("a grant is 201, a repeat is a change (200), one row, two audit texts; the list has the shape of the spec", async () => {
    const title = D.title;
    const first = await as(null, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind: "group", id: "finance" }, level: "view" });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ principal: { kind: "group", id: "finance", label: "finance" }, level: "view", createdBy: { label: "static token" } });
    const again = await as(null, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind: "group", id: "finance" }, level: "edit" });
    expect(again.status).toBe(200);
    expect(again.body.id).toBe(first.body.id);
    const list = (await as(null, "GET", `/api/v1/dashboards/${dash}/grants`)).body;
    expect(list.mode).toBe("open");
    expect(list.grants.filter((x: { principal: { id: string } }) => x.principal.id === "finance")).toHaveLength(1);
    expect(Object.keys(list.grants[0]).sort()).toEqual(["createdAt", "createdBy", "effectiveLevel", "id", "level", "principal"]);
    const texts = (await accessAudit()).map((a) => a.text);
    expect(texts).toContain(`Granted view on dashboard ${title} to group finance`);
    expect(texts).toContain(`Changed ${title} for group finance to edit`);
    const entry = (await accessAudit()).find((a) => a.text.startsWith("Granted view"))!;
    expect(entry).toMatchObject({ status: "ok", dashboardId: dash, actor: { kind: "static" } });
  });

  it("a token principal is named by its token name, an unknown token is 400, a user not in people is allowed with an empty label", async () => {
    const t = await as(null, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind: "token", id: viewer.id }, level: "view" });
    expect(t.status).toBe(201);
    const name = (await sql("SELECT name FROM api_tokens WHERE id = $1", [viewer.id])).rows[0].name;
    expect(t.body.principal.label).toBe(name);
    expect((await accessAudit()).map((a) => a.text)).toContain(`Granted view on dashboard ${D.title} to token ${name}`);
    expect((await as(null, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind: "token", id: UNKNOWN }, level: "view" })).status).toBe(400);
    const u = await as(null, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind: "user", id: "u_" + "a".repeat(32) }, level: "view" });
    expect([u.status, u.body.principal.label]).toEqual([201, ""]);
    // no email, no id of a person in the text of the entry
    expect((await accessAudit()).map((a) => a.text)).toContain(`Granted view on dashboard ${D.title} to user user`);
  });

  it("a source grant is admin only and has the level use", async () => {
    const ok = await as(null, "POST", `/api/v1/sources/${src}/grants`, { principal: { kind: "group", id: "analysts" }, level: "use" });
    expect(ok.status).toBe(201);
    expect((await as(editorA, "POST", `/api/v1/sources/${src}/grants`, { principal: { kind: "group", id: "x" }, level: "use" })).status).toBe(403);
    expect((await as(editorA, "GET", `/api/v1/sources/${src}/grants`)).status).toBe(403);
    expect((await as(null, "GET", `/api/v1/sources/${src}/grants`)).body).toMatchObject({ mode: "open", grants: [{ principal: { kind: "group", id: "analysts" }, level: "use" }] });
    expect((await accessAudit()).map((a) => a.text)).toContain("Granted use on source CRM to group analysts");
    expect((await as(null, "DELETE", `/api/v1/sources/${src}/grants/${ok.body.id}`)).status).toBe(204);
    expect((await accessAudit()).map((a) => a.text)).toContain("Revoked use on source CRM from group analysts");
  });
});

describe("who may grant", () => {
  it("a manage holder grants, an edit holder, a viewer and a caller with no grant cannot", async () => {
    const body = { principal: { kind: "group", id: "ops" }, level: "edit" };
    expect((await as(editorA, "POST", `/api/v1/dashboards/${dash}/grants`, body)).status).toBe(201);
    expect((await as(editorA, "GET", `/api/v1/dashboards/${dash}/grants`)).status).toBe(200);
    expect((await as(editorB, "POST", `/api/v1/dashboards/${dash}/grants`, { ...body, level: "view" })).status).toBe(403);
    expect((await as(editorB, "GET", `/api/v1/dashboards/${dash}/grants`)).status).toBe(403);
    expect((await as(editorC, "POST", `/api/v1/dashboards/${dash}/grants`, body)).status).toBe(403);
    // a viewer with a manage grant is stopped by the role, before the dashboard is read
    await sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'manage') ON CONFLICT (dashboard_id, principal_kind, principal_id) DO UPDATE SET level = 'manage'", [dash, viewer.id]);
    expect(await as(viewer, "POST", `/api/v1/dashboards/${dash}/grants`, body)).toMatchObject({ status: 403, body: { error: "forbidden" } });
    expect((await as(viewer, "GET", "/api/v1/people")).status).toBe(403);
  });

  it("nobody changes their own grant", async () => {
    expect((await as(editorA, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind: "token", id: editorA.id }, level: "view" })).status).toBe(403);
    const mine = (await sql("SELECT id FROM dashboard_grants WHERE dashboard_id = $1 AND principal_id = $2", [dash, editorA.id])).rows[0].id;
    expect((await as(editorA, "DELETE", `/api/v1/dashboards/${dash}/grants/${mine}`)).status).toBe(403);
    expect(await count("dashboard_grants")).toBeGreaterThan(0);
    expect((await sql("SELECT level FROM dashboard_grants WHERE id = $1", [mine])).rows[0].level).toBe("manage");
  });

  it("the owner is not revocable", async () => {
    const mine = await newDash(editorC);
    await sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'edit')", [mine, editorC.id]);
    const row = (await sql("SELECT id FROM dashboard_grants WHERE dashboard_id = $1", [mine])).rows[0].id;
    expect((await as(null, "DELETE", `/api/v1/dashboards/${mine}/grants/${row}`)).status).toBe(403);
    expect(await count("dashboard_grants")).toBeGreaterThan(0);
    expect((await sql("SELECT 1 FROM dashboard_grants WHERE id = $1", [row])).rowCount).toBe(1);
    // the owner of a dashboard manages it with no grant row
    expect((await as(editorC, "GET", `/api/v1/dashboards/${mine}/grants`)).status).toBe(200);
  });
});

describe("a grant of another resource", () => {
  it("is 404 grant_not_found, the same body as an unknown id, and the grant remains", async () => {
    const other = await newDash();
    const g = (await as(null, "POST", `/api/v1/dashboards/${other}/grants`, { principal: { kind: "group", id: "elsewhere" }, level: "view" })).body.id;
    const sg = (await as(null, "POST", `/api/v1/sources/${src}/grants`, { principal: { kind: "group", id: "elsewhere" }, level: "use" })).body.id;
    const mine = await as(null, "DELETE", `/api/v1/dashboards/${dash}/grants/${g}`);
    const unknown = await as(null, "DELETE", `/api/v1/dashboards/${dash}/grants/${UNKNOWN}`);
    expect(mine).toEqual(unknown);
    expect(mine).toMatchObject({ status: 404, body: { error: "grant_not_found" } });
    expect((await as(null, "DELETE", `/api/v1/dashboards/${dash}/grants/${sg}`)).status).toBe(404);
    expect((await as(null, "DELETE", `/api/v1/sources/${src}/grants/${g}`)).status).toBe(404);
    expect((await as(null, "DELETE", `/api/v1/dashboards/${dash}/grants/not-a-uuid`)).body.error).toBe("grant_not_found");
    expect((await sql("SELECT 1 FROM dashboard_grants WHERE id = $1", [g])).rowCount).toBe(1);
    expect((await sql("SELECT 1 FROM source_grants WHERE id = $1", [sg])).rowCount).toBe(1);
  });

  it("errors name no id and no title", async () => {
    const r = await svc.api("POST", `/api/v1/dashboards/${UNKNOWN}/grants`, { principal: { kind: "group", id: "g" }, level: "view" });
    expect(r.status).toBe(404);
    expect(JSON.stringify(r.body)).toBe('{"error":"dashboard_not_found","message":"No such dashboard."}');
  });
});

describe("the access entry is part of the change", () => {
  it("a failing audit write rolls the grant back, and a refusal writes no entry", async () => {
    await sql("ALTER TABLE audit ADD CONSTRAINT test_no_access CHECK (kind <> 'access') NOT VALID");
    try {
      const n = await count("dashboard_grants");
      expect((await as(null, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind: "group", id: "rolled-back" }, level: "view" })).status).toBe(500);
      expect(await count("dashboard_grants")).toBe(n);
      const row = (await sql("SELECT id FROM dashboard_grants WHERE principal_id = 'finance'")).rows[0].id;
      expect((await as(null, "DELETE", `/api/v1/dashboards/${dash}/grants/${row}`)).status).toBe(500);
      expect((await sql("SELECT 1 FROM dashboard_grants WHERE id = $1", [row])).rowCount).toBe(1);
    } finally {
      await sql("ALTER TABLE audit DROP CONSTRAINT test_no_access");
    }
    const before = (await accessAudit()).length;
    expect((await as(editorB, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind: "group", id: "g" }, level: "view" })).status).toBe(403);
    expect((await accessAudit()).length).toBe(before);
  });
});

describe("refusals are counted", () => {
  it("a hidden dashboard counts in paneloom_access_denied_total and logs no id", async () => {
    const hidden = await newDash();
    await sql("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [hidden]);
    const before = (await denied())['{resource="dashboard",verb="read"}'] ?? 0;
    const mark = svc.proc.stdout().length;
    for (let i = 0; i < 5; i++) expect((await as(editorC, "GET", `/api/v1/dashboards/${hidden}`)).status).toBe(404);
    expect((await denied())['{resource="dashboard",verb="read"}']).toBe(before + 5);
    expect(await count("audit")).toBeGreaterThan(0);
    // the line of this refusal (the generic request line of the server names the path, as for every request)
    const lines = (svc.proc.stdout().slice(mark) + svc.proc.stderr()).split("\n").filter((l) => l.includes("access refused"));
    expect(lines).toHaveLength(5);
    expect(lines.join("")).not.toContain(hidden);
    expect(JSON.parse(lines[0]!)).toMatchObject({ level: "info", route: "/api/v1/dashboards/:id", status: 404, actor: editorC.id });
    expect((await accessAudit()).every((a) => a.dashboardId !== hidden)).toBe(true);
  });
});

describe("the views and token mode", () => {
  it("the views carry the caller's own level by role, and no grants", async () => {
    const open = await newDash();
    const level = async (who: Who | null) => (await as(who, "GET", `/api/v1/dashboards/${open}`)).body.access;
    expect(await level(null)).toEqual({ mode: "open", level: "manage" });
    expect(await level(editorC)).toEqual({ mode: "open", level: "edit" });
    expect(await level(viewer)).toEqual({ mode: "open", level: "view" });
    expect(JSON.stringify((await as(null, "GET", `/api/v1/dashboards/${open}`)).body)).not.toContain("grants");
    expect((await as(null, "GET", `/api/v1/sources/${src}`)).body.access).toEqual({ mode: "open", level: "admin" });
    expect((await as(editorC, "GET", `/api/v1/sources/${src}`)).body.access).toEqual({ mode: "open", level: "use" });
    expect((await svc.api("GET", "/api/v1/dashboards")).body.dashboards[0]).toHaveProperty("restricted", false);
    expect(Number.isNaN(Date.parse((await svc.api("GET", "/api/v1/dashboards")).body.dashboards[0].createdAt))).toBe(false);
  });

  it("GET /session has only expiresAt added and the static token sees every restricted resource", async () => {
    const s = await svc.api("GET", "/api/v1/session");
    expect(Object.keys(s.body).sort()).toEqual(["actor", "expiresAt", "ok", "version"]);
    expect(s.body.actor).toEqual({ kind: "static", role: "admin", label: "static token" });
    await sql("UPDATE dashboards SET access = 'restricted'");
    await sql("UPDATE sources SET access = 'restricted'");
    const all = (await count("dashboards")) as number;
    expect((await svc.api("GET", "/api/v1/dashboards")).body.dashboards).toHaveLength(all);
    expect((await svc.api("GET", `/api/v1/dashboards/${dash}`)).status).toBe(200);
    expect((await svc.api("GET", `/api/v1/sources/${src}`)).status).toBe(200);
    expect((await svc.api("GET", "/api/v1/sources")).body.sources).toHaveLength(1);
    expect((await svc.api("GET", `/api/v1/dashboards/${dash}/grants`)).body.mode).toBe("restricted");
    await sql("UPDATE dashboards SET access = 'open'");
    await sql("UPDATE sources SET access = 'open'");
  });
});

describe("GET /people", () => {
  it("lists id, label and last seen only, at most 20, filtered by q, for an editor", async () => {
    await sql("INSERT INTO people (id, label) SELECT 'u_' || g, 'Person ' || g FROM generate_series(1, 25) g");
    await sql("INSERT INTO people (id, label) VALUES ('u_pct', '100% real'), ('u_other', 'Zed')");
    const all = await as(editorC, "GET", "/api/v1/people");
    expect(all.status).toBe(200);
    expect(all.body.people).toHaveLength(20);
    for (const p of all.body.people) expect(Object.keys(p).sort()).toEqual(["id", "label", "role"]);
    expect(JSON.stringify(all.body)).not.toMatch(/@/);
    expect((await as(editorC, "GET", "/api/v1/people?q=zed")).body.people.map((p: { id: string }) => p.id)).toEqual(["u_other"]);
    // a wildcard of LIKE is a plain character
    expect((await as(editorC, "GET", "/api/v1/people?q=%25")).body.people.map((p: { id: string }) => p.id)).toEqual(["u_pct"]);
    expect((await as(editorC, "GET", `/api/v1/people?q=${"x".repeat(81)}`)).status).toBe(400);
    // a user principal shows the label of people once they have signed in
    await as(null, "POST", `/api/v1/dashboards/${dash}/grants`, { principal: { kind: "user", id: "u_other" }, level: "view" });
    const g = (await as(null, "GET", `/api/v1/dashboards/${dash}/grants`)).body.grants.find((x: { principal: { id: string } }) => x.principal.id === "u_other");
    expect(g.principal.label).toBe("Zed");
  });
});
