import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crmBody, createFixtures, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

let svc: Service;
let editor: string;
const NIL = "00000000-0000-4000-8000-000000000000";
const url = (id: string) => `/api/v1/sources/${id}`;
const renames = () =>
  withClient(async (c) => (await c.query("SELECT status, text, source_id, dashboard_id, duration_ms FROM audit WHERE kind = 'settings' AND text LIKE 'Renamed source %' ORDER BY at, id")).rows);
const make = async (key: string): Promise<string> => (await svc.api("POST", "/api/v1/sources", { ...crmBody, key, name: "sales_Q3" })).body.id;

beforeAll(async () => {
  await createFixtures();
  svc = await startService();
  editor = (await svc.api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body.token;
});
afterAll(async () => {
  await svc?.stop();
});

describe("renaming a source", () => {
  it("answers 200 with the same key and one settings entry; older entries keep their text", async () => {
    const id = await make("rn1");
    const before = await renames();
    const r = await svc.api("PATCH", url(id), { name: "Sales Q4" });
    expect([r.status, r.body.name, r.body.key]).toEqual([200, "Sales Q4", "rn1"]);
    expect((await svc.api("GET", url(id))).body.name).toBe("Sales Q4");
    const rows = (await renames()).slice(before.length);
    expect(rows).toEqual([{ status: "ok", text: "Renamed source sales_Q3 to Sales Q4", source_id: id, dashboard_id: null, duration_ms: 0 }]);
    const added = await withClient(async (c) => (await c.query("SELECT text FROM audit WHERE source_id = $1 AND text LIKE 'Added source%'", [id])).rows);
    expect(added).toEqual([{ text: "Added source sales_Q3 (PostgreSQL)" }]);
    await svc.api("DELETE", url(id));
  });

  it("rejects an empty, long, multi-line or non-text name and an empty body at the right path", async () => {
    const id = await make("rn2");
    for (const bad of ["", "x".repeat(81), "a\nb", 3]) {
      const r = await svc.api("PATCH", url(id), { name: bad });
      expect([r.status, r.body.issues[0].path], JSON.stringify(bad)).toEqual([400, "/name"]);
    }
    expect((await svc.api("PATCH", url(id), {})).status).toBe(400);
    expect((await svc.api("PATCH", url(id), { key: "x" })).status).toBe(400);
    expect((await svc.api("GET", url(id))).body.name).toBe("sales_Q3");
    await svc.api("DELETE", url(id));
  });

  it("takes name and currency together; a duplicate name is fine; the same name or currency alone writes no entry", async () => {
    const a = await make("rn3");
    const b = await make("rn4");
    const before = (await renames()).length;
    const both = await svc.api("PATCH", url(a), { name: "Shop", currency: "EUR" });
    expect([both.status, both.body.name, both.body.currency]).toEqual([200, "Shop", "EUR"]);
    expect((await svc.api("PATCH", url(b), { name: "Shop" })).status).toBe(200);
    expect((await renames()).length).toBe(before + 2);
    expect((await svc.api("PATCH", url(b), { name: "Shop" })).status).toBe(200);
    expect((await svc.api("PATCH", url(a), { currency: "USD" })).status).toBe(200);
    expect((await svc.api("PATCH", url(a), { name: "" })).status).toBe(400);
    expect((await renames()).length).toBe(before + 2);
    for (const id of [a, b]) await svc.api("DELETE", url(id));
  });

  it("an editor gets 403, an unknown id 404", async () => {
    const id = await make("rn5");
    expect((await svc.api("PATCH", url(id), { name: "x" }, { token: editor })).status).toBe(403);
    expect((await svc.api("PATCH", url(NIL), { name: "x" })).status).toBe(404);
    expect((await svc.api("GET", url(id))).body.name).toBe("sales_Q3");
    await svc.api("DELETE", url(id));
  });

  it("writes no dashboard version for a used source", async () => {
    const id = await make("rn6");
    const ids: string[] = [];
    for (const title of ["One", "Two", "Three"]) {
      const doc = JSON.parse(JSON.stringify(D).replaceAll('"crm"', '"rn6"'));
      ids.push((await svc.api("POST", "/api/v1/dashboards", { sourceId: id, dashboard: { ...doc, title } })).body.id);
    }
    const versions = () => withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM dashboard_versions WHERE dashboard_id = ANY($1)", [ids])).rows[0].n));
    const n = await versions();
    expect((await svc.api("PATCH", url(id), { name: "Renamed" })).status).toBe(200);
    expect(await versions()).toBe(n);
    await svc.api("DELETE", `${url(id)}?dashboards=3`);
  });
});
