import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, startService, TOKEN, type Service } from "./api-harness.js";
import { DATABASE_URL, withClient } from "./helpers.js";
import { addRecords } from "../src/api/value-rules.js";

/* eslint-disable @typescript-eslint/no-explicit-any -- parsed response bodies of the API */
// value-rules: the rules of a source, their routes, and the CASE that every run applies. A rule is made only through a finding, so these tests store one directly.
let svc: Service;
let editor: string;
let viewer: string;
let srcId: string;
let dashId: string;
const SPELLINGS = ["Kyiv", "kyiv", "KYIV", "Kyiv "];
const L = (row: number) => ({ col: 0, row, w: 6, h: 3 });
const q = (over: Record<string, unknown> = {}) => ({ source: "crm", table: "dirty", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "city", alias: "city" }], filters: [], orderBy: [{ by: "city", dir: "asc" }], limit: 20, ...over });
const run = (id: string, filters?: unknown[]) => svc.api("POST", `/api/v1/dashboards/${dashId}/widgets/${id}/run`, filters ? { filters } : undefined);
const byCity = (r: any) => Object.fromEntries(r.body.rows.map((x: any) => [x.city, x.n]));
const rule = async (values = SPELLINGS, name = "Kyiv", column = "city"): Promise<string> =>
  withClient(async (c) => (await c.query("INSERT INTO value_rules (source_id, kind, table_name, column_name, name, \"values\", actor_id, actor_kind, actor_label) VALUES ($1, 'merge', 'dirty', $2, $3, $4, 'static', 'static', 'static token') RETURNING id", [srcId, column, name, JSON.stringify(values)])).rows[0].id);
const clear = () => withClient((c) => c.query("DELETE FROM value_rules"));
const texts = async (): Promise<string[]> => ((await svc.api("GET", "/api/v1/runs?kind=settings&limit=200")).body.runs as any[]).map((r) => r.text);

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE TABLE crm.dirty (id serial PRIMARY KEY, city text, ship_city text);
     INSERT INTO crm.dirty (city) SELECT 'Kyiv' FROM generate_series(1, 5);
     INSERT INTO crm.dirty (city) SELECT 'kyiv' FROM generate_series(1, 3);
     INSERT INTO crm.dirty (city) SELECT 'KYIV' FROM generate_series(1, 2);
     INSERT INTO crm.dirty (city) VALUES ('Kyiv '), ('Kiev'), ('Kiev'), (NULL), (NULL);
     GRANT SELECT ON crm.dirty TO pa_reader`,
    "pa_src",
  );
  svc = await startService();
  editor = (await svc.api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body.token;
  viewer = (await svc.api("POST", "/api/v1/tokens", { name: "vw", role: "viewer" })).body.token;
  srcId = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id;
  const widgets = [
    { id: "by-city", component: "BarChart", props: { title: "By city" }, query: q(), layout: L(1), confidence: 0.9 },
    { id: "kyiv-count", component: "KpiCard", props: { title: "Kyiv" }, query: q({ dimensions: [], filters: [{ field: "city", op: "eq", value: "Kyiv" }], orderBy: [] }), layout: { col: 0, row: 5, w: 3, h: 2 }, confidence: 0.9 },
    { id: "city-f", component: "Filter", props: { label: "City", control: "select" }, query: q({ measures: [], limit: 50 }), layout: { col: 0, row: 0, w: 2, h: 1 }, confidence: 0.9 },
    { id: "all-count", component: "KpiCard", props: { title: "All" }, query: q({ dimensions: [], orderBy: [] }), layout: { col: 3, row: 5, w: 3, h: 2 }, confidence: 0.9 },
  ];
  const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: { version: 2, title: "Cities", widgets } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  dashId = d.body.id;
});
afterAll(async () => {
  await svc?.stop();
});

describe("every run applies the rules of the source", () => {
  it("without a rule the four spellings are four categories", async () => {
    expect(byCity(await run("by-city"))).toEqual({ Kyiv: 5, kyiv: 3, KYIV: 2, "Kyiv ": 1, Kiev: 2, null: 2 });
  });

  it("with a rule: one Kyiv with the rows of the four, a CASE in Show query, a null stays null", async () => {
    await rule();
    const r = await run("by-city");
    expect(byCity(r)).toEqual({ Kyiv: 11, Kiev: 2, null: 2 });
    expect(r.body.sql).toContain('CASE WHEN "city"::text = ANY($1) THEN $2 ELSE "city"::text END');
    expect(r.body.sql).not.toContain("kyiv");
    expect(r.body.params[0]).toEqual(SPELLINGS);
    const copy = await svc.api("POST", `/api/v1/dashboards/${dashId}/widgets/by-city/copy`, undefined, { token: viewer });
    expect(copy.body.sql).toContain("CASE WHEN");
  });

  it("a filter on Kyiv matches the rows of all four spellings; a filter widget's options hold Kyiv once", async () => {
    expect((await run("kyiv-count")).body.rows[0].n).toBe(11);
    const opts = (await run("city-f")).body.rows.map((x: any) => x.city);
    expect(opts.filter((c: string) => c === "Kyiv")).toHaveLength(1);
    expect(opts).not.toContain("kyiv");
    expect((await run("all-count", [{ filterId: "city-f", value: "Kyiv" }])).body.rows[0].n).toBe(11);
  });

  it("an inactive rule (the column is gone) is ignored and listed inactive; it is active again when the column returns", async () => {
    await admin("ALTER TABLE crm.dirty RENAME COLUMN city TO town", "pa_src");
    try {
      expect(((await svc.api("GET", `/api/v1/sources/${srcId}/value-rules`)).body.rules as any[])[0].active).toBe(false);
      const r = await run("by-city");
      expect(r.body.sql ?? "").not.toContain("CASE");
    } finally {
      await admin("ALTER TABLE crm.dirty RENAME COLUMN town TO city", "pa_src");
    }
    expect(((await svc.api("GET", `/api/v1/sources/${srcId}/value-rules`)).body.rules as any[])[0].active).toBe(true);
    expect(byCity(await run("by-city"))).toEqual({ Kyiv: 11, Kiev: 2, null: 2 });
  });

  it("Remove: the next run has four spellings again and the versions are unchanged", async () => {
    const before = (await svc.api("GET", `/api/v1/dashboards/${dashId}/versions`)).body.versions.length;
    const id = ((await svc.api("GET", `/api/v1/sources/${srcId}/value-rules`)).body.rules as any[])[0].id;
    expect((await svc.api("DELETE", `/api/v1/sources/${srcId}/value-rules/${id}`, undefined, { token: editor })).status).toBe(204);
    expect(byCity(await run("by-city"))).toMatchObject({ Kyiv: 5, kyiv: 3 });
    expect((await svc.api("GET", `/api/v1/dashboards/${dashId}/versions`)).body.versions.length).toBe(before);
  });
});

describe("the routes", () => {
  it("a viewer reads the rule with its spellings and their row counts; the source's other callers see the same", async () => {
    await clear();
    await rule();
    const r = await svc.api("GET", `/api/v1/sources/${srcId}/value-rules`, undefined, { token: viewer });
    expect(r.status).toBe(200);
    expect(r.body.rules).toHaveLength(1);
    expect(r.body.rules[0]).toMatchObject({ table: "dirty", column: "city", name: "Kyiv", active: true, actor: { id: "static" } });
    expect(r.body.rules[0].values).toEqual([{ value: "Kyiv", rows: 5 }, { value: "kyiv", rows: 3 }, { value: "KYIV", rows: 2 }, { value: "Kyiv ", rows: 1 }]);
    expect((await svc.api("GET", `/api/v1/sources/00000000-0000-4000-8000-000000000000/value-rules`)).body.error).toBe("source_not_found");
  });

  it("a viewer cannot change; an editor renames, and the audit row holds no spelling", async () => {
    const id = ((await svc.api("GET", `/api/v1/sources/${srcId}/value-rules`)).body.rules as any[])[0].id;
    expect((await svc.api("PATCH", `/api/v1/sources/${srcId}/value-rules/${id}`, { name: "x" }, { token: viewer })).status).toBe(403);
    expect((await svc.api("DELETE", `/api/v1/sources/${srcId}/value-rules/${id}`, undefined, { token: viewer })).status).toBe(403);
    for (const bad of ["", "k".repeat(101), "a\u0007b", 5, undefined]) {
      const r = await svc.api("PATCH", `/api/v1/sources/${srcId}/value-rules/${id}`, bad === undefined ? {} : { name: bad }, { token: editor });
      expect(r.status).toBe(400);
      expect(r.body.issues[0].path).toBe("/name");
    }
    expect((await svc.api("PATCH", `/api/v1/sources/${srcId}/value-rules/${id}`, { name: "Kyiv", extra: 1 }, { token: editor })).status).toBe(400);
    const ok = await svc.api("PATCH", `/api/v1/sources/${srcId}/value-rules/${id}`, { name: "  Київ  " }, { token: editor });
    expect(ok.status).toBe(200);
    expect(ok.body.name).toBe("Київ");
    expect(byCity(await run("by-city")).Київ).toBe(11);
    expect(await texts()).toContain("Value rule renamed in “city” (CRM)");
    const rows = (await svc.api("GET", "/api/v1/runs?kind=settings&limit=200")).body.runs as any[];
    const row = rows.find((r) => r.text.startsWith("Value rule renamed"));
    expect(row.dashboardId).toBeNull();
    expect(JSON.stringify(rows)).not.toMatch(/Київ|Kyiv |kyiv|KYIV/);
    expect((await svc.api("DELETE", `/api/v1/sources/${srcId}/value-rules/${id}`, undefined, { token: editor })).status).toBe(204);
    expect(await texts()).toContain("Value rule removed (4 spellings) in “city” (CRM)");
    expect((await svc.api("DELETE", `/api/v1/sources/${srcId}/value-rules/${id}`, undefined, { token: editor })).body.error).toBe("rule_not_found");
    expect((await svc.api("GET", `/api/v1/sources/${srcId}/value-rules`)).body.rules).toEqual([]);
  });

  it("a rename cannot take another rule's name or a raw value; own spellings are allowed", async () => {
    await clear();
    const id = await rule(SPELLINGS, "Kyiv");
    await rule(["x"], "email");
    const patch = (name: string) => svc.api("PATCH", `/api/v1/sources/${srcId}/value-rules/${id}`, { name }, { token: editor });
    for (const name of [" Email ", "kiev", "X"]) {
      const r = await patch(name);
      expect([r.status, r.body.error, r.body.issues[0].path], name).toEqual([409, "name_taken", "/name"]);
    }
    expect(((await svc.api("GET", `/api/v1/sources/${srcId}/value-rules`)).body.rules as any[]).map((r) => r.name).sort()).toEqual(["Kyiv", "email"]);
    expect((await patch("Capital")).status).toBe(200);
    expect((await patch("kyiv")).status).toBe(200);
  });

  it("the name check never guesses: hidden column, column over the caps, source down; an inactive rule meets rules only", async () => {
    await clear();
    const id = await rule();
    const patch = (ruleId: string, name: string, src = srcId) => svc.api("PATCH", `/api/v1/sources/${src}/value-rules/${ruleId}`, { name }, { token: editor });
    const code = async (r: ReturnType<typeof patch>) => { const x = await r; return [x.status, x.body.error]; };
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["dirty.city"] });
    try {
      expect(await code(patch(id, "new"))).toEqual([422, "column_hidden"]);
    } finally {
      await svc.api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: [] });
    }
    await admin("ALTER TABLE crm.dirty ADD COLUMN big text; UPDATE crm.dirty SET big = repeat('a', 101) WHERE id = 1", "pa_src");
    try {
      expect(await code(patch(await rule(["b"], "B", "big"), "new"))).toEqual([422, "column_too_large"]);
    } finally {
      await admin("ALTER TABLE crm.dirty DROP COLUMN big", "pa_src");
    }
    const gone = await rule(["c"], "C", "gone");
    await rule(["d"], "D", "gone");
    expect(await code(patch(gone, "d"))).toEqual([409, "name_taken"]);
    expect((await patch(gone, "Kiev")).status).toBe(200);
    await admin("ALTER ROLE pa_reader NOLOGIN; SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = 'pa_reader'", "pa_src");
    try {
      expect(await code(patch(id, "new"))).toEqual([422, "source_unreachable"]);
    } finally {
      await admin("ALTER ROLE pa_reader LOGIN", "pa_src");
    }
    expect((await withClient((c) => c.query("SELECT name FROM value_rules WHERE id = $1", [id]))).rows[0].name).toBe("Kyiv");
    await clear();
  });

  it("a rule goes with its source", async () => {
    const other = (await svc.api("POST", "/api/v1/sources", { ...crmBody, key: "crm2", name: "CRM two" })).body.id;
    await withClient((c) => c.query("INSERT INTO value_rules (source_id, kind, table_name, column_name, name, \"values\") VALUES ($1, 'merge', 'dirty', 'city', 'K', '[\"a\"]')", [other]));
    expect((await svc.api("DELETE", `/api/v1/sources/${other}`)).status).toBe(204);
    expect((await withClient((c) => c.query("SELECT count(*)::int AS n FROM value_rules WHERE source_id = $1", [other]))).rows[0].n).toBe(0);
  });
});

describe("the store", () => {
  const inTx = async <T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> => {
    const pool = new pg.Pool({ connectionString: DATABASE_URL });
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const out = await fn(c);
      await c.query("COMMIT");
      return out;
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
      await pool.end();
    }
  };
  const by = { actor: null, dashboardId: null, version: null };
  const add = (name: string, values: string[]) => inTx((c) => addRecords(c, srcId, [{ kind: "merge", table: "dirty", column: "city", name, values }], by));
  const valuesOf = async () => (await withClient((c) => c.query("SELECT name, \"values\" FROM value_rules WHERE source_id = $1 ORDER BY name", [srcId]))).rows;

  it("a string moves to the new rule and a rule left with no value is deleted", async () => {
    await clear();
    await add("A", ["kyiv", "Kyiv"]);
    await add("B", ["kyiv", "Kiev"]);
    expect(await valuesOf()).toEqual([{ name: "A", values: ["Kyiv"] }, { name: "B", values: ["kyiv", "Kiev"] }]);
    await add("C", ["Kyiv", "x"]);
    expect((await valuesOf()).map((r) => r.name)).toEqual(["B", "C"]);
  });

  it("the 51st rule of a column is limit_reached and nothing is stored", async () => {
    await clear();
    for (let i = 0; i < 50; i++) await add(`n${i}`, [`v${i}`]);
    await expect(add("over", ["zz"])).rejects.toMatchObject({ status: 422, code: "limit_reached" });
    expect((await valuesOf()).length).toBe(50);
    await clear();
  });
});

describe("Replace file", () => {
  const put = (id: string, body: string, q = "") =>
    fetch(`http://127.0.0.1:${svc.port}/api/v1/sources/${id}/csv${q}`, { method: "PUT", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "text/csv" }, body });
  it("keeps the rule while the column is in the file, marks it inactive without it, active again when it returns; the variants are read again", async () => {
    const up = await fetch(`http://127.0.0.1:${svc.port}/api/v1/sources/csv?key=cities&name=Cities`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "text/csv" }, body: "id,city\n1,Kyiv\n2,kyiv\n3,Lviv\n" });
    const src = (await up.json()) as any;
    expect(up.status).toBe(201);
    const table = src.dataset.table as string;
    const id = (await withClient((c) => c.query("INSERT INTO value_rules (source_id, kind, table_name, column_name, name, \"values\") VALUES ($1, 'merge', $2, 'city', 'Kyiv', '[\"Kyiv\", \"kyiv\"]') RETURNING id", [src.id, table]))).rows[0].id as string;
    const active = async () => ((await svc.api("GET", `/api/v1/sources/${src.id}/value-rules`)).body.rules as any[])[0].active;
    const groups = async () => ((await svc.api("GET", `/api/v1/sources/${src.id}/schema?variants=1`)).body.tables[0].columns.find((c: any) => c.name === "city").variants?.groups.length ?? 0);
    expect(await groups()).toBe(1);
    const r1 = await put(src.id, "id,city\n1,Kyiv\n2,kyiv\n3,KYIV \n", "?confirm=true");
    expect(r1.status, await r1.clone().text()).toBe(200);
    expect(await active()).toBe(true);
    expect((await withClient((c) => c.query("SELECT \"values\" FROM value_rules WHERE id = $1", [id]))).rows[0].values).toEqual(["Kyiv", "kyiv"]);
    const g = ((await svc.api("GET", `/api/v1/sources/${src.id}/schema?variants=1`)).body.tables[0].columns.find((c: any) => c.name === "city").variants.groups[0].values as any[]).map((v) => v.value);
    expect(g).toContain("KYIV ");
    const r2 = await put(src.id, "id,town\n1,Kyiv\n", "?confirm=true");
    expect(r2.status, await r2.clone().text()).toBe(200);
    expect(await active()).toBe(false);
    const r3 = await put(src.id, "id,city\n1,Kyiv\n2,kyiv\n", "?confirm=true");
    expect(r3.status, await r3.clone().text()).toBe(200);
    expect(await active()).toBe(true);
  });
});

describe("who renamed a rule, and what a removal changes (merged-spelling-fixes)", () => {
  const list = async (token = editor) => (await svc.api("GET", `/api/v1/sources/${srcId}/value-rules`, undefined, { token })).body.rules as any[];
  const rename = (id: string, name: string, token = editor) => svc.api("PATCH", `/api/v1/sources/${srcId}/value-rules/${id}`, { name }, { token });

  it("renamed and renamedBy follow the last rename; renaming back to a spelling clears both", async () => {
    await clear();
    const id = await rule(["Kyiv", "kyiv"]);
    expect(await list()).toMatchObject([{ renamed: false, renamedBy: null }]);
    const done = await rename(id, "Kyiv city");
    expect(done.body).toMatchObject({ renamed: true, renamedBy: { kind: "token", label: "ed" }, actor: { label: "static token" }, dashboards: 1 });
    expect(await list()).toMatchObject([{ renamed: true, renamedBy: { label: "ed" } }]);
    expect((await rename(id, "kyiv")).body).toMatchObject({ renamed: false, renamedBy: null });
    expect((await rename(id, "Kyiv city", viewer)).status).toBe(403);
  });

  it("dashboards counts every dashboard that reads the column", async () => {
    await clear();
    await rule(["Kyiv", "kyiv"]);
    await rule(["a", "A"], "a", "ship_city");
    const by = Object.fromEntries((await list(viewer)).map((r) => [r.column, r.dashboards]));
    expect(by).toEqual({ city: 1, ship_city: 0 });
  });

  it("a rule made under another name keeps its maker as the renamer", async () => {
    await clear();
    await withClient(async (c) => {
      await c.query("BEGIN");
      await addRecords(c as never, srcId, [{ kind: "merge", table: "dirty", column: "city", name: "Kyiv city", values: ["Kyiv", "kyiv"] }], { actor: { id: "u1", kind: "user", label: "ana", role: "editor" }, dashboardId: null, version: null });
      await c.query("COMMIT");
    });
    expect(await list()).toMatchObject([{ renamed: true, renamedBy: { id: "u1", label: "ana" } }]);
  });

  it("a dashboard document that cannot be read does not fail the list", async () => {
    await clear();
    await rule(["Kyiv", "kyiv"]);
    const made = await svc.api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: { version: 2, title: "Broken", widgets: [] } });
    expect(made.status, JSON.stringify(made.body).slice(0, 300)).toBe(201);
    await withClient((c) => c.query("UPDATE dashboard_versions SET document = '{}' WHERE dashboard_id = $1", [made.body.id]));
    expect(await list()).toMatchObject([{ dashboards: 1 }]);
  });
});

describe("merge from the rules page (merge-values-on-rules-page)", () => {
  const base = () => `/api/v1/sources/${srcId}/value-rules`;
  const list = async () => (await svc.api("GET", base())).body.rules as any[];
  const merge = (id: string, body: unknown, token = editor) => svc.api("POST", `${base()}/${id}/merge`, body, { token });
  const unmerge = (id: string) => svc.api("POST", `${base()}/${id}/unmerge`, undefined, { token: editor });
  const seed = async () => {
    await clear();
    return [await rule(["Kyiv", "kyiv"], "Kyiv"), await rule(["KYIV"], "KYIV")] as const;
  };

  it("options: every other rule and every free raw value, not itself, with the dashboards; a viewer is refused", async () => {
    const [a, b] = await seed();
    const r = await svc.api("GET", `${base()}/${b}/merge-options`, undefined, { token: editor });
    expect(r.status).toBe(200);
    expect(r.body.dashboards).toBe(1);
    expect(r.body.options).toEqual([
      { ruleId: a, name: "Kyiv", values: [{ value: "Kyiv", rows: 5 }, { value: "kyiv", rows: 3 }] },
      { value: "Kiev", name: "Kiev", values: [{ value: "Kiev", rows: 2 }] },
      { value: "Kyiv ", name: "Kyiv ", values: [{ value: "Kyiv ", rows: 1 }] },
    ]);
    expect((await svc.api("GET", `${base()}/${b}/merge-options`, undefined, { token: viewer })).status).toBe(403);
    expect((await merge(b, { with: [{ ruleId: a }], name: "Kyiv" }, viewer)).status).toBe(403);
  });

  it("refuses a bad body, a taken name and an option that is gone, and changes nothing", async () => {
    const [a, b] = await seed();
    for (const body of [{ with: [], name: "x" }, { with: [{ ruleId: a, value: "Kiev" }], name: "x" }, { with: [{ value: "Kiev" }], name: "" }]) expect((await merge(b, body)).status).toBe(400);
    expect((await merge(b, { with: [{ ruleId: a }], name: "Kiev" })).body.error).toBe("name_taken");
    for (const gone of [{ value: "Nowhere" }, { value: "kyiv" }, { ruleId: b }, { ruleId: "00000000-0000-4000-8000-000000000000" }]) expect((await merge(b, { with: [gone], name: "KYIV" })).body.error).toBe("finding_decided");
    expect(await list()).toHaveLength(2);
    expect((await unmerge(b)).body.error).toBe("nothing_to_undo");
  });

  it("one rule with all spellings, and Undo merge in turn; a rename keeps the Undo", async () => {
    const [a, b] = await seed();
    const versions = async () => (await svc.api("GET", `/api/v1/dashboards/${dashId}/versions`)).body.versions.length;
    const before = await versions();
    const one = await merge(b, { with: [{ ruleId: a }], name: "Kyiv" });
    expect(one.body).toMatchObject({ id: b, name: "Kyiv", canUndo: true });
    expect(one.body.merged.map((m: any) => m.values.map((v: any) => v.value))).toEqual([["Kyiv", "kyiv"], ["KYIV"]]);
    expect((await merge(b, { with: [{ value: "Kiev" }, { value: "Kyiv " }], name: "Kyiv" })).status).toBe(200);
    expect(await list()).toHaveLength(1);
    expect(byCity(await run("by-city"))).toEqual({ Kyiv: 13, null: 2 });
    expect(await versions()).toBe(before);
    expect(await texts()).toContain("Value rule added: 5 spellings merged in “city” (CRM)");
    expect((await svc.api("PATCH", `${base()}/${b}`, { name: "Київ" }, { token: editor })).body.canUndo).toBe(true);

    expect((await unmerge(b)).body).toMatchObject({ name: "Kyiv", canUndo: true });
    expect(byCity(await run("by-city"))).toEqual({ Kyiv: 10, "Kyiv ": 1, Kiev: 2, null: 2 });
    expect((await unmerge(b)).body).toMatchObject({ name: "KYIV", canUndo: false });
    expect((await list()).map((r) => [r.id, r.name]).sort()).toEqual([[a, "Kyiv"], [b, "KYIV"]].sort());
    expect(await texts()).toContain("Value rule undone in “city” (CRM)");
  });

  it("a spelling added by another path ends the Undo", async () => {
    const [a, b] = await seed();
    await merge(b, { with: [{ ruleId: a }], name: "Kyiv" });
    await withClient(async (c) => {
      await c.query("BEGIN");
      await addRecords(c as never, srcId, [{ kind: "merge", table: "dirty", column: "city", name: "other", values: ["KYIV"] }], { actor: null, dashboardId: null, version: null });
      await c.query("COMMIT");
    });
    const now = (await list()).find((r) => r.id === b);
    expect(now.canUndo).toBe(false);
    expect(now.merged).toBeUndefined();
  });
});
