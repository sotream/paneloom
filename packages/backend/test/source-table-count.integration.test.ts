import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crmBody, createFixtures, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

let svc: Service;
beforeAll(async () => {
  await createFixtures();
  svc = await startService();
});
afterAll(async () => {
  await svc?.stop();
});

const stored = (id: string) => withClient(async (c) => (await c.query("SELECT table_count FROM sources WHERE id = $1", [id])).rows[0]?.table_count as number | null);

describe("tableCount of a database source", () => {
  it("a new source has the count of the connect check, and a later introspection updates it", async () => {
    const created = await svc.api("POST", "/api/v1/sources", crmBody);
    const id = created.body.id as string;
    // the connect check counted the tables of the schema as the schema route lists them
    const tables = ((await svc.api("GET", `/api/v1/sources/${id}/schema`)).body.tables as unknown[]).length;
    expect(tables).toBeGreaterThan(0);
    expect(created.body.tableCount).toBe(tables);
    expect((await svc.api("GET", `/api/v1/sources/${id}`)).body.tableCount).toBe(tables);
    expect((await svc.api("GET", "/api/v1/sources")).body.sources[0].tableCount).toBe(tables);
    await withClient((c) => c.query("UPDATE sources SET table_count = 99 WHERE id = $1", [id]));
    expect((await svc.api("GET", `/api/v1/sources/${id}/schema`)).status).toBe(200); // a later introspection writes it again
    expect(await stored(id)).toBe(tables);
    await withClient((c) => c.query("UPDATE sources SET table_count = NULL WHERE id = $1", [id]));
    expect("tableCount" in (await svc.api("GET", `/api/v1/sources/${id}`)).body).toBe(false);
    await svc.api("DELETE", `/api/v1/sources/${id}`);
  });

  it("a CSV view has no tableCount, and no body accepts it", async () => {
    const up = await svc.api("POST", "/api/v1/sources/csv?key=t1&name=T1", undefined, { raw: "id,a\n1,2\n", headers: { "content-type": "text/csv" } });
    expect([up.status, "tableCount" in up.body]).toEqual([201, false]);
    const bad = await svc.api("POST", "/api/v1/sources", { ...crmBody, tableCount: 5 });
    expect([bad.status, bad.body.error]).toEqual([400, "invalid_request"]);
    const id = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
    const patch = await svc.api("PATCH", `/api/v1/sources/${id}`, { tableCount: 5 });
    expect([patch.status, patch.body.error]).toEqual([400, "invalid_request"]);
    await svc.api("DELETE", `/api/v1/sources/${id}`);
    await svc.api("DELETE", `/api/v1/sources/${up.body.id}`);
  });
});
