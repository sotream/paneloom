import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { DATABASE_URL, withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of openspec/changes/add-leave-out-rows (leave-out-chat, row-rules, query-compiler through the API, chat-panel,
 * source-screens, data-notes), written by the tester from the delta specs only. The model is the harness's scripted fake.
 * Browser tests are skipped without a build or a browser.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let browser: Any;
let s: Service;
let editor = "";
let viewer = "";
let viewerId = "";
let editorId = "";

const Y = new Date().getUTCFullYear() + 1;
const FUTURE = [`${Y}-03-05`, `${Y}-03-06`, `${Y}-03-07`];
const RANGE = `5–7 Mar ${Y}`;
const MONTH = `${Y}-03`;

beforeAll(async () => {
  await createFixtures();
  const built = existsSync(resolve(dist, "index.html"));
  s = await startService(built ? { STATIC_DIR: dist } : {});
  const token = async (role: string) => (await s.api("POST", "/api/v1/tokens", { name: `pt-lor-${role}`, role, expiresInDays: 1 })).body;
  const e = await token("editor");
  const v = await token("viewer");
  [editor, editorId, viewer, viewerId] = [e.token, e.id, v.token, v.id];
  try {
    const pw = await import(pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs")).href);
    if (built) browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (err) {
    console.warn(`tester-leave-out-rows: browser tests skipped (${String(err).split("\n")[0]})`);
  }
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  await admin("DO $$ DECLARE s text; BEGIN FOR s IN SELECT nspname FROM pg_namespace WHERE nspname ~ '^pt_lor[0-9]+$' LOOP EXECUTE format('DROP SCHEMA %I CASCADE', s); END LOOP; END $$;", "pa_src");
});

/* ---------- world ---------- */
type Row = { day: string | null; minutes: number | null; priority: string };
const past = (count: number): Row[] => Array.from({ length: count }, (_, i) => ({ day: `2026-03-${String((i % 28) + 1).padStart(2, "0")}`, minutes: 100 + i, priority: "low" }));
const future: Row[] = FUTURE.map((day, i) => ({ day, minutes: 50 + i, priority: "future-only" }));
/** 10 past rows, 3 future ones, 1 with no date. */
const FUTURE_ROWS: Row[] = [...past(10), ...future, { day: null, minutes: 10, priority: "low" }];
const NINES_ROWS: Row[] = [...past(10), ...Array.from({ length: 4 }, () => ({ day: "2026-04-01", minutes: 99999, priority: "high" })), { day: "2026-04-02", minutes: null, priority: "low" }];
const EXTRA = ["c4", "c5", "c6", "c7", "c8", "c9", "c10"];

type World = { schema: string; src: string; key: string; dash: string };
let n = 0;
const q = (key: string, o: Any) => ({ source: key, table: "tickets", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const w = (id: string, component: string, query: Any, row: number, props: Any = {}) => ({ id, component, props: { title: `W ${id}`, ...props }, confidence: 0.9, layout: { col: 0, row, w: 12, h: component === "KpiCard" ? 3 : 4 }, query });
const widgets = (key: string) => [
  w("all", "KpiCard", q(key, {}), 0),
  w("line", "LineChart", q(key, { dimensions: [{ field: "created_at", alias: "month", bucket: "month" }], orderBy: [{ by: "month", dir: "asc" }] }), 3),
  w("avg", "KpiCard", q(key, { measures: [{ agg: "avg", field: "first_response_minutes", alias: "n" }] }), 7),
  w("pri", "BarChart", q(key, { dimensions: [{ field: "priority", alias: "priority" }] }), 10),
];
async function dashboard(world: Omit<World, "dash">, ws: Any[] = widgets(world.key)) {
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId: world.src, dashboard: { version: 2, title: "Tickets", widgets: ws } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  return d.body.id as string;
}
async function world(rows: Row[] = FUTURE_ROWS): Promise<World> {
  const schema = `pt_lor${++n}`;
  const key = schema;
  const lit = (x: string | number | null) => (x === null ? "NULL" : `'${x}'`);
  await admin(
    `CREATE SCHEMA ${schema}; CREATE TABLE ${schema}.tickets (id int PRIMARY KEY, created_at date, first_response_minutes int, priority text, ${EXTRA.map((c) => `${c} text`).join(", ")});
     INSERT INTO ${schema}.tickets (id, created_at, first_response_minutes, priority, ${EXTRA.join(", ")}) VALUES
       ${rows.map((r, i) => `(${i + 1}, ${lit(r.day)}, ${lit(r.minutes)}, ${lit(r.priority)}, ${EXTRA.map((c) => `'${c}-${i + 1}'`).join(", ")})`).join(",")};
     GRANT USAGE ON SCHEMA ${schema} TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA ${schema} TO pa_reader;`,
    "pa_src",
  );
  const src = await s.api("POST", "/api/v1/sources", { name: `Tickets ${n}`, key, type: "postgres", url: SRC_URL, schema });
  expect(src.status, JSON.stringify(src.body).slice(0, 300)).toBe(201);
  const base = { schema, key, src: src.body.id as string };
  return { ...base, dash: await dashboard(base) };
}

/* ---------- api helpers ---------- */
const as = (token?: string | null) => (token === undefined ? {} : { token });
const getDash = async (d: string) => (await s.api("GET", `/api/v1/dashboards/${d}`)).body as Any;
async function turn(d: string, token?: string, message = "hello") {
  s.script([json({ outcome: "message", text: "Fine." })]);
  const r = await s.api("POST", `/api/v1/dashboards/${d}/chat`, { message, baseVersion: (await getDash(d)).version }, as(token));
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
}
const thread = async (d: string, token?: string) => (await s.api("GET", `/api/v1/dashboards/${d}/chat`, undefined, as(token))).body.messages as Any[];
const found = async (d: string) => (await thread(d)).filter((m) => m.outcome === "propose_rows");
async function finding(d: string) {
  await turn(d);
  const f = (await found(d)).at(-1);
  expect(f, "a row finding").toBeDefined();
  return f as Any;
}
const pick = (d: string, messageId: string, action: string, token?: string | null) => s.api("POST", `/api/v1/dashboards/${d}/chat/rows`, { messageId, action }, as(token));
const show = (d: string, messageId: string, token?: string | null) => s.api("GET", `/api/v1/dashboards/${d}/chat/rows/${messageId}`, undefined, as(token));
const run = async (d: string, widget: string, body: Any = {}) => {
  const r = await s.api("POST", `/api/v1/dashboards/${d}/widgets/${widget}/run`, body);
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  return r.body as Any;
};
const count = async (d: string) => Number((await run(d, "all")).rows[0].n);
const rules = async (src: string, token?: string | null) => s.api("GET", `/api/v1/sources/${src}/row-rules`, undefined, as(token));
const delRule = (src: string, id: string, token?: string | null) => s.api("DELETE", `/api/v1/sources/${src}/row-rules/${id}`, undefined, as(token));
async function excluded(rows?: Row[]) {
  const wd = await world(rows);
  const f = await finding(wd.dash);
  const r = await pick(wd.dash, f.id, "leave_out");
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  return { wd, f };
}
/** Content and write counters of the source table: a write by anyone would change one of them. */
async function fingerprint(schema: string) {
  const u = new URL(DATABASE_URL);
  u.pathname = "/pa_src";
  const c = new pg.Client({ connectionString: u.toString() });
  await c.connect();
  try {
    const a = await c.query(`SELECT md5(string_agg(t::text, ',' ORDER BY id)) h FROM ${schema}.tickets t`);
    const b = await c.query("SELECT n_tup_ins, n_tup_upd, n_tup_del FROM pg_stat_user_tables WHERE schemaname = $1", [schema]);
    const o = await c.query("SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = relnamespace WHERE nspname = $1", [schema]);
    return { hash: a.rows[0].h, writes: b.rows[0], objects: o.rows[0].count };
  } finally {
    await c.end();
  }
}
const modelCalls = () => s.fake.requests.filter((r) => r.path === "/api/chat").length;
const activity = async (src: string) => ((await s.api("GET", "/api/v1/runs?kind=settings&limit=200")).body.runs as Any[]).filter((r) => r.sourceId === src);

describe("leave-out-chat: the finding", () => {
  it("is made by code after an editor's turn, once while undecided, with rows, total and others", async () => {
    const wd = await world();
    await dashboard(wd);
    const before = modelCalls();
    const f = await finding(wd.dash);
    expect(modelCalls() - before, "only the turn's own model call").toBe(1);
    expect(f.text).toBe(`3 tickets are dated ${RANGE}. Exclude them?`);
    await turn(wd.dash);
    expect(await found(wd.dash), "not repeated while undecided").toHaveLength(1);
    const seen = (await found(wd.dash))[0];
    expect(seen.detail, JSON.stringify(seen)).toMatchObject({ others: 1 });
    expect(JSON.stringify(seen.detail)).toContain("14");
  });

  it("others counts a dashboard the caller cannot open", async () => {
    const wd = await world();
    const hidden = await dashboard(wd);
    expect((await s.api("PATCH", `/api/v1/dashboards/${hidden}/access`, { mode: "restricted" })).status).toBe(200);
    s.script([json({ outcome: "message", text: "Fine." })]);
    await turn(wd.dash, editor);
    const [seen] = (await thread(wd.dash, editor)).filter((m) => m.outcome === "propose_rows");
    expect(seen.detail.others).toBe(1);
  });

  it("a viewer's turn stores no finding", async () => {
    const wd = await world();
    s.script([json({ outcome: "message", text: "Fine." })]);
    const r = await s.api("POST", `/api/v1/dashboards/${wd.dash}/chat`, { message: "hello", baseVersion: (await getDash(wd.dash)).version }, { token: viewer });
    expect([200, 403]).toContain(r.status);
    expect(await found(wd.dash)).toHaveLength(0);
  });

  it("nines read as a value; one row reads in the singular", async () => {
    const nines = await world(NINES_ROWS);
    expect((await finding(nines.dash)).text).toBe("4 tickets have first response minutes of 99,999. Exclude them?");
    const one = await world([...past(5), future[0]!]);
    expect((await finding(one.dash)).text).toBe(`1 ticket is dated 5 Mar ${Y}. Exclude it?`);
  });

  it("rows come before spellings: the question about rows in this turn, the spelling card in the next", async () => {
    const wd = await world([...FUTURE_ROWS, { day: "2026-03-01", minutes: 1, priority: "Low" }]);
    const outcomes = async () => (await thread(wd.dash)).map((m) => m.outcome);
    await turn(wd.dash);
    expect((await outcomes()).filter((o) => o === "propose_rows")).toHaveLength(1);
    expect((await outcomes()).filter((o) => o === "propose_merge")).toHaveLength(0);
    await turn(wd.dash); // the rows question is undecided: not repeated, so the spellings follow
    expect((await outcomes()).filter((o) => o === "propose_rows")).toHaveLength(1);
    expect((await outcomes()).filter((o) => o === "propose_merge")).toHaveLength(1);
  });
});

describe("leave-out-chat: Show rows", () => {
  it("gives the total and the rows: the finding's column first, 7 more in file order, values as stored; nothing stored, no model call", async () => {
    const wd = await world();
    const f = await finding(wd.dash);
    const [calls, len] = [modelCalls(), (await thread(wd.dash)).length];
    const r = await show(wd.dash, f.id);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const text = JSON.stringify(r.body);
    expect(r.body.total).toBe(3);
    expect(r.body.rows).toHaveLength(3);
    const columns = (r.body.columns as Any[]).map((c) => (typeof c === "string" ? c : c.name));
    expect(columns).toEqual(["created_at", "id", "first_response_minutes", "priority", "c4", "c5", "c6", "c7"]);
    for (const d of FUTURE) expect(text).toContain(d);
    expect(modelCalls()).toBe(calls);
    expect((await thread(wd.dash)).length).toBe(len);
  });

  it("at most 20 rows of many; a hidden column is never there; viewer and anonymous are refused", async () => {
    const wd = await world([...past(5), ...Array.from({ length: 25 }, () => future[0]!)]);
    const f = await finding(wd.dash);
    expect((await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["c4"] })).status).toBe(200);
    try {
      const r = await show(wd.dash, f.id, editor);
      expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
      expect([r.body.total, r.body.rows.length]).toEqual([25, 20]);
      expect(JSON.stringify(r.body)).not.toContain("c4");
      expect(JSON.stringify(r.body)).toContain("c8");
    } finally {
      await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
    }
    const v = await show(wd.dash, f.id, viewer);
    expect(v.status).toBe(403);
    expect(JSON.stringify(v.body)).not.toContain(FUTURE[0]);
    expect((await show(wd.dash, f.id, null)).status).toBe(401);
  });
});

describe("leave-out-chat: Exclude, Keep, Undo", () => {
  it("viewer and anonymous cannot pick: 403 and 401, nothing stored", async () => {
    const wd = await world();
    const f = await finding(wd.dash);
    for (const action of ["leave_out", "keep"]) {
      expect((await pick(wd.dash, f.id, action, viewer)).status).toBe(403);
      expect((await pick(wd.dash, f.id, action, null)).status).toBe(401);
    }
    expect((await rules(wd.src)).body.rules).toEqual([]);
    expect(await count(wd.dash)).toBe(14);
  });

  it("Exclude: messages, rule, version with the document unchanged; the rows are gone from every number and nothing is written to the source", async () => {
    const wd = await world();
    const other = await dashboard(wd);
    const print = await fingerprint(wd.schema);
    const f = await finding(wd.dash);
    const before = await getDash(wd.dash);
    const beforeSql = (await run(wd.dash, "all")).sql;
    const calls = modelCalls();
    const r = await pick(wd.dash, f.id, "leave_out");
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(modelCalls(), "no model is called").toBe(calls);
    const t = await thread(wd.dash);
    expect(t.at(-2).text).toBe("Exclude");
    expect(t.at(-1)).toMatchObject({ outcome: "rows_decided", text: "Excluded 3 tickets dated after today." });
    const after = await getDash(wd.dash);
    expect(after.version).toBe(before.version + 1);
    expect(after.dashboard).toEqual(before.dashboard);

    // every number, NULL kept
    expect(await count(wd.dash)).toBe(11);
    expect(await count(other)).toBe(11);
    const all = await run(wd.dash, "all");
    expect(all.sql).not.toBe(beforeSql);
    expect(all.sql).toContain("created_at");
    expect(all.sql, "the value is a parameter").not.toContain(String(Y));
    expect(all.unusual).toEqual([expect.objectContaining({ kind: "after_today", column: "created_at", count: 3, leftOut: true })]);
    const line = await run(wd.dash, "line");
    expect(JSON.stringify(line.rows)).not.toContain(MONTH);
    expect(line.rows.reduce((a: number, x: Any) => a + Number(x.n), 0), "the NULL row stays").toBe(11);
    expect(JSON.stringify((await run(wd.dash, "pri")).rows)).not.toContain("future-only");

    const exp = await fetch(`http://127.0.0.1:${s.port}/api/v1/dashboards/${wd.dash}/widgets/line/export?format=csv`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: "{}", signal: AbortSignal.timeout(20_000) });
    expect(exp.status).toBe(200);
    expect(await exp.text()).not.toContain(MONTH);
    const copy = await s.api("POST", `/api/v1/dashboards/${wd.dash}/widgets/all/copy`, {});
    expect(copy.body.sql).toContain("created_at");
    expect(copy.body.forAi).toContain(copy.body.sql);

    // a second pick
    const again = await pick(wd.dash, f.id, "leave_out");
    expect([again.status, again.body.error]).toEqual([409, "finding_decided"]);
    expect((await pick(wd.dash, f.id, "keep")).status).toBe(409);
    await turn(wd.dash);
    expect(await found(wd.dash), "not asked again").toHaveLength(1);
    // the model sees neither the finding nor the pick
    const sent = JSON.stringify(s.fake.requests.filter((x) => x.path === "/api/chat").at(-1)!.body);
    expect(sent).not.toMatch(/Exclude|Excluded 3 tickets|are dated/);
    expect(await fingerprint(wd.schema)).toEqual(print);
  });

  it("filter options skip the excluded rows", async () => {
    const wd = await world();
    const flt = { id: "f", component: "Filter", props: { label: "Priority", control: "select", targets: ["all"] }, confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 1 }, query: q(wd.key, { measures: [], dimensions: [{ field: "priority", alias: "priority" }] }) };
    const d = await dashboard(wd, [flt, w("all", "KpiCard", q(wd.key, {}), 1)]);
    const options = async () => JSON.stringify((await run(d, "f")).rows);
    expect(await options()).toContain("future-only");
    const f = await finding(wd.dash);
    expect((await pick(wd.dash, f.id, "leave_out")).status).toBe(200);
    expect(await options()).not.toContain("future-only");
    const all = await run(d, "f");
    expect(all.unusual, "a Filter widget carries none").toBeUndefined();
  });

  it("the left-out count is under the widget's own filters; a range without them has no entry", async () => {
    const { wd } = await excluded();
    const flt = (filters: Any[]) => ({ ...q(wd.key, { filters }) });
    const d = await dashboard(wd, [
      w("some", "KpiCard", flt([{ field: "first_response_minutes", op: "gte", value: 51 }]), 0),
      w("range", "KpiCard", flt([{ field: "created_at", op: "lte", value: "2026-12-31" }]), 3),
    ]);
    expect((await run(d, "some")).unusual).toEqual([expect.objectContaining({ count: 2, leftOut: true })]);
    expect((await run(d, "range")).unusual).toBeUndefined();
  });

  it("nines: NULL is counted and the 99999 rows are not", async () => {
    const { wd } = await excluded(NINES_ROWS);
    expect(await count(wd.dash)).toBe(11);
    const avg = await run(wd.dash, "avg");
    expect(Number(avg.rows[0].n)).toBeCloseTo(104.5, 3);
    expect(avg.unusual).toEqual([expect.objectContaining({ kind: "nines", value: 99999, count: 4, leftOut: true })]);
  });

  it("Keep: answer, no version, nothing left out, the note's fact stays, not asked again", async () => {
    const wd = await world();
    const f = await finding(wd.dash);
    const version = (await getDash(wd.dash)).version;
    expect((await pick(wd.dash, f.id, "keep")).status).toBe(200);
    const t = await thread(wd.dash);
    expect([t.at(-2).text, t.at(-1).text]).toEqual(["Keep", "Kept 3 tickets dated after today."]);
    expect((await getDash(wd.dash)).version).toBe(version);
    expect(await count(wd.dash)).toBe(14);
    const u = (await run(wd.dash, "line")).unusual;
    expect(u).toEqual([expect.objectContaining({ kind: "after_today", count: 3 })]);
    expect(u[0].leftOut).toBeFalsy();
    await turn(wd.dash);
    await turn(await dashboard(wd));
    expect(await found(wd.dash)).toHaveLength(1);
    expect((await rules(wd.src)).body.rules, "only leave_out rules are listed").toEqual([]);
  });

  it("Undo deletes the rule, rows count again and the finding can be made again; restoring another version changes no rule", async () => {
    const { wd } = await excluded();
    const version = (await getDash(wd.dash)).version;
    const undo = await s.api("POST", `/api/v1/dashboards/${wd.dash}/revert`, { toVersion: version - 1, undoTurn: true });
    expect(undo.status, JSON.stringify(undo.body).slice(0, 300)).toBe(200);
    expect((await rules(wd.src)).body.rules).toEqual([]);
    expect(await count(wd.dash)).toBe(14);
    await turn(wd.dash);
    const all = await found(wd.dash);
    expect(all.length).toBe(2);
    expect((await pick(wd.dash, all.at(-1)!.id, "leave_out")).status).toBe(200);
    const restore = await s.api("POST", `/api/v1/dashboards/${wd.dash}/revert`, { toVersion: 1 });
    expect(restore.status, JSON.stringify(restore.body).slice(0, 300)).toBe(200);
    expect((await rules(wd.src)).body.rules).toHaveLength(1);
    expect(await count(wd.dash)).toBe(11);
  });
});

describe("row-rules: routes, access, Activity", () => {
  it("the list, the refusals, include again and the four Activity texts with no value or count", async () => {
    const { wd } = await excluded();
    await dashboard(wd);
    const print = await fingerprint(wd.schema);
    const list = await rules(wd.src, viewer);
    expect(list.status).toBe(200);
    expect(list.body.rules).toHaveLength(1);
    const rule = list.body.rules[0];
    expect(rule).toMatchObject({ table: "tickets", column: "created_at", test: "after_today", active: true, rows: 3, dashboards: 2 });
    for (const k of ["id", "value", "actor", "createdAt"]) expect(rule).toHaveProperty(k);
    expect((await delRule(wd.src, rule.id, viewer)).status).toBe(403);
    expect((await delRule(wd.src, rule.id, null)).status).toBe(401);
    expect((await rules(wd.src, null)).status).toBe(401);
    const unknown = await delRule(wd.src, "00000000-0000-4000-8000-000000000000");
    expect([unknown.status, unknown.body.error]).toEqual([404, "rule_not_found"]);
    // another source's route does not reach the rule
    const other = await world();
    expect((await delRule(other.src, rule.id)).status).toBe(404);
    expect(await count(wd.dash), "the rule stays").toBe(11);
    expect((await s.api("POST", `/api/v1/sources/${wd.src}/row-rules`, {})).status, "no route creates a rule").toBeGreaterThanOrEqual(400);

    expect((await delRule(wd.src, rule.id, editor)).status).toBe(204);
    expect((await rules(wd.src)).body.rules).toEqual([]);
    expect(await count(wd.dash)).toBe(14);
    expect(await fingerprint(wd.schema)).toEqual(print);

    const f2 = await finding(wd.dash);
    expect((await pick(wd.dash, f2.id, "leave_out")).status).toBe(200);
    expect((await s.api("POST", `/api/v1/dashboards/${wd.dash}/revert`, { toVersion: (await getDash(wd.dash)).version - 1, undoTurn: true })).status).toBe(200);
    const f3 = await finding(wd.dash);
    expect((await pick(wd.dash, f3.id, "keep")).status).toBe(200);
    const name = (await s.api("GET", `/api/v1/sources/${wd.src}`)).body.name;
    const rowsLog = (await activity(wd.src)).filter((r) => /^Rows? /.test(r.text));
    const want = ["Rows excluded by", "Rows included again by", "Rows excluded by", "Row rule undone in", "Rows kept by"].map((t) => `${t} “created_at” (${name})`);
    // newest first; the exact text, so it holds no value and no count
    expect(rowsLog.map((r) => r.text).reverse()).toEqual(want);
    expect(rowsLog.every((r) => r.actor), JSON.stringify(rowsLog[0])).toBe(true);
    expect(rowsLog.find((r) => r.text.startsWith("Rows kept"))!.dashboardId).toBe(wd.dash);
  });

  it("restricted source: without use access every route of the rows is refused", async () => {
    const { wd, f } = await excluded();
    const id = (await rules(wd.src)).body.rules[0].id;
    const r = await s.api("PATCH", `/api/v1/sources/${wd.src}/access`, { mode: "restricted", restrictDashboards: true });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(editorId && viewerId).toBeTruthy();
    for (const token of [editor, viewer]) {
      expect([403, 404]).toContain((await rules(wd.src, token)).status);
      expect([403, 404]).toContain((await delRule(wd.src, id, token)).status);
      expect([403, 404]).toContain((await show(wd.dash, f.id, token)).status);
      expect([403, 404]).toContain((await pick(wd.dash, f.id, "keep", token)).status);
    }
    expect((await rules(wd.src)).body.rules).toHaveLength(1);
  });

  it("a hidden column: the rule is inactive, rows count, the stored message has no dates; unhidden it applies again", async () => {
    const { wd } = await excluded();
    expect((await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["created_at"] })).status).toBe(200);
    try {
      expect((await rules(wd.src)).body.rules[0].active).toBe(false);
      const d = await dashboard(wd, [w("all", "KpiCard", q(wd.key, {}), 0)]);
      expect(await count(d)).toBe(14);
      const stored = JSON.stringify((await thread(wd.dash)).filter((m) => m.outcome === "propose_rows"));
      expect(stored).not.toContain(RANGE);
      for (const day of FUTURE) expect(stored).not.toContain(day);
    } finally {
      await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
    }
    expect(await count(wd.dash)).toBe(11);
  });

  it("Replace file: the rule is kept, ignored without its column, and applies again with it", async () => {
    const csv = (body: string) => ({ raw: body, headers: { "content-type": "text/csv" } });
    const file = (days: (string | null)[]) => `id,created_at\n${days.map((d, i) => `${i + 1},${d ?? ""}`).join("\n")}\n`;
    const days = ["2026-03-01", "2026-03-02", "2026-03-03", ...FUTURE];
    const up = await s.api("POST", `/api/v1/sources/csv?name=tickets&key=lorcsv`, undefined, csv(file(days)));
    expect(up.status, JSON.stringify(up.body).slice(0, 300)).toBe(201);
    const src = up.body;
    const query = { source: src.key, table: src.dataset.table, measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 50 };
    const month = { ...query, dimensions: [{ field: "created_at", alias: "month", bucket: "month" }] };
    const d = await dashboard({ schema: "", key: src.key, src: src.id }, [w("all", "KpiCard", query, 0), w("line", "LineChart", month, 3)]);
    const f = await finding(d);
    expect((await pick(d, f.id, "leave_out")).status).toBe(200);
    expect(await count(d)).toBe(3);
    const replace = async (body: string) => {
      const r = await s.api("PUT", `/api/v1/sources/${src.id}/csv?affected=1`, undefined, csv(body));
      expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    };
    await replace("id,town\n1,a\n2,b\n");
    let list = (await rules(src.id)).body.rules;
    expect(list).toHaveLength(1);
    expect(list[0].active).toBe(false);
    expect(await count(d)).toBe(2);
    expect((await run(d, "all")).sql).not.toContain("created_at");
    await replace(file([...days, `${Y}-06-01`]));
    list = (await rules(src.id)).body.rules;
    expect([list[0].active, list[0].rows]).toEqual([true, 4]);
    expect(await count(d), "after today, not the dates first seen").toBe(3);
  });

  it("the store holds the rule and deleting the source deletes it", async () => {
    const { wd } = await excluded();
    const rows = () => withClient(async (c) => Number((await c.query("SELECT count(*) FROM row_rules WHERE source_id = $1", [wd.src])).rows[0].count));
    expect(await rows()).toBe(1);
    const del = await s.api("DELETE", `/api/v1/sources/${wd.src}?dashboards=1`);
    expect(del.status, JSON.stringify(del.body).slice(0, 300)).toBeLessThan(300);
    expect(await rows()).toBe(0);
  });
});

describe("on the page", () => {
  const flat = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();
  async function open(hash: string, token = TOKEN) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce", timezoneId: "UTC", locale: "en-US" });
    context.setDefaultTimeout(15_000);
    const page = await context.newPage();
    const sent: string[] = [];
    page.on("request", (r: Any) => r.method() !== "GET" && r.url().includes("/api/v1/") && sent.push(`${r.method()} ${new URL(r.url()).pathname}`));
    await signInWithToken(page, `http://127.0.0.1:${s.port}`, token);
    await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
    await page.locator("main h1").first().waitFor();
    if (hash.startsWith("#/dashboards/") && token === TOKEN) await page.getByRole("textbox", { name: "Message to Ask AI" }).waitFor();
    return { page, context, sent };
  }
  const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
  const button = (scope: Any, name: string) => scope.getByRole("button", { name, exact: true });

  it("card, Show rows dialog, Esc stores nothing, Exclude in the dialog, the note, Undo offered", async (ctx) => {
    if (!browser) ctx.skip();
    const wd = await world();
    await dashboard(wd);
    await finding(wd.dash);
    const { page, context, sent } = await open(`#/dashboards/${wd.dash}`);
    await button(panel(page), "Show rows").waitFor();
    const log = flat(await panel(page).getByRole("log").innerText());
    expect(log).toContain("After today");
    expect(log).toContain("3 of 14 rows");
    expect(log).toContain("Excluding them changes the numbers in this dashboard and 1 other. The rows stay in your database, so you can include them again.");
    const names = (await panel(page).getByRole("log").getByRole("button").allInnerTexts()).map(flat);
    expect(names.filter((x: string) => /^(Show rows|Keep|Exclude)$/.test(x))).toEqual(["Show rows", "Keep", "Exclude"]);
    await button(panel(page), "Show rows").click();
    const dlg = page.getByRole("dialog", { name: "3 tickets dated after today" });
    await dlg.getByText("All 3 rows. Values as in the database.").waitFor();
    expect(flat(await dlg.locator("thead th").first().innerText()).toLowerCase()).toContain("created");
    expect(await dlg.locator("thead th").count()).toBe(8);
    expect(flat(await dlg.innerText())).toContain(FUTURE[0]);
    expect((await dlg.boundingBox()).width).toBeCloseTo(1040, -1);
    const posts = () => sent.filter((x) => x.endsWith("/chat/rows"));
    await page.keyboard.press("Escape");
    await dlg.waitFor({ state: "hidden" });
    expect(posts()).toEqual([]);
    await button(panel(page), "Show rows").click();
    await button(dlg, "Exclude").click();
    await dlg.waitFor({ state: "hidden" });
    await panel(page).getByText("Excluded 3 tickets dated after today.").waitFor();
    expect(posts()).toHaveLength(1);
    await button(panel(page), "Undo").waitFor();
    expect(await panel(page).getByText(/^Version \d+/).count()).toBeGreaterThan(0);
    expect(await button(panel(page), "Keep").count()).toBe(0);
    await page.getByRole("group", { name: "W all", exact: true }).getByText("3 tickets dated after today excluded").waitFor();
    expect(await page.getByText("3 tickets are dated after today").count()).toBe(0);
    await context.close();
  });

  it("no other dashboard: the sentence ends at this dashboard; 20 of many; after Keep the note stays; a viewer has no buttons", async (ctx) => {
    if (!browser) ctx.skip();
    const wd = await world([...past(5), ...Array.from({ length: 25 }, () => future[0]!)]);
    await finding(wd.dash);
    const v = await open(`#/dashboards/${wd.dash}`, viewer);
    await panel(v.page).getByText(`25 tickets are dated 5 Mar ${Y}. Exclude them?`).waitFor();
    for (const b of ["Show rows", "Keep", "Exclude"]) expect(await button(panel(v.page), b).count()).toBe(0);
    await v.context.close();
    const { page, context } = await open(`#/dashboards/${wd.dash}`);
    await panel(page).getByText("Excluding them changes the numbers in this dashboard. The rows stay").waitFor();
    await button(panel(page), "Show rows").click();
    const dlg = page.getByRole("dialog");
    await dlg.getByText("First 20 of 25 rows. Values as in the database.").waitFor();
    await button(dlg, "Keep").click();
    await dlg.waitFor({ state: "hidden" });
    await panel(page).getByText("Kept 25 tickets dated after today.").waitFor();
    await page.getByRole("group", { name: "W line", exact: true }).getByText("25 tickets are dated after today").waitFor();
    await context.close();
  });

  it("a value card says the averages; Excluded rows on the source page; Include again asks first", async (ctx) => {
    if (!browser) ctx.skip();
    const nines = await world(NINES_ROWS);
    await finding(nines.dash);
    const card = await open(`#/dashboards/${nines.dash}`);
    await panel(card.page).getByText("They raise the averages. Excluding them changes the numbers in this dashboard.").waitFor();
    await card.context.close();

    const { wd } = await excluded();
    await dashboard(wd);
    const section = (page: Any) => page.getByRole("region", { name: "Excluded rows" });
    const v = await open(`#/sources/${wd.src}`, viewer);
    await section(v.page).locator("tbody tr").first().waitFor();
    expect((await section(v.page).locator("thead th").allInnerTexts()).map((x: string) => flat(x).toLowerCase()).filter(Boolean).slice(0, 4)).toEqual(["column", "excluded", "rows", "excluded by"]);
    expect(await button(section(v.page), "Include again").count()).toBe(0);
    await v.context.close();

    const { page, context, sent } = await open(`#/sources/${wd.src}`);
    await button(section(page), "Include again").click();
    const dlg = page.getByRole("alertdialog", { name: "Include 3 tickets dated after today again?" });
    await dlg.waitFor();
    expect(flat(await dlg.innerText())).toContain("The numbers will change in 2 dashboards. Your database stays as it is.");
    await button(dlg, "Cancel").click();
    await dlg.waitFor({ state: "hidden" });
    expect(sent.filter((x) => x.startsWith("DELETE"))).toEqual([]);
    await button(section(page), "Include again").click();
    await button(dlg, "Include again").click();
    await section(page).waitFor({ state: "detached" });
    expect(sent.filter((x) => x.startsWith("DELETE"))).toHaveLength(1);
    expect(await count(wd.dash)).toBe(14);
    await context.close();
  });

  it("a KPI 3 columns wide shows the note before a decision whole, also a KPI that reads no date (designer-answers-1280)", async () => {
    if (!browser) return;
    const base = await world();
    const narrow = [{ ...widgets(base.key)[0]!, layout: { col: 0, row: 0, w: 3, h: 3 } }, { ...widgets(base.key)[1]! }];
    const dash = await dashboard(base, narrow);
    expect((await run(dash, "all")).unusual, "checked on the date the chart reads").toMatchObject([{ kind: "after_today", column: "created_at", count: 3 }]);
    const alone = await dashboard(base, [narrow[0]]);
    expect((await run(alone, "all")).unusual ?? [], "no other widget reads a date").toEqual([]);
    const { page, context } = await open(`#/dashboards/${dash}`);
    const note = page.locator("main").getByText("3 tickets are dated after today", { exact: true }).first();
    await note.waitFor();
    expect(await note.evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1 && getComputedStyle(e).textOverflow !== "ellipsis")).toBe(true);
    await context.close();
  });
});
