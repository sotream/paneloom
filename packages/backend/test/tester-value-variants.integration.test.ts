import { createRequire } from "node:module";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, D, json, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box tests of "Variants are cached and read through the schema route" and "Variants never reach the model" of
 * openspec/changes/value-variants, and of the two MODIFIED requirements of quality-signals (the cache keeps the two parts apart), from the
 * specs only. The cache is observed through its effect: the source table is changed behind the service and the next answer says whether it was
 * read again. Source tables are named `pt_vv*`; the MySQL leg runs with MYSQL_TEST_URL or MARIADB_TEST_URL (skipped without).
 * Not covered: expiry after 5 minutes unless TESTER_SLOW=1 (a real 6 minute wait); "the schema of a prompt has no variants" and "SchemaInput does
 * not accept variants" are about module internals (the prompt builder) and are not black-box; "no value is logged" is checked on the service log.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let svc: Service;
let editor: string;
let viewer: string;
let sourceId = "";
let dashId = "";
const S = "/api/v1/settings";
const NBSP = " ";
const sql = (q: string) => admin(q, "pa_src");
const put = (body: Record<string, unknown> = {}) => svc.api("PUT", S, { includeSamples: false, redactColumns: [], ...body });
/** A clean cache: any change of the settings drops every entry. */
const clean = async () => {
  expect((await put({ redactColumns: ["pt_clean_marker"] })).status).toBe(200);
  expect((await put({ categoryValues: true, qualitySignals: true })).status).toBe(200);
};
const as = (token?: string) => (token ? { token } : {});
const variantsOf = (r: Any, table = "cities", col = "city") => r.body.tables.find((t: Any) => t.name === table).columns.find((c: Any) => c.name === col).variants;
const get = (q = "", token?: string, id = sourceId) => svc.api("GET", `/api/v1/sources/${id}/schema${q}`, undefined, as(token));
const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

const CITIES = [...Array(5).fill("Kyiv"), ...Array(3).fill("kyiv"), ...Array(2).fill("KYIV"), "Kyiv ", ...Array(4).fill("Kiev"), ...Array(6).fill("Київ"), "Lviv", "Odesa", "Kharkiv", "Dnipro", "Poltava", "Sumy", "Lutsk"];
const GROUP = { name: "Kyiv", rows: 11, values: [{ value: "Kyiv", rows: 5 }, { value: "kyiv", rows: 3 }, { value: "KYIV", rows: 2 }, { value: "Kyiv ", rows: 1 }] };
let nextId = 1000;
let total = CITIES.length;
const addCity = async (city: string) => {
  total++;
  await sql(`INSERT INTO pt_vv.cities (id, city, amount) VALUES (${nextId++}, ${lit(city)}, 1)`);
};

/** The text of the first model request of a generate, a widget edit and a chat turn on the source. */
const prompts = async () => {
  const first = async (call: () => Promise<Any>) => {
    svc.fake.requests.length = 0;
    svc.script([json(D)]);
    const r = await call();
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(500);
    const reqs = svc.fake.requests.filter((q) => q.path === "/api/chat");
    expect(reqs.length).toBeGreaterThanOrEqual(1);
    return JSON.stringify(reqs[0]!.body);
  };
  const gen = await first(() => svc.api("POST", "/api/v1/generate", { sourceId, request: "Cities per amount" }));
  const edit = await first(() => svc.api("POST", `/api/v1/dashboards/${dashId}/widgets/w/edit`, { instruction: "Rename the title" }));
  const v = (await svc.api("GET", `/api/v1/dashboards/${dashId}`)).body.version as number;
  const chat = await first(() => svc.api("POST", `/api/v1/dashboards/${dashId}/chat`, { message: "Add a count of rows", baseVersion: v }));
  return { gen, edit, chat };
};
const rowsIn = (p: string): number | undefined => {
  const m = /\\"rows\\":(\d+)/.exec(p);
  return m ? Number(m[1]) : undefined;
};
/** The rows count in the schema block of a generate prompt (the data checks of the source). */
const genRows = async () => rowsIn((await prompts()).gen);

beforeAll(async () => {
  await createFixtures();
  await sql(`DROP SCHEMA IF EXISTS pt_vv CASCADE; CREATE SCHEMA pt_vv;
    CREATE TABLE pt_vv.cities (id integer PRIMARY KEY, city text, amount integer, stage text, password_hint text);
    INSERT INTO pt_vv.cities VALUES ${CITIES.map((c, i) => `(${i + 1}, ${lit(c)}, ${i}, 'new', ${lit(i % 2 ? "Kyiv" : "kyiv")})`).join(",")};
    GRANT USAGE ON SCHEMA pt_vv TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_vv TO pa_reader;`);
  svc = await startService();
  sourceId = (await svc.api("POST", "/api/v1/sources", { name: "VV", key: "pt_vv", type: "postgres", url: SRC_URL, schema: "pt_vv" })).body.id;
  editor = (await svc.api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body.token;
  viewer = (await svc.api("POST", "/api/v1/tokens", { name: "vi", role: "viewer" })).body.token;
  const w = { id: "w", component: "KpiCard", props: { title: "Cities" }, query: { source: "pt_vv", table: "cities", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9 };
  const d = await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "VV", widgets: [w] } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  dashId = d.body.id;
}, 120_000);
afterAll(async () => {
  await svc?.stop();
  await sql("DROP SCHEMA IF EXISTS pt_vv CASCADE");
});

describe("the schema route with variants=1", () => {
  it("an editor reads the dirty cities, and no other column gains a key", async () => {
    await clean();
    const plain = await get("", editor);
    const r = await get("?variants=1", editor);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(variantsOf(r).groups).toEqual([GROUP]);
    expect("more" in variantsOf(r)).toBe(false);
    expect(JSON.stringify(variantsOf(r))).not.toMatch(/Kiev|Київ/);
    expect(r.body.tables.map((t: Any) => t.name)).toEqual(plain.body.tables.map((t: Any) => t.name));
    for (const t of r.body.tables)
      for (const c of t.columns) {
        const p = plain.body.tables.find((x: Any) => x.name === t.name).columns.find((x: Any) => x.name === c.name);
        const extra = Object.keys(c).filter((k) => !(k in p));
        expect(extra, `${t.name}.${c.name}`).toEqual(c.name === "city" ? ["variants"] : []);
      }
    // keys outside the tables are the same as in the plain answer
    expect(Object.keys(r.body).sort()).toEqual(Object.keys(plain.body).sort());
  });
  it("an admin reads it too, and a hidden column (default pattern) has none", async () => {
    const r = await get("?variants=1");
    expect(r.status).toBe(200);
    expect(variantsOf(r).groups).toEqual([GROUP]);
    const hint = r.body.tables[0].columns.find((c: Any) => c.name === "password_hint");
    expect(hint).toMatchObject({ redacted: true });
    expect("variants" in hint).toBe(false);
  });
  it("a viewer gets 403 forbidden; a viewer's plain call is unchanged and holds no variants", async () => {
    const r = await get("?variants=1", viewer);
    expect(r.status).toBe(403);
    expect(r.body).toMatchObject({ error: "forbidden" });
    expect(JSON.stringify(r.body)).not.toMatch(/Kyiv|kyiv/);
    const plain = await get("", viewer);
    expect(plain.status).toBe(200);
    expect(JSON.stringify(plain.body)).not.toContain("variants");
    for (const t of [undefined, editor]) expect(JSON.stringify((await get("", t)).body), String(t)).not.toContain('"variants"');
  });
  it.each([["0"], ["true"], [""], ["2"], ["yes"], ["01"]])("variants=%j is 400 invalid_request with the issue at /variants", async (val) => {
    for (const token of [editor, undefined]) {
      const r = await get(`?variants=${val}`, token);
      expect(r.status, val).toBe(400);
      expect(r.body).toMatchObject({ error: "invalid_request" });
      const issue = (r.body.issues as Any[]).find((i) => i.path === "/variants");
      expect(issue, JSON.stringify(r.body)).toBeDefined();
      expect(issue.message).toBe("Must be 1.");
    }
  });
  it("without the parameter the answer has no variants, whatever was read before", async () => {
    await get("?variants=1", editor);
    expect(JSON.stringify((await get("", editor)).body)).not.toContain('"variants"');
  });
  it("samples off: variants and no samples", async () => {
    expect((await put({ includeSamples: false })).status).toBe(200);
    const r = await get("?variants=1", editor);
    expect(variantsOf(r).groups).toEqual([GROUP]);
    expect(JSON.stringify(r.body)).not.toContain('"samples"');
    expect(JSON.stringify(r.body)).not.toContain("CANARY");
  });
  it("it does not depend on categoryValues, qualitySignals or includeSamples", async () => {
    for (const body of [{ categoryValues: false }, { qualitySignals: false }, { categoryValues: false, qualitySignals: false }, { includeSamples: true }]) {
      expect((await put(body)).status, JSON.stringify(body)).toBe(200);
      const r = await get("?variants=1", editor);
      expect(r.status, JSON.stringify(body)).toBe(200);
      expect(variantsOf(r).groups, JSON.stringify(body)).toEqual([GROUP]);
    }
    await clean();
  });
  it("the service log carries no raw value of the variants", async () => {
    await clean();
    await get("?variants=1", editor);
    const log = svc.proc.stdout() + svc.proc.stderr();
    expect(log).not.toContain("KYIV");
    expect(log).not.toContain("Kyiv ");
  });
});

describe("the cache of the variants", () => {
  it("a second call reuses them: a row added behind the source is not seen", async () => {
    await clean();
    expect(variantsOf(await get("?variants=1", editor)).groups).toEqual([GROUP]);
    await addCity("kyiv");
    const again = await get("?variants=1", editor);
    expect(variantsOf(again).groups).toEqual([GROUP]);
    // another role, the same entry
    expect(variantsOf(await get("?variants=1")).groups).toEqual([GROUP]);
  });
  it("a plain schema read drops the entry: the next variants=1 reads the new row", async () => {
    expect((await get("", editor)).status).toBe(200);
    const r = variantsOf(await get("?variants=1", editor)).groups[0];
    expect(r.rows).toBe(12);
    expect(r.values.find((x: Any) => x.value === "kyiv").rows).toBe(4);
  });
  it("variants=1 does not drop the entry of the source (a second one after a change is the cached one)", async () => {
    await addCity("KYIV");
    expect(variantsOf(await get("?variants=1", editor)).groups[0].rows).toBe(12);
    expect(variantsOf(await get("?variants=1", editor)).groups[0].rows).toBe(12);
    await get("");
    expect(variantsOf(await get("?variants=1", editor)).groups[0].rows).toBe(13);
  });
  it("a change of the source (PATCH) drops it", async () => {
    await addCity("Kyiv");
    expect(variantsOf(await get("?variants=1", editor)).groups[0].rows).toBe(13);
    expect((await svc.api("PATCH", `/api/v1/sources/${sourceId}`, { currency: "EUR" })).status).toBe(200);
    expect(variantsOf(await get("?variants=1", editor)).groups[0].rows).toBe(14);
  });
  it("a change of redactColumns, categoryValues or qualitySignals drops every entry", async () => {
    for (const body of [{ redactColumns: ["stage"] }, { categoryValues: false }, { qualitySignals: false }]) {
      await clean();
      const before = variantsOf(await get("?variants=1", editor)).groups[0].rows;
      await addCity("kyiv");
      expect(variantsOf(await get("?variants=1", editor)).groups[0].rows, "cached").toBe(before);
      expect((await put(body)).status, JSON.stringify(body)).toBe(200);
      expect(variantsOf(await get("?variants=1", editor)).groups[0].rows, JSON.stringify(body)).toBe(before + 1);
    }
    await clean();
  });
  it("settings: after a change of the hidden columns the next variants=1 is computed again", async () => {
    await clean();
    const before = variantsOf(await get("?variants=1", editor)).groups[0].rows;
    await addCity("kyiv");
    expect(variantsOf(await get("?variants=1", editor)).groups[0].rows).toBe(before);
    expect((await put({ redactColumns: ["stage"] })).status).toBe(200);
    expect(variantsOf(await get("?variants=1", editor)).groups[0].rows).toBe(before + 1);
    await clean();
  });
  it("a hidden column added: cached variants for city, then city hidden: redacted and no variants", async () => {
    await clean();
    expect(variantsOf(await get("?variants=1", editor))).toBeDefined();
    expect((await put({ redactColumns: ["city"] })).status).toBe(200);
    const r = await get("?variants=1", editor);
    const city = r.body.tables[0].columns.find((c: Any) => c.name === "city");
    expect(city).toMatchObject({ redacted: true });
    expect("variants" in city).toBe(false);
    expect(JSON.stringify(r.body)).not.toMatch(/Kyiv|kyiv|KYIV/);
    // the bare name and table.column forms
    expect((await put({ redactColumns: ["cities.city"] })).status).toBe(200);
    expect("variants" in (await get("?variants=1", editor)).body.tables[0].columns.find((c: Any) => c.name === "city")).toBe(false);
    await clean();
  });
  it.skipIf(!process.env["TESTER_SLOW"])("expiry: 6 minutes after the first answer the variants queries are sent again", async () => {
    await clean();
    expect(variantsOf(await get("?variants=1", editor)).groups[0].rows).toBeGreaterThan(0);
    await addCity("KYIV");
    const cached = variantsOf(await get("?variants=1", editor)).groups[0].rows;
    await new Promise((res) => setTimeout(res, 6 * 60_000 + 5_000));
    expect(variantsOf(await get("?variants=1", editor)).groups[0].rows).toBe(cached + 1);
  }, 8 * 60_000);
});

describe("the two parts of an entry stay apart (quality-signals, the data checks cache)", () => {
  it("storing the variants part keeps the data checks of the entry", async () => {
    await clean();
    const n = await genRows(); // data checks stored
    expect(n).toBe(total);
    await get("?variants=1", editor); // would drop the entry if it replaced it (it does not)
    await addCity("x1");
    await get("?variants=1", editor);
    expect(await genRows(), "the data checks are still the cached ones").toBe(n);
  });
  it("storing the data checks keeps the variants part of the entry", async () => {
    await clean();
    const before = variantsOf(await get("?variants=1", editor)).groups[0].rows;
    await addCity("kyiv");
    await genRows(); // computes and stores the data checks beside the variants
    expect(variantsOf(await get("?variants=1", editor)).groups[0].rows, "the variants are still the cached ones").toBe(before);
  });
  it("a plain schema read drops both parts", async () => {
    await clean();
    const n = await genRows();
    await get("?variants=1", editor);
    await addCity("kyiv");
    await get("");
    expect(await genRows()).toBe(n! + 1);
    expect(variantsOf(await get("?variants=1", editor)).groups[0].rows).toBeGreaterThan(0);
  });
  it("with qualitySignals off the variants are still cached and read", async () => {
    expect((await put({ qualitySignals: false })).status).toBe(200);
    const a = variantsOf(await get("?variants=1", editor)).groups[0].rows;
    await addCity("kyiv");
    expect(variantsOf(await get("?variants=1", editor)).groups[0].rows).toBe(a);
    await clean();
  });
});

describe("the prompts never carry variants", () => {
  it("generate, edit and chat prompts are byte-identical before and after variants=1 was read, and carry none of the raw values", async () => {
    await clean();
    const a = await prompts();
    const r = await get("?variants=1", editor);
    expect(variantsOf(r).groups.length).toBeGreaterThan(0);
    const b = await prompts();
    for (const k of ["gen", "edit", "chat"] as const) {
      expect(b[k], k).toBe(a[k]);
      for (const raw of ["kyiv", "KYIV", "Kyiv ", "Київ", "Kiev"]) expect(b[k], `${k} ${raw}`).not.toContain(raw);
      expect(b[k], k).not.toMatch(/\\"variants\\"/);
      expect(b[k], k).not.toMatch(/\\"groups\\":\[/);
    }
    // the data checks still reach the model as before
    expect(rowsIn(b.gen)).toBe(total);
  });
  it("the same holds right after variants=1 on an empty cache of data checks (variants part alone)", async () => {
    await clean();
    const r = await get("?variants=1", editor); // the variants part exists before any prompt
    expect(r.status).toBe(200);
    const withParts = await prompts();
    await clean();
    const without = await prompts();
    for (const k of ["gen", "edit", "chat"] as const) expect(withParts[k], k).toBe(without[k]);
  });
  it("a second source with the same table and clean data: its prompts are the same text once the names are aligned", async () => {
    await sql(`DROP SCHEMA IF EXISTS pt_vv2 CASCADE; CREATE SCHEMA pt_vv2;
      CREATE TABLE pt_vv2.cities (id integer PRIMARY KEY, city text, amount integer, stage text, password_hint text);
      INSERT INTO pt_vv2.cities SELECT id, 'City ' || dense_rank() OVER (ORDER BY city COLLATE "C"), amount, stage, password_hint FROM pt_vv.cities;
      GRANT USAGE ON SCHEMA pt_vv2 TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_vv2 TO pa_reader;`);
    try {
      const other = (await svc.api("POST", "/api/v1/sources", { name: "VV2", key: "pt_vv2", type: "postgres", url: SRC_URL, schema: "pt_vv2" })).body.id as string;
      await clean();
      await get("?variants=1", editor);
      svc.fake.requests.length = 0;
      svc.script([json(D)]);
      await svc.api("POST", "/api/v1/generate", { sourceId, request: "Cities per amount" });
      const mine = JSON.stringify(svc.fake.requests.filter((q) => q.path === "/api/chat")[0]!.body);
      svc.fake.requests.length = 0;
      svc.script([json(D)]);
      await svc.api("POST", "/api/v1/generate", { sourceId: other, request: "Cities per amount" });
      const twin = JSON.stringify(svc.fake.requests.filter((q) => q.path === "/api/chat")[0]!.body);
      expect(twin.replaceAll("pt_vv2", "pt_vv")).toBe(mine);
      expect(mine).not.toMatch(/kyiv|KYIV/);
    } finally {
      await sql("DROP SCHEMA IF EXISTS pt_vv2 CASCADE");
    }
  });
  it("the egress description is unchanged: no variants key in the settings, for every role", async () => {
    for (const t of [undefined, editor, viewer]) {
      const r = await svc.api("GET", S, undefined, as(t));
      expect(r.status).toBe(200);
      expect(JSON.stringify(r.body), String(t)).not.toMatch(/variant/i);
      expect(Object.keys(r.body.model.categories).sort(), String(t)).toEqual(Object.keys((await svc.api("GET", S)).body.model.categories).sort());
    }
    expect(Object.keys((await svc.api("GET", S)).body.model.categories).sort()).toEqual(expect.arrayContaining(["qualitySignals"]));
    expect(Object.keys((await svc.api("GET", S)).body.model.categories).join(",")).not.toMatch(/variant/i);
  });
});

describe("a CSV source", () => {
  const CSV = "text/csv";
  const body = (cities: string[]) => `id,city,amount\n${cities.map((c, i) => `${i + 1},${c.includes(" ") || /[^\x20-\x7e]/.test(c) ? `"${c}"` : c},${i}`).join("\n")}\n`;
  const upload = (name: string, b: string) => svc.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: b, headers: { "content-type": CSV } });
  const replace = (id: string, b: string) => svc.api("PUT", `/api/v1/sources/${id}/csv`, undefined, { raw: b, headers: { "content-type": CSV } });
  const colOf = (r: Any, c: string) => r.body.tables[0].columns.find((x: Any) => x.name === c);
  let id = "";
  it("the dirty cities: the same group as a database table, the trailing space kept", async () => {
    const up = await upload("orders_dirty_cities", body(CITIES));
    expect(up.status, JSON.stringify(up.body).slice(0, 300)).toBe(201);
    id = up.body.id;
    const r = await get("?variants=1", editor, id);
    expect(r.status).toBe(200);
    expect(colOf(r, "city").variants.groups).toEqual([GROUP]);
    for (const c of ["id", "amount"]) expect("variants" in colOf(r, c), c).toBe(false);
  });
  it("Replace file: new variants hold only the values of the new file", async () => {
    const before = await get("?variants=1", editor, id); // cached
    expect(colOf(before, "city").variants.groups[0].rows).toBe(11);
    const rep = await replace(id, body(["Kyiv", "Kyiv", "Kyiv", "Kyiv", "Kyiv ", "Kiev", "Lviv", "Odesa"]));
    expect(rep.status, JSON.stringify(rep.body).slice(0, 300)).toBeLessThan(300);
    const r = await get("?variants=1", editor, id);
    expect(colOf(r, "city").variants.groups).toEqual([{ name: "Kyiv", rows: 5, values: [{ value: "Kyiv", rows: 4 }, { value: "Kyiv ", rows: 1 }] }]);
    expect(JSON.stringify(r.body)).not.toMatch(/KYIV|"kyiv"/);
  });
  it("a viewer is refused on a CSV source too", async () => {
    expect((await get("?variants=1", viewer, id)).status).toBe(403);
  });
  it("non-breaking and double spaces in a CSV", async () => {
    const up = await upload("spaces csv", `id,c\n1,New York\n2,"New  York"\n3,"New${NBSP}York"\n4,Paris\n`);
    expect(up.status).toBe(201);
    const r = await get("?variants=1", editor, up.body.id);
    const g = r.body.tables[0].columns.find((c: Any) => c.name === "c").variants.groups;
    expect(g).toHaveLength(1);
    expect(g[0].values.map((x: Any) => x.value).sort()).toEqual(["New York", "New  York", `New${NBSP}York`].sort());
  });
});

describe.skipIf(!(process.env["MYSQL_TEST_URL"] ?? process.env["MARIADB_TEST_URL"]))("a MySQL or MariaDB source", () => {
  const ADMIN = process.env["MYSQL_TEST_URL"] ?? process.env["MARIADB_TEST_URL"] ?? "mysql://u:p@127.0.0.1:1/x";
  const A = new URL(ADMIN);
  const mysql = createRequire(resolve(import.meta.dirname, "../../data/package.json"))("mysql2/promise");
  let root: Any;
  let id = "";
  beforeAll(async () => {
    root = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password), multipleStatements: true, charset: "utf8mb4" });
    await root.query(`DROP DATABASE IF EXISTS pt_vvm; CREATE DATABASE pt_vvm CHARACTER SET utf8mb4;
      CREATE TABLE pt_vvm.cities (id int PRIMARY KEY, city varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci, amount int) DEFAULT CHARSET utf8mb4;
      INSERT INTO pt_vvm.cities VALUES ${CITIES.map((c, i) => `(${i + 1}, ${lit(c)}, ${i})`).join(",")};
      DROP USER IF EXISTS 'pt_vvmr'@'%'; CREATE USER 'pt_vvmr'@'%' IDENTIFIED BY 'pt-test-only-pw'; GRANT SELECT ON pt_vvm.* TO 'pt_vvmr'@'%';`);
    const r = await svc.api("POST", "/api/v1/sources", { name: "VVM", type: "mysql", host: A.hostname, port: Number(A.port), database: "pt_vvm", user: "pt_vvmr", password: "pt-test-only-pw", sslmode: "disable" });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
    id = r.body.id;
  }, 120_000);
  afterAll(async () => {
    if (!root) return;
    await root.query("DROP DATABASE IF EXISTS pt_vvm; DROP USER IF EXISTS 'pt_vvmr'@'%'");
    await root.end();
  });
  it("an editor reads the dirty cities in a case-insensitive, pad-space column: the binary values are the values", async () => {
    const r = await get("?variants=1", editor, id);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.tables[0].columns.find((c: Any) => c.name === "city").variants.groups).toEqual([GROUP]);
  });
  it("a viewer gets 403, a bad value 400", async () => {
    expect((await get("?variants=1", viewer, id)).status).toBe(403);
    expect((await get("?variants=true", editor, id)).status).toBe(400);
  });
});
