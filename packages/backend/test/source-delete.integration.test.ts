import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crmBody, createFixtures, D, SANDBOX_WRITER, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

let svc: Service;
let editor: string;
const CSV = "id,name,amount\n1,a,10\n2,b,20\n";
const NIL = "00000000-0000-4000-8000-000000000000";
const del = (id: string, q = "", token?: string) => svc.api("DELETE", `/api/v1/sources/${id}${q}`, undefined, token ? { token } : {});
const count = (table: string, where = "true") => withClient(async (c) => Number((await c.query(`SELECT count(*) AS n FROM ${table} WHERE ${where}`)).rows[0].n));

async function source(key: string): Promise<string> {
  return (await svc.api("POST", "/api/v1/sources", { ...crmBody, key })).body.id;
}
/** Dashboards of a source: the fixture document, pointed at the source's key. */
async function dashboards(sourceId: string, titles: string[], key = "crm"): Promise<string[]> {
  const doc = JSON.stringify(D).replaceAll('"crm"', JSON.stringify(key));
  const ids: string[] = [];
  for (const title of titles) {
    const r = await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...JSON.parse(doc), title } });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    ids.push(r.body.id);
  }
  return ids;
}
const deleteRows = async (): Promise<{ status: string; text: string; source_id: string; dashboard_id: string | null; actor_kind: string | null }[]> =>
  withClient(async (c) => (await c.query("SELECT status, text, source_id, dashboard_id, actor_kind FROM audit WHERE kind = 'delete' ORDER BY at, id")).rows);

beforeAll(async () => {
  await createFixtures();
  svc = await startService();
  editor = (await svc.api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body.token;
});
afterAll(async () => {
  await svc?.stop();
});

describe("deleting a source", () => {
  it("deletes the source and its dashboards when the number matches, and answers 204", async () => {
    const id = await source("a");
    const other = await source("b");
    const [d1, d2, d3] = await dashboards(id, ["One", "Two", "Three"], "a");
    const [keep] = await dashboards(other, ["Keep"], "b");
    const r = await del(id, "?dashboards=3");
    expect([r.status, r.body]).toEqual([204, null]);
    for (const d of [d1, d2, d3]) expect((await svc.api("GET", `/api/v1/dashboards/${d}`)).status).toBe(404);
    expect((await svc.api("GET", `/api/v1/sources/${id}`)).status).toBe(404);
    expect(await count("dashboard_versions", `dashboard_id IN ('${d1}', '${d2}', '${d3}')`)).toBe(0);
    expect((await svc.api("GET", `/api/v1/dashboards/${keep}`)).status).toBe(200);
    await del(other, "?dashboards=1");
  });

  it("deletes nothing and lists the current dashboards when the number differs", async () => {
    const id = await source("c");
    await dashboards(id, ["A", "B", "C"], "c");
    const added = (await dashboards(id, ["D"], "c"))[0];
    for (const q of ["?dashboards=3", "?dashboards=5", "?dashboards=0"]) {
      const r = await del(id, q);
      expect([r.status, r.body.error], q).toEqual([409, "dashboards_changed"]);
      expect(r.body.dashboards.map((d: { title: string }) => d.title).sort()).toEqual(["A", "B", "C", "D"]);
      expect(Object.keys(r.body.dashboards[0]).sort()).toEqual(["id", "title"]);
    }
    expect((await svc.api("GET", `/api/v1/dashboards/${added}`)).status).toBe(200);
    expect((await svc.api("GET", `/api/v1/sources/${id}`)).status).toBe(200);
    // the list from the 409 is the one to confirm
    expect((await del(id, "?dashboards=4")).status).toBe(204);
  });

  it("answers source_in_use without the parameter and 400 for a malformed one", async () => {
    const id = await source("d");
    const [d] = await dashboards(id, ["X"], "d");
    const r = await del(id);
    expect([r.status, r.body.error]).toEqual([409, "source_in_use"]);
    for (const q of ["?dashboards=", "?dashboards=-1", "?dashboards=x", "?dashboards=1.5"]) {
      const bad = await del(id, q);
      expect([bad.status, bad.body.issues?.[0]?.path], q).toEqual([400, "/dashboards"]);
    }
    expect((await svc.api("GET", `/api/v1/dashboards/${d}`)).status).toBe(200);
    await del(id, "?dashboards=1");
  });

  it("deletes a source without dashboards with or without the parameter; an unknown source is a 404", async () => {
    const [a, b] = [await source("e"), await source("f")];
    expect((await del(a)).status).toBe(204);
    expect((await del(b, "?dashboards=0")).status).toBe(204);
    expect((await del(NIL, "?dashboards=0")).body.error).toBe("source_not_found");
  });

  it("drops the dataset of a CSV source", async () => {
    const up = await svc.api("POST", "/api/v1/sources/csv?key=sales&name=Sales", undefined, { raw: CSV, headers: { "content-type": "text/csv" } });
    expect(up.status).toBe(201);
    const datasetId = await withClient(async (c) => (await c.query("SELECT dataset_id FROM sources WHERE id = $1", [up.body.id])).rows[0].dataset_id as string);
    const schemas = async () => {
      const c = new pg.Client({ connectionString: SANDBOX_WRITER });
      await c.connect();
      try {
        return (await c.query("SELECT 1 FROM pg_namespace WHERE nspname = $1", [`csv_${datasetId}`])).rowCount;
      } finally {
        await c.end();
      }
    };
    expect(await schemas()).toBe(1);
    expect((await del(up.body.id)).status).toBe(204);
    expect(await schemas()).toBe(0);
  });

  it("is refused for an editor, and nothing is deleted", async () => {
    const id = await source("g");
    await dashboards(id, ["Z"], "g");
    const r = await del(id, "?dashboards=1", editor);
    expect(r.status).toBe(403);
    expect((await svc.api("GET", `/api/v1/sources/${id}`)).status).toBe(200);
    expect((await svc.api("GET", `/api/v1/dashboards?sourceId=${id}`)).body.dashboards).toHaveLength(1);
    await del(id, "?dashboards=1");
  });

  it("writes one audit row for the source and one per dashboard, readable with kind=delete and without data", async () => {
    await withClient((c) => c.query("DELETE FROM audit"));
    const id = await source("h");
    const ids = await dashboards(id, ["Alpha", "Beta"], "h");
    await del(id, "?dashboards=2");
    await del(id, "?dashboards=2"); // already gone: refused, writes nothing
    const rows = await deleteRows();
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.status === "ok" && r.source_id === id && r.actor_kind !== null)).toBe(true);
    expect(rows.find((r) => r.dashboard_id === null)?.text).toBe("Deleted source CRM with 2 dashboards");
    expect(rows.filter((r) => r.dashboard_id !== null).map((r) => [r.dashboard_id, r.text]).sort()).toEqual(
      ids.map((i, n) => [i, `Deleted dashboard ${["Alpha", "Beta"][n]}`]).sort(),
    );
    const log = await svc.api("GET", "/api/v1/runs?kind=delete&limit=10");
    expect(log.body.runs).toHaveLength(3);
    expect(log.body.runs.every((r: { kind: string; actor: unknown }) => r.kind === "delete" && r.actor)).toBe(true);
    expect(JSON.stringify(log.body)).not.toContain("CANARY-SAMPLE");
    expect((await svc.api("GET", "/api/v1/runs?kind=nope")).body.issues[0].message).toBe("Must be generate, edit, run, delete, chat, replace, export, alert, report, notify, job, access or settings.");
  });
});

describe("GET /dashboards?sourceId=", () => {
  it("limits the list to one source and rejects a malformed id", async () => {
    const [a, b] = [await source("i"), await source("j")];
    await dashboards(a, ["In a"], "i");
    await dashboards(b, ["In b 1", "In b 2"], "j");
    const list = (id: string) => svc.api("GET", `/api/v1/dashboards?sourceId=${id}`);
    expect((await list(a)).body.dashboards.map((d: { title: string }) => d.title)).toEqual(["In a"]);
    expect((await list(b)).body.dashboards).toHaveLength(2);
    expect((await list(NIL)).body.dashboards).toEqual([]);
    const bad = await list("x");
    expect([bad.status, bad.body.issues[0].path]).toEqual([400, "/sourceId"]);
    for (const id of [a, b]) await del(id, `?dashboards=${id === a ? 1 : 2}`);
  });
});
