import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

// per-resource-access-corrections-5: a move to another source clears the chat of the dashboard in the move's transaction.
let svc: Service;
type Who = { id: string; token: string };
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const as = async (who: Who | null, method: string, path: string, body?: unknown) => {
  const r = await svc.api(method, path, body, who ? { token: who.token } : {});
  return { status: r.status, body: r.body };
};
const mint = async (role: string): Promise<Who> => {
  const b = (await svc.api("POST", "/api/v1/tokens", { name: `${role}-${Math.random().toString(36).slice(2, 7)}`, role })).body;
  return { id: b.id as string, token: b.token as string };
};
const newSource = async (key: string) => (await svc.api("POST", "/api/v1/sources", { ...crmBody, key, name: key })).body.id as string;
const empty = (title: string) => ({ ...JSON.parse(JSON.stringify(D)), title, widgets: [] });
const newDash = async (source: string, title: string) => (await svc.api("POST", "/api/v1/dashboards", { sourceId: source, dashboard: empty(title) })).body.id as string;
const seed = async (id: string) => {
  await sql("INSERT INTO dashboard_messages (dashboard_id, role, text) VALUES ($1, 'user', 'SECRET-A-TEXT')", [id]);
  await sql("INSERT INTO dashboard_messages (dashboard_id, role, text, outcome, detail) VALUES ($1, 'assistant', 'Remove SECRET-A-WIDGET?', 'propose_remove', '{\"widgets\":[]}')", [id]);
};
const thread = async (id: string) => JSON.stringify((await svc.api("GET", `/api/v1/dashboards/${id}/chat`)).body);
const messages = async (id: string) => Number((await sql("SELECT count(*) AS n FROM dashboard_messages WHERE dashboard_id = $1", [id])).rows[0].n);
const move = (id: string, v: number, title: string, to?: string) => svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: v, dashboard: empty(title), ...(to ? { sourceId: to } : {}) });
const clears = async () => (await sql("SELECT text, kind, source_id, dashboard_id FROM audit WHERE text LIKE 'Cleared the chat%' ORDER BY at")).rows;

let a: string;
let b: string;
beforeAll(async () => {
  await createFixtures();
  svc = await startService({ RATE_LIMIT_JOB_ACTIONS: "0" });
  [a, b] = [await newSource("crm"), await newSource("crm2")];
}, 120_000);
afterAll(async () => {
  await svc?.stop();
});

describe("a cross-source move clears the chat", () => {
  it("empties the thread and its proposals, and writes one labels-only entry", async () => {
    const id = await newDash(a, "Moving");
    await seed(id);
    expect(await thread(id)).toContain("SECRET-A-TEXT");
    const r = await move(id, 1, "Moving", b);
    expect(r.status).toBe(200);
    const t = await thread(id);
    expect(t).not.toContain("SECRET-A");
    expect(await messages(id)).toBe(0);
    const rows = (await clears()).filter((x) => x.dashboard_id === id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ text: "Cleared the chat of dashboard Moving (source changed)", kind: "access", source_id: b });
  });

  it("keeps the chat on a save without a move and on a PUT that names the current source", async () => {
    const id = await newDash(a, "Stays");
    await seed(id);
    expect((await move(id, 1, "Stays")).status).toBe(200);
    expect((await move(id, 2, "Stays", a)).status).toBe(200);
    expect(await messages(id)).toBe(2);
    expect((await clears()).filter((x) => x.dashboard_id === id)).toHaveLength(0);
  });

  it("commits the clear with the move: a failing audit write rolls both back", async () => {
    const id = await newDash(a, "Atomic");
    await seed(id);
    await sql("CREATE OR REPLACE FUNCTION pt_fail() RETURNS trigger AS $$ BEGIN IF NEW.text LIKE 'Cleared the chat%' THEN RAISE EXCEPTION 'no'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql");
    await sql("CREATE TRIGGER pt_fail BEFORE INSERT ON audit FOR EACH ROW EXECUTE FUNCTION pt_fail()");
    try {
      expect((await move(id, 1, "Atomic", b)).status).toBeGreaterThanOrEqual(500);
    } finally {
      await sql("DROP TRIGGER pt_fail ON audit");
    }
    expect(await messages(id)).toBe(2);
    const d = (await sql("SELECT source_id, current_version FROM dashboards WHERE id = $1", [id])).rows[0];
    expect(d).toMatchObject({ source_id: a, current_version: 1 });
  });

  it("a refused move (source_locked, version_conflict, a hidden caller) keeps the chat", async () => {
    const id = await newDash(a, "Refused");
    await seed(id);
    expect((await move(id, 9, "Refused", b)).status).toBe(409);
    const viewer = await mint("viewer");
    expect((await as(viewer, "PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: empty("Refused"), sourceId: b })).status).toBe(403);
    // a restricted dashboard the caller has no grant on is not found, and nothing is cleared
    await sql("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [id]);
    const editor = await mint("editor");
    expect((await as(editor, "PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: empty("Refused"), sourceId: b })).status).toBe(404);
    expect(await messages(id)).toBe(2);
  });
});
