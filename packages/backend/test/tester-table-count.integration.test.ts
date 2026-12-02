import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/*
 * Black-box tests of ask-ai-source-select, group 1b (`tableCount` on the source view), written by the tester from the
 * proposal ("The table count of a database source") and tasks 1b.1 to 1b.3: a nullable count written by the connect
 * check and by every later successful introspection; returned as `tableCount` on a postgres or mysql view while not null;
 * no route and no body accepts it (400); a CSV view has none; nothing is written to the user data source. (The migration
 * and its fixture are the upgrade tests' job; the API after an upgrade is checked here by nulling the column.) MySQL needs
 * a server and is not run here.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
const CSV = { "content-type": "text/csv" };
const DB = new URL(process.env.TEST_DATABASE_URL ?? "");
const FIELDS = { host: DB.hostname, port: Number(DB.port || 5432), database: "pa_src", user: "pa_reader", password: "reader-test-only", schema: "crm", sslmode: "disable" };
const listed = async (id: string): Promise<Any> => ((await s.api("GET", "/api/v1/sources")).body.sources as Any[]).find((x) => x.id === id);
const setNull = (id: string) => withClient((c) => c.query("UPDATE sources SET table_count = NULL WHERE id = $1", [id]));
const stored = async (id: string) => (await withClient((c) => c.query("SELECT table_count FROM sources WHERE id = $1", [id]))).rows[0].table_count;

beforeAll(async () => {
  await createFixtures();
  s = await startService();
}, 180_000);
afterAll(async () => {
  await admin("DROP TABLE IF EXISTS crm.tc_extra", "pa_src").catch(() => undefined);
  await s?.stop();
});

describe("tableCount on the source view", () => {
  it("a new postgres source has its count from the connect check, equal to POST /sources/test, and in the list", async () => {
    const test = await s.api("POST", "/api/v1/sources/test", FIELDS);
    expect(test.status, JSON.stringify(test.body)).toBe(200);
    expect((await s.api("POST", "/api/v1/sources/test", { ...FIELDS, tableCount: 5 })).status).toBe(400);
    const r = await s.api("POST", "/api/v1/sources", crmBody);
    expect(r.status).toBe(201);
    expect(r.body.tableCount).toBe(test.body.tables);
    expect(r.body.tableCount).toBe(2); // crm.leads and the view crm.slow
    expect(await stored(r.body.id)).toBe(2);
    expect((await listed(r.body.id)).tableCount).toBe(2);
  });

  it("a CSV view has no tableCount; the other keys stay", async () => {
    const r = await s.api("POST", "/api/v1/sources/csv?name=Counts", undefined, { raw: "id,amount\n1,2\n2,3\n", headers: CSV });
    expect(r.status).toBe(201);
    expect(Object.keys(r.body)).not.toContain("tableCount");
    const v = await listed(r.body.id);
    expect(Object.keys(v)).not.toContain("tableCount");
    expect(v.dataset.rowCount).toBe(2);
  });

  it("while the count is null the view has no tableCount key; the next introspection writes it, and a later one updates it", async () => {
    const r = await s.api("POST", "/api/v1/sources", { ...crmBody, key: "crm_nullable", name: "CRM nullable" });
    expect(r.status).toBe(201);
    const id = r.body.id as string;
    await setNull(id); // a source not introspected since the migration
    expect(Object.keys(await listed(id))).not.toContain("tableCount");
    expect((await s.api("GET", `/api/v1/sources/${id}/schema`)).status).toBe(200);
    expect((await listed(id)).tableCount).toBe(2);
    // the database gains a table the role can read; the count lags until the next introspection, then follows
    await admin("CREATE TABLE crm.tc_extra (id integer); GRANT SELECT ON crm.tc_extra TO pa_reader", "pa_src");
    expect((await listed(id)).tableCount).toBe(2);
    expect((await s.api("GET", `/api/v1/sources/${id}/schema`)).status).toBe(200);
    expect((await listed(id)).tableCount).toBe(3);
    await admin("DROP TABLE crm.tc_extra", "pa_src");
    expect((await s.api("GET", `/api/v1/sources/${id}/schema`)).status).toBe(200);
    expect((await listed(id)).tableCount).toBe(2);
  });

  it("the count is of what the role can read: a table it has no SELECT on is not counted", async () => {
    await admin("CREATE TABLE crm.tc_extra (id integer)", "pa_src"); // no grant
    const r = await s.api("POST", "/api/v1/sources", { ...crmBody, key: "crm_nogrant", name: "CRM no grant" });
    expect(r.status).toBe(201);
    expect(r.body.tableCount).toBe(2);
    await admin("DROP TABLE crm.tc_extra", "pa_src");
  });

  it("no body accepts tableCount: 400 on POST /sources, POST /sources/test and PATCH /sources/:id", async () => {
    const id = (await s.api("POST", "/api/v1/sources", { ...crmBody, key: "crm_body", name: "CRM body" })).body.id as string;
    const before = await stored(id);
    for (const [method, path, body] of [
      ["POST", "/api/v1/sources", { ...crmBody, key: "crm_body2", name: "CRM body 2", tableCount: 5 }],
      ["POST", "/api/v1/sources/test", { ...FIELDS, tableCount: 5 }],
      ["PATCH", `/api/v1/sources/${id}`, { currency: "EUR", tableCount: 5 }],
      ["PATCH", `/api/v1/sources/${id}`, { tableCount: 5 }],
    ] as const) {
      const r = await s.api(method, path, body);
      expect(r.status, `${method} ${path} ${JSON.stringify(r.body).slice(0, 200)}`).toBe(400);
    }
    expect(await stored(id)).toBe(before);
    expect((await s.api("GET", "/api/v1/sources")).body.sources.map((x: Any) => x.key)).not.toContain("crm_body2");
  });

  it("no route sets it: a PUT or POST on the source path does not change the stored count", async () => {
    const id = (await s.api("POST", "/api/v1/sources", { ...crmBody, key: "crm_route", name: "CRM route" })).body.id as string;
    for (const method of ["PUT", "POST"] as const) {
      const r = await s.api(method, `/api/v1/sources/${id}`, { tableCount: 9 });
      expect(r.status).toBeGreaterThanOrEqual(400);
    }
    expect(await stored(id)).toBe(2);
  });
});
