import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, D, json, startService, type Service } from "./api-harness.js";

// value-variants: `GET /api/v1/sources/:id/schema?variants=1`, its cache, the roles, and that a prompt does not change.
const CSV = "id,city\n1,Kyiv\n2,kyiv\n3,KYIV\n4,\"Kyiv \"\n5,Kiev\n6,Київ\n7,Kyiv\n";
const H = { "content-type": "text/csv" };
let svc: Service;
let src: string;
let csv: string;
let table: string;
const city = (body: { tables: { name: string; columns: { name: string; variants?: { groups: { name: string; rows: number; values: { value: string; rows: number }[] }[] } }[] }[] }, t: string) => body.tables.find((x) => x.name === t)!.columns.find((c) => c.name === "city")!;
const variants = (id: string) => svc.api("GET", `/api/v1/sources/${id}/schema?variants=1`);
const token = async (role: string) => (await svc.api("POST", "/api/v1/tokens", { name: role, role })).body.token as string;

beforeAll(async () => {
  await createFixtures();
  await admin("CREATE TABLE crm.vv_t (city text, secret_token text); INSERT INTO crm.vv_t VALUES ('Lviv', 'a'), ('lviv', 'A'), ('Odesa', 'b'); GRANT SELECT ON crm.vv_t TO pa_reader", "pa_src");
  svc = await startService();
  src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  const up = await svc.api("POST", "/api/v1/sources/csv?key=vvc&name=Vvc", undefined, { raw: CSV, headers: H });
  expect(up.status).toBe(201);
  csv = up.body.id as string;
  table = up.body.dataset.table as string;
});
afterAll(async () => {
  await svc?.stop();
});

describe("the schema route with variants", () => {
  it("an editor (and an admin) reads the group; no other key is added; hidden columns never", async () => {
    const r = await variants(csv);
    expect(r.status).toBe(200);
    expect(city(r.body, table).variants).toEqual({ rows: 7, groups: [{ name: "Kyiv", rows: 5, values: [{ value: "Kyiv", rows: 2 }, { value: "KYIV", rows: 1 }, { value: "Kyiv ", rows: 1 }, { value: "kyiv", rows: 1 }] }] });
    const plain = (await svc.api("GET", `/api/v1/sources/${csv}/schema`)).body;
    expect(JSON.stringify(plain)).not.toContain("variants");
    const strip = (b: typeof r.body) => JSON.stringify(b, (k, v) => (k === "variants" ? undefined : v));
    expect(strip(r.body)).toBe(JSON.stringify(plain));
    const ed = await svc.api("GET", `/api/v1/sources/${csv}/schema?variants=1`, undefined, { token: await token("editor") });
    expect(ed.status).toBe(200);
    const pg = (await variants(src)).body;
    expect(city(pg, "vv_t").variants?.groups[0]).toMatchObject({ name: "Lviv", rows: 2 });
    const secret = pg.tables.find((t: { name: string }) => t.name === "vv_t").columns.find((c: { name: string }) => c.name === "secret_token");
    expect(secret).toMatchObject({ redacted: true });
    expect(secret).not.toHaveProperty("variants");
  });

  it("a viewer gets 403, and a viewer's plain call is unchanged", async () => {
    const viewer = await token("viewer");
    expect((await svc.api("GET", `/api/v1/sources/${csv}/schema?variants=1`, undefined, { token: viewer })).status).toBe(403);
    expect((await svc.api("GET", `/api/v1/sources/${csv}/schema`, undefined, { token: viewer })).status).toBe(200);
  });

  it("a bad value is 400 at /variants", async () => {
    for (const v of ["0", "true", ""]) {
      const r = await svc.api("GET", `/api/v1/sources/${csv}/schema?variants=${v}`);
      expect(r.status, v).toBe(400);
      expect(JSON.stringify(r.body)).toContain("/variants");
    }
  });

  it("is reused, refreshed by the plain call, and dropped by Replace file", async () => {
    await admin("INSERT INTO crm.vv_t VALUES ('LVIV', 'c')", "pa_src");
    expect(city((await variants(src)).body, "vv_t").variants?.groups[0]).toMatchObject({ rows: 2 }); // cached
    await svc.api("GET", `/api/v1/sources/${src}/schema`);
    expect(city((await variants(src)).body, "vv_t").variants?.groups[0]).toMatchObject({ rows: 3 });
    const put = await svc.api("PUT", `/api/v1/sources/${csv}/csv`, undefined, { raw: "id,city\n1,Kyiv\n2,Kyiv\n3,Lviv\n", headers: H });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    expect(city((await variants(csv)).body, table).variants).toBeUndefined();
  });

  it("a hidden column added: no variants, and samples off does not matter", async () => {
    await variants(src);
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["city"] });
    const r = (await variants(src)).body;
    expect(city(r, "vv_t")).toMatchObject({ redacted: true });
    expect(city(r, "vv_t")).not.toHaveProperty("variants");
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
    const again = (await variants(src)).body;
    expect(city(again, "vv_t").variants).toBeDefined();
    expect(city(again, "vv_t")).not.toHaveProperty("samples");
  });
});

describe("the prompt does not change", () => {
  it("is byte-identical before and after variants were read", async () => {
    const body = async () => {
      svc.fake.requests.length = 0;
      svc.script([json(D)]);
      await svc.api("POST", "/api/v1/generate", { sourceId: src, request: "Show orders per city" });
      return JSON.stringify(svc.fake.requests.map((r) => r.body));
    };
    const before = await body();
    expect((await variants(src)).status).toBe(200);
    const after = await body();
    expect(after).toBe(before);
    expect(after).not.toMatch(/lviv|variants/i);
  });
});
