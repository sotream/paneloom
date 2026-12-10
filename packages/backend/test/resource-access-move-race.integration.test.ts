import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { DATABASE_URL, waitFor, withClient } from "./helpers.js";

// per-resource-access design 18: the source MOVE takes the target source row FOR SHARE before the dashboard row, and a move onto a restricted source
// restricts the dashboard in the same statement. Both interleavings with a source restriction, held on a barrier (a real lock held by the test).
let svc: Service;
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const newSource = async (key: string) => {
  const id = (await svc.api("POST", "/api/v1/sources", { ...crmBody, key, name: key })).body.id as string;
  return id;
};
/** A dashboard document without widgets (a move is refused while widgets exist). */
const docFor = () => {
  const doc = JSON.parse(JSON.stringify(D)) as { title: string; widgets: unknown[] };
  return { ...doc, title: "Mover", widgets: [] };
};
const newDash = async (source: string) => (await svc.api("POST", "/api/v1/dashboards", { sourceId: source, dashboard: docFor() })).body.id as string;
const move = (id: string, to: string) => svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: docFor(), sourceId: to });
const row = async (id: string) => (await sql("SELECT source_id, access FROM dashboards WHERE id = $1", [id])).rows[0] as { source_id: string; access: string };
const openOnRestricted = async () => Number((await sql("SELECT count(*) AS n FROM dashboards d JOIN sources s ON s.id = d.source_id WHERE s.access = 'restricted' AND d.access = 'open'")).rows[0].n);
const blocked = (like: string) =>
  waitFor(async () => (await sql("SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query ILIKE $1", [`%${like}%`])).rowCount! > 0, 20_000);
async function hold(setup: string[]) {
  const pg = (await import("pg")).default;
  const c = new pg.Client({ connectionString: DATABASE_URL });
  await c.connect();
  await c.query("BEGIN");
  for (const q of setup) await c.query(q);
  return { run: (q: string) => c.query(q), release: async () => { await c.query("COMMIT"); await c.end(); } };
}

beforeAll(async () => {
  await createFixtures();
  svc = await startService({ RATE_LIMIT_JOB_ACTIONS: "0" });
}, 120_000);
afterAll(async () => {
  await svc?.stop();
});

describe("a source move races a restriction of its target source", () => {
  it("a move that read the target open commits before the restriction takes its lock; the restriction then restricts the moved dashboard", async () => {
    const [from, to] = [await newSource("mv1_from"), await newSource("mv1_to")];
    const id = await newDash(from);
    // the barrier: the dashboard row is held, so the move waits at its row lock (restore-once: the row is locked with SELECT ... FOR UPDATE inside the transaction, before the UPDATE) with the target source row already read (open) and share-locked.
    // (The UPDATE itself takes a key-share lock on the target through the foreign key, so only a barrier before it tells the explicit lock apart.)
    const h = await hold([`SELECT 1 FROM dashboards WHERE id = '${id}' FOR UPDATE`]);
    const mv = move(id, to);
    await blocked("SELECT current_version FROM dashboards WHERE id = $1 FOR UPDATE");
    const patch = svc.api("PATCH", `/api/v1/sources/${to}/access`, { mode: "restricted", restrictDashboards: true });
    await blocked("FROM sources WHERE id = $1 FOR UPDATE"); // the restriction waits for the move's share lock
    await h.release();
    const [m, p] = [await mv, await patch];
    expect(m.status, JSON.stringify(m.body)).toBe(200);
    expect(p.status, JSON.stringify(p.body)).toBe(200);
    expect(await row(id)).toEqual({ source_id: to, access: "restricted" });
    expect(await openOnRestricted()).toBe(0);
  });

  it("a restriction that commits first restricts a move that starts after it, in the same statement", async () => {
    const [from, to] = [await newSource("mv2_from"), await newSource("mv2_to")];
    const id = await newDash(from);
    const h = await hold([`SELECT 1 FROM sources WHERE id = '${to}' FOR UPDATE`]);
    const mv = move(id, to);
    await blocked("FROM sources WHERE id = $1 FOR SHARE"); // the move waits for the restriction's row lock
    await h.run(`UPDATE sources SET access = 'restricted' WHERE id = '${to}'`);
    await h.release();
    const m = await mv;
    expect(m.status, JSON.stringify(m.body)).toBe(200);
    expect(await row(id)).toEqual({ source_id: to, access: "restricted" });
    expect(await openOnRestricted()).toBe(0);
  });
});
