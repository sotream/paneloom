import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { DATABASE_URL, waitFor, withClient } from "./helpers.js";

// per-resource-access 1e-b: the two PATCH .../access routes, the invariant of design 18 (a dashboard on a restricted source is restricted) and the lock order,
// with the races held on a barrier (a real lock held by the test, released when the other side is seen waiting).
let svc: Service;
let src: string;
type Who = { id: string; token: string };
let editor: Who;
let other: Who;
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const as = async (who: Who | null, method: string, path: string, body?: unknown) => {
  const r = await svc.api(method, path, body, who ? { token: who.token } : {});
  return { status: r.status, body: r.body };
};
const mint = async (role: string): Promise<Who> => {
  const b = (await svc.api("POST", "/api/v1/tokens", { name: `${role}-${Math.random().toString(36).slice(2, 7)}`, role })).body;
  return { id: b.id as string, token: b.token as string };
};
const keys = new Map<string, string>();
const newSource = async (key: string) => {
  const id = (await svc.api("POST", "/api/v1/sources", { ...crmBody, key, name: key })).body.id as string;
  keys.set(id, key);
  return id;
};
/** The document of the fixture, with its widgets pointed at the source of the dashboard. */
const docFor = (source: string, title: string, widgets = true) => {
  const doc = JSON.parse(JSON.stringify(D)) as { title: string; widgets: { query: { source: string } }[] };
  for (const w of doc.widgets) w.query.source = keys.get(source)!;
  return { ...doc, title, widgets: widgets ? doc.widgets : [] };
};
const newDash = async (source: string, who?: Who, title = "T", widgets = true) =>
  (await svc.api("POST", "/api/v1/dashboards", { sourceId: source, dashboard: docFor(source, title, widgets) }, who ? { token: who.token } : {})).body.id as string;
const modeOf = async (table: "dashboards" | "sources", id: string) => (await sql(`SELECT access FROM ${table} WHERE id = $1`, [id])).rows[0].access as string;
const openOnRestricted = async () => Number((await sql("SELECT count(*) AS n FROM dashboards d JOIN sources s ON s.id = d.source_id WHERE s.access = 'restricted' AND d.access = 'open'")).rows[0].n);
const audit = async () => (await sql("SELECT text FROM audit WHERE kind = 'access' ORDER BY at, id")).rows.map((r) => r.text as string);
// minting a token writes its own `access` row ("Created token <name> (<role>)", privacy-activity): the changes of access are the other rows
const changes = async () => (await audit()).filter((t) => !t.startsWith("Created token "));
/** Resolves when a backend is waiting on a lock in a statement that contains `like`. */
const blocked = (like: string) =>
  waitFor(async () => (await sql("SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query ILIKE $1", [`%${like}%`])).rowCount! > 0, 20_000);
/** Holds a transaction open on its own connection until `release`. */
async function hold(setup: string[]) {
  const pg = (await import("pg")).default;
  const c = new pg.Client({ connectionString: DATABASE_URL });
  await c.connect();
  await c.query("BEGIN");
  for (const q of setup) await c.query(q);
  return { run: (q: string) => c.query(q), release: async (end = "COMMIT") => { await c.query(end); await c.end(); } };
}

beforeAll(async () => {
  await createFixtures();
  svc = await startService({ RATE_LIMIT_JOB_ACTIONS: "0" });
  src = await newSource("crm");
  [editor, other] = [await mint("editor"), await mint("editor")];
}, 120_000);
afterAll(async () => {
  await svc?.stop();
});

describe("PATCH /dashboards/{id}/access", () => {
  it("a closed body, the role, the lookup, and an audit entry in the same transaction", async () => {
    const id = await newDash(src, editor, "Mine");
    const p = `/api/v1/dashboards/${id}/access`;
    for (const body of [{}, { mode: "closed" }, { mode: "restricted", restrictDashboards: true }, { mode: "restricted", x: 1 }, []]) expect((await as(editor, "PATCH", p, body)).status, JSON.stringify(body)).toBe(400);
    expect((await as(await mint("viewer"), "PATCH", p, { mode: "restricted" })).status).toBe(403);
    // an editor with no grant on an open dashboard holds edit: not manage (403), and a hidden one is 404
    expect((await as(other, "PATCH", p, { mode: "restricted" })).status).toBe(403);
    expect(await changes()).toEqual([]);
    expect((await audit()).every((t) => /^Created token .+ \((viewer|editor|admin)\)$/.test(t))).toBe(true);
    const r = await as(editor, "PATCH", p, { mode: "restricted" });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id, access: { mode: "restricted", level: "manage" } });
    expect((await as(other, "PATCH", p, { mode: "open" })).status).toBe(404);
    expect((await as(editor, "PATCH", p, { mode: "open" })).body).toMatchObject({ access: { mode: "open" } });
    expect(await changes()).toEqual(["Set dashboard Mine to restricted", "Set dashboard Mine to open"]);
    // no change, no entry
    await as(editor, "PATCH", p, { mode: "open" });
    expect(await changes()).toHaveLength(2);
  });
});

describe("a restricted source is not exposed through a dashboard", () => {
  it("1.9a: a use grantee creates a dashboard on an HR source: restricted, owned, and open is 409 source_restricted (admin too)", async () => {
    const hr = await newSource("hr");
    expect((await as(null, "PATCH", `/api/v1/sources/${hr}/access`, { mode: "restricted" })).status).toBe(200);
    await sql("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use')", [hr, editor.id]);
    for (const make of ["create", "generate"]) {
      const r = make === "create"
        ? await as(editor, "POST", "/api/v1/dashboards", { sourceId: hr, dashboard: docFor(hr, "HR1") })
        : (svc.script([{ content: JSON.stringify(docFor(hr, "HR2")) }]), await as(editor, "POST", "/api/v1/generate", { sourceId: hr, request: "overview" }));
      const id = (r.body.id ?? r.body.dashboardId) as string;
      expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
      expect(await modeOf("dashboards", id)).toBe("restricted");
      expect((await sql("SELECT owner_id, owner_kind FROM dashboards WHERE id = $1", [id])).rows[0]).toEqual({ owner_id: editor.id, owner_kind: "token" });
      expect((await as(other, "GET", `/api/v1/dashboards/${id}`)).status).toBe(404);
      for (const who of [editor, null]) expect(await as(who, "PATCH", `/api/v1/dashboards/${id}/access`, { mode: "open" })).toMatchObject({ status: 409, body: { error: "source_restricted" } });
      expect(await modeOf("dashboards", id)).toBe("restricted");
    }
    expect(await openOnRestricted()).toBe(0);
  });

  it("restricting a source with open dashboards: 409 dashboards_open with the jobs at risk, then restrictDashboards in one transaction", async () => {
    const s = await newSource("fin");
    const [a, b] = [await newDash(s, editor, "A"), await newDash(s, other, "B")];
    const tok = await mint("editor");
    const job = (dash: string, id: string, kind: string, role: string | null) =>
      sql(
        `INSERT INTO jobs (kind, name, dashboard_id, config, schedule, timezone, recipients, anchor_at, next_run_at, created_by_id, created_by_kind, created_by_label, created_by_role)
         VALUES ('report', 'r', $1, '{}', '{"frequency":"daily","time":"08:00"}', 'UTC', '{ops@example.test}', now(), now() + interval '30 days', $2, $3, 'x', $4)`, [dash, id, kind, role]);
    await job(a, other.id, "token", null); // a non-owner editor token with no grant: fails
    await job(a, editor.id, "token", null); // the owner token: runs while its role is editor ...
    await sql("UPDATE api_tokens SET role = 'viewer' WHERE id = $1", [editor.id]); // ... and fails once demoted (the role ceiling)
    await job(b, other.id, "token", null); // the owner of B: still fine
    await job(b, tok.id, "token", null); // no grant
    const before = await changes();
    const r = await as(null, "PATCH", `/api/v1/sources/${s}/access`, { mode: "restricted" });
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ error: "dashboards_open", jobs: 3 });
    expect([...r.body.dashboards].sort((x: { title: string }, y: { title: string }) => x.title.localeCompare(y.title))).toEqual([{ id: a, title: "A", jobs: 2 }, { id: b, title: "B", jobs: 1 }]);
    expect(await modeOf("sources", s)).toBe("open");
    expect(await changes()).toEqual(before);
    for (const body of [{ mode: "restricted", restrictDashboards: "yes" }, { mode: "restricted", x: 1 }]) expect((await as(null, "PATCH", `/api/v1/sources/${s}/access`, body)).status).toBe(400);
    expect((await as(await mint("editor"), "PATCH", `/api/v1/sources/${s}/access`, { mode: "restricted" })).status).toBe(403);
    const ok = await as(null, "PATCH", `/api/v1/sources/${s}/access`, { mode: "restricted", restrictDashboards: true });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ id: s, access: { mode: "restricted", level: "admin" } });
    expect([await modeOf("dashboards", a), await modeOf("dashboards", b), await modeOf("sources", s)]).toEqual(["restricted", "restricted", "restricted"]);
    expect((await changes()).slice(before.length).sort()).toEqual(["Set dashboard A to restricted", "Set dashboard B to restricted", "Set source fin to restricted"]);
    // back to open leaves the dashboards restricted
    expect((await as(null, "PATCH", `/api/v1/sources/${s}/access`, { mode: "open" })).status).toBe(200);
    expect([await modeOf("dashboards", a), await modeOf("sources", s)]).toEqual(["restricted", "open"]);
  });

  it("a move onto a restricted source restricts the dashboard in the same statement", async () => {
    const [open1, hr] = [await newSource("m_open"), await newSource("m_hr")];
    await as(null, "PATCH", `/api/v1/sources/${hr}/access`, { mode: "restricted" });
    await sql("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use')", [hr, other.id]);
    const id = await newDash(open1, other, "Mover");
    const empty = docFor(hr, "Mover", false);
    expect((await as(other, "PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: empty, sourceId: hr })).status).toBe(409); // version 1 held widgets: locked
    const fresh = await newDash(open1, other, "Mover", false);
    expect(await modeOf("dashboards", fresh)).toBe("open");
    const r = await as(other, "PUT", `/api/v1/dashboards/${fresh}`, { baseVersion: 1, dashboard: empty, sourceId: hr });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect((await sql("SELECT source_id, access FROM dashboards WHERE id = $1", [fresh])).rows[0]).toEqual({ source_id: hr, access: "restricted" });
    expect(await openOnRestricted()).toBe(0);
  });
});

describe("the two races, source row first and dashboard row second", () => {
  let racer: Who;
  beforeAll(async () => {
    racer = await mint("editor");
  });
  it("a create that read open commits before the restriction and is restricted by it; a create after it is created restricted", async () => {
    const s = await newSource("race1");
    // the barrier: the dashboard_versions insert of the create waits, with the source row already share-locked and the dashboard row written
    const h = await hold(["LOCK TABLE dashboard_versions IN SHARE MODE"]);
    const create = newDash(s, racer, "Racer");
    await blocked("INSERT INTO dashboard_versions");
    const patch = as(null, "PATCH", `/api/v1/sources/${s}/access`, { mode: "restricted", restrictDashboards: true });
    await blocked("FROM sources WHERE id = $1 FOR UPDATE");
    await h.release();
    const [id, r] = [await create, await patch];
    expect(r.status).toBe(200);
    expect(await modeOf("dashboards", id)).toBe("restricted");
    expect(await openOnRestricted()).toBe(0);
    // the restriction first: the create waits on the share lock and sees restricted
    const s2 = await newSource("race2");
    const h2 = await hold(["SELECT 1 FROM sources WHERE id = '" + s2 + "' FOR UPDATE"]);
    const create2 = newDash(s2, racer, "Late");
    await blocked("FROM sources WHERE id = $1 FOR SHARE");
    await h2.run(`UPDATE sources SET access = 'restricted' WHERE id = '${s2}'`);
    await h2.release();
    expect(await modeOf("dashboards", await create2)).toBe("restricted");
    expect(await openOnRestricted()).toBe(0);
  });

  it("opening a dashboard races a source restriction: never an open dashboard on a restricted source", async () => {
    const s = await newSource("race3");
    const id = await newDash(s, racer, "Opener");
    await as(racer, "PATCH", `/api/v1/dashboards/${id}/access`, { mode: "restricted" });
    // the open takes its share lock on the source and waits for the dashboard row; the source PATCH queues behind the share lock, sees the opened dashboard and refuses
    const h = await hold([`SELECT 1 FROM dashboards WHERE id = '${id}' FOR UPDATE`]);
    const open = as(racer, "PATCH", `/api/v1/dashboards/${id}/access`, { mode: "open" });
    await blocked("FROM dashboards WHERE id = $1 FOR UPDATE");
    const patch = as(null, "PATCH", `/api/v1/sources/${s}/access`, { mode: "restricted" });
    await blocked("FROM sources WHERE id = $1 FOR UPDATE");
    await h.release();
    expect((await open).status).toBe(200);
    expect(await patch).toMatchObject({ status: 409, body: { error: "dashboards_open", dashboards: [{ id }] } });
    expect(await openOnRestricted()).toBe(0);
    // the restriction first: the open waits for the source row, then sees restricted
    await as(racer, "PATCH", `/api/v1/dashboards/${id}/access`, { mode: "restricted" });
    const h2 = await hold([`SELECT 1 FROM sources WHERE id = '${s}' FOR UPDATE`]);
    const open2 = as(racer, "PATCH", `/api/v1/dashboards/${id}/access`, { mode: "open" });
    await blocked("FROM sources WHERE id = $1 FOR SHARE");
    await h2.run(`UPDATE sources SET access = 'restricted' WHERE id = '${s}'`);
    await h2.release();
    expect(await open2).toMatchObject({ status: 409, body: { error: "source_restricted" } });
    expect(await openOnRestricted()).toBe(0);
  });
});

describe("a concurrent change under the dashboard open and restrict patches", () => {
  it("a source deleted during the open patch is 404 dashboard_not_found", async () => {
    const owner = await mint("editor");
    const s = await newSource("gone1");
    const id = await newDash(s, owner, "Gone");
    await as(owner, "PATCH", `/api/v1/dashboards/${id}/access`, { mode: "restricted" });
    const h = await hold([`SELECT 1 FROM sources WHERE id = '${s}' FOR UPDATE`]);
    const open = as(owner, "PATCH", `/api/v1/dashboards/${id}/access`, { mode: "open" });
    await blocked("FROM sources WHERE id = $1 FOR SHARE");
    await h.run(`DELETE FROM dashboards WHERE source_id = '${s}'`);
    await h.run(`DELETE FROM sources WHERE id = '${s}'`);
    await h.release();
    expect(await open).toMatchObject({ status: 404, body: { error: "dashboard_not_found" } });
  });

  it("the audit names the source the dashboard has after a concurrent move", async () => {
    const owner = await mint("editor");
    const [a, b] = [await newSource("mv_a"), await newSource("mv_b")];
    const id = await newDash(a, owner, "Moved");
    const h = await hold([`SELECT 1 FROM dashboards WHERE id = '${id}' FOR UPDATE`]);
    const patch = as(owner, "PATCH", `/api/v1/dashboards/${id}/access`, { mode: "restricted" });
    await blocked("FROM dashboards WHERE id = $1 FOR UPDATE");
    await h.run(`UPDATE dashboards SET source_id = '${b}' WHERE id = '${id}'`);
    await h.release();
    expect((await patch).status).toBe(200);
    expect((await sql("SELECT source_id FROM audit WHERE kind = 'access' AND dashboard_id = $1", [id])).rows).toEqual([{ source_id: b }]);
  });
});

describe("RESOURCE_ACCESS_DEFAULT=restricted", () => {
  it("a new source and a new dashboard are restricted, the creator owns the dashboard, other editors do not see it", async () => {
    await svc.stop();
    svc = await startService({ RESOURCE_ACCESS_DEFAULT: "restricted" });
    const [a, b] = [await mint("editor"), await mint("editor")];
    const s = await newSource("dflt");
    expect(await modeOf("sources", s)).toBe("restricted");
    expect((await as(a, "GET", `/api/v1/sources/${s}`)).status).toBe(404);
    await sql("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use')", [s, a.id]);
    const id = await newDash(s, a, "Dflt");
    expect(await modeOf("dashboards", id)).toBe("restricted");
    expect((await sql("SELECT owner_id, owner_kind FROM dashboards WHERE id = $1", [id])).rows[0]).toEqual({ owner_id: a.id, owner_kind: "token" });
    expect((await as(b, "GET", `/api/v1/dashboards/${id}`)).status).toBe(404);
    expect((await as(a, "GET", `/api/v1/dashboards/${id}`)).status).toBe(200);
    // an open source still gets a restricted dashboard from the default
    expect((await as(null, "PATCH", `/api/v1/sources/${s}/access`, { mode: "open" })).status).toBe(200);
    expect(await modeOf("dashboards", await newDash(s, b, "Dflt2"))).toBe("restricted");
  });
});
