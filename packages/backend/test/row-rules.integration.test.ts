import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, json, SRC_URL, SUPER_SRC_URL, startService, type Service } from "./api-harness.js";

/* add-leave-out-rows: the row finding, its picks, the run result, Undo and the row-rules routes. The model is the harness's scripted fake. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let sourceId = "";
const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  await createFixtures();
  const rows = [
    ...Array.from({ length: 10 }, (_, i) => `(${i + 1},'2026-03-${String(i + 1).padStart(2, "0")}',${20 + i})`),
    "(11,'2026-03-20',99999)", "(12,'2026-03-21',99999)", "(13,'2026-03-22',NULL)",
    `(14,'${future(10)}',5)`, `(15,'${future(12)}',6)`, "(16,NULL,7)",
  ];
  await admin(
    `DROP SCHEMA IF EXISTS pt_rows CASCADE; CREATE SCHEMA pt_rows;
     CREATE TABLE pt_rows.tickets (id int, created_at timestamptz, first_response_minutes int);
     INSERT INTO pt_rows.tickets VALUES ${rows.join(",")};
     CREATE TABLE pt_rows.calls (made_on date, city text);
     INSERT INTO pt_rows.calls SELECT DATE '2026-03-01', unnest(ARRAY['Kyiv','Kyiv','Kyiv','kyiv','KYIV ']);
     INSERT INTO pt_rows.calls VALUES ('${future(10)}', 'Lviv');
     GRANT USAGE ON SCHEMA pt_rows TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_rows TO pa_reader;`,
    "pa_src",
  );
  s = await startService({});
  const src = await s.api("POST", "/api/v1/sources", { name: "Rows", key: "rows", type: "postgres", url: SRC_URL, schema: "pt_rows" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  sourceId = src.body.id;
}, 180_000);
afterAll(async () => {
  await s?.stop();
  await admin("DROP SCHEMA IF EXISTS pt_rows CASCADE", "pa_src");
});

const query = (o: Any) => ({ source: "rows", table: "tickets", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const widget = (id: string, component: string, q: Any, row: number) => ({ id, component, props: { title: `W ${id}` }, confidence: 0.9, layout: { col: 0, row, w: 12, h: component === "KpiCard" ? 3 : 4 }, query: q });
const widgets = [
  widget("kpi", "KpiCard", query({}), 0),
  widget("month", "LineChart", query({ measures: [{ agg: "avg", field: "first_response_minutes", alias: "n" }], dimensions: [{ field: "created_at", alias: "month", bucket: "month" }] }), 3),
];
const get = async (d: string) => (await s.api("GET", `/api/v1/dashboards/${d}`)).body as Any;
const run = async (d: string) => (await s.api("POST", `/api/v1/dashboards/${d}/widgets/kpi/run`, {})).body as Any;
const value = (r: Any) => Number(r.rows[0].n);
async function turn(d: string) {
  s.script([json({ outcome: "message", text: "Fine." })]);
  const r = await s.api("POST", `/api/v1/dashboards/${d}/chat`, { message: "hello", baseVersion: (await get(d)).version });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  return r.body as Any;
}
const pick = (d: string, messageId: string, action: string) => s.api("POST", `/api/v1/dashboards/${d}/chat/rows`, { messageId, action });

describe("leave out rows", () => {
  it("finds, shows, excludes, undoes, keeps and includes again", async () => {
    const made = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "Rows", widgets } });
    expect(made.status, JSON.stringify(made.body).slice(0, 300)).toBe(201);
    const d = made.body.id as string;

    const first = (await turn(d)).finding;
    expect(first.text).toMatch(/^2 tickets are dated .*\. Exclude them\?$/);
    expect(first.detail).toMatchObject({ open: true, count: 2, total: 16, others: 0, test: "after_today" });
    expect((await turn(d)).finding, "not repeated while undecided").toBeUndefined();

    const shown = await s.api("GET", `/api/v1/dashboards/${d}/chat/rows/${first.id}`);
    expect(shown.body).toMatchObject({ total: 2, columns: ["created_at", "id", "first_response_minutes"] });
    expect(shown.body.rows).toHaveLength(2);

    expect(value(await run(d))).toBe(16);
    const out = await pick(d, first.id, "leave_out");
    expect(out.status, JSON.stringify(out.body)).toBe(200);
    expect(out.body.assistant.text).toBe("Excluded 2 tickets dated after today.");
    expect(out.body.version).toBe(2);
    expect((await pick(d, first.id, "keep")).body.error).toBe("finding_decided");

    const after = await run(d);
    expect(value(after), "the NULL row stays").toBe(14);
    expect(after.sql).toContain("IS NULL OR");
    expect(after.unusual).toEqual([expect.objectContaining({ kind: "after_today", leftOut: true, count: 2 })]);

    const list = await s.api("GET", `/api/v1/sources/${sourceId}/row-rules`);
    expect(list.body.rules).toEqual([expect.objectContaining({ column: "created_at", test: "after_today", value: null, rows: 2, dashboards: 1, active: true })]);

    const undo = await s.api("POST", `/api/v1/dashboards/${d}/revert`, { toVersion: 1, undoTurn: true });
    expect(undo.status, JSON.stringify(undo.body).slice(0, 300)).toBe(200);
    expect(value(await run(d))).toBe(16);

    // the finding can be made again; Keep stops it, and the nines come next
    const again = (await turn(d)).finding;
    expect(again.detail.test).toBe("after_today");
    const kept = await pick(d, again.id, "keep");
    expect(kept.body.assistant.text).toBe("Kept 2 tickets dated after today.");
    expect(kept.body.version).toBe((await get(d)).version);
    const nines = (await turn(d)).finding;
    expect(nines.text).toBe("2 tickets have first response minutes of 99,999. Exclude them?");
    expect(nines.detail).toMatchObject({ agg: "avg", count: 2 });
    expect((await pick(d, nines.id, "leave_out")).status).toBe(200);
    expect(value(await run(d))).toBe(14);
    expect((await turn(d)).finding).toBeUndefined();

    const rule = (await s.api("GET", `/api/v1/sources/${sourceId}/row-rules`)).body.rules[0];
    expect((await s.api("DELETE", `/api/v1/sources/${sourceId}/row-rules/${rule.id}`)).status).toBe(204);
    expect((await s.api("DELETE", `/api/v1/sources/${sourceId}/row-rules/${rule.id}`)).status).toBe(404);
    expect(value(await run(d))).toBe(16);
  });

  it("asks about rows before spellings, and finds the spellings in the next turn", async () => {
    const calls = widget("city", "BarChart", query({ table: "calls", dimensions: [{ field: "city", alias: "city" }], filters: [{ field: "made_on", op: "gte", value: "2026-01-01" }] }), 0);
    const made = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "Calls", widgets: [calls] } });
    expect(made.status, JSON.stringify(made.body).slice(0, 300)).toBe(201);
    const d = made.body.id as string;
    expect((await turn(d)).finding.outcome).toBe("propose_rows");
    const merge = (await turn(d)).finding;
    expect(merge.outcome).toBe("propose_merge");
    // asked again: the pending card, by code (no model call)
    const asked = await s.api("POST", `/api/v1/dashboards/${d}/chat`, { message: "merge the city spellings", baseVersion: 1 });
    expect(asked.body.assistant.outcome, JSON.stringify(asked.body).slice(0, 300)).toBe("propose_merge");
  }, 60_000);

  it("a column hidden or gone since: no buttons, no pick, no value and no unknown count", async () => {
    const d = (await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "Gone", widgets } })).body.id as string;
    const found = (await turn(d)).finding;
    expect(found.detail).toMatchObject({ test: "nines", open: true });
    const open = async () => ((await s.api("GET", `/api/v1/dashboards/${d}/chat`)).body.messages as Any[]).find((m) => m.id === found.id).detail.open;
    const listed = async () => (await s.api("GET", `/api/v1/sources/${sourceId}/row-rules`)).body.rules.find((r: Any) => r.test === "nines");
    const hide = (redactColumns: string[]) => s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns });

    for (const change of ["RENAME COLUMN first_response_minutes TO gone", "ALTER COLUMN first_response_minutes TYPE text"]) {
      await admin(`ALTER TABLE pt_rows.tickets ${change}`, "pa_src");
      expect(await open(), change).toBe(false);
      for (const action of ["leave_out", "keep"]) expect((await pick(d, found.id, action)).body.error, change).toBe("column_gone");
      await admin(`ALTER TABLE pt_rows.tickets ${change.startsWith("RENAME") ? "RENAME COLUMN gone TO first_response_minutes" : "ALTER COLUMN first_response_minutes TYPE int USING first_response_minutes::int"}`, "pa_src");
    }
    expect((await hide(["first_response_minutes"])).status).toBe(200);
    expect(await open()).toBe(false);
    await hide([]);
    expect(await open()).toBe(true);

    expect((await pick(d, found.id, "leave_out")).status).toBe(200);
    // a locked table: the schema is read, the count is not
    const lock = new pg.Client({ connectionString: SUPER_SRC_URL });
    await lock.connect();
    try {
      await lock.query("BEGIN; LOCK TABLE pt_rows.tickets IN ACCESS EXCLUSIVE MODE");
      expect(await listed()).toMatchObject({ active: true, rows: null, value: 99999 });
    } finally {
      await lock.end();
    }
    await hide(["first_response_minutes"]);
    expect(await listed()).toMatchObject({ active: false, rows: 0, value: null });
    await hide([]);
  }, 60_000);
});
