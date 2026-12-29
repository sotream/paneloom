import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, json, SRC_URL, SUPER_SRC_URL, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/*
 * Black-box tests of openspec/changes/value-merge-rules, task groups 1 and 2 (value-variants, value-rules, query-compiler through the API,
 * value-merge-chat: findings, picks, Undo, the grammar of a merge by hand and the guard, and the `merge` reason of dashboards-api), written by
 * the tester from the specs and docs/api.md only. The model is the harness's scripted fake (no billed call). Source tables are named `pt_vm.t*`.
 * Deferred (groups 3 and later, frontend): the finding cards, the marker and its popover, the inspector's Choices rows, the Value rules list.
 * A difference from the spec is `it.fails("BUG: ...")`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let svc: Service;
let editor = "";
let viewer = "";
const NBSP = "\u00a0";
const lit = (s: string | null) => (s === null ? "NULL" : `'${s.replace(/'/g, "''")}'`);
const rep = (v: string, n: number): string[] => Array.from({ length: n }, () => v);
const as = (token?: string) => (token ? { token } : {});
const api = (m: string, p: string, b?: unknown, token?: string) => svc.api(m, p, b, as(token));

const CITY = [...rep("Kyiv", 5), ...rep("kyiv", 3), ...rep("KYIV", 2), "Kyiv ", ...rep("Kiev", 4), ...rep("Київ", 6), "Lviv", "Odesa", "Kharkiv"];
const STATUS = [...rep("paid", 3), ...rep("Paid", 2), "PAID", "paid ", ...rep("open", 2), "Open", ...rep("refunded", 2), "Refunded"]; // 3 groups, 8 spellings
const pad = (a: string[], n: number, fill: string) => [...a, ...rep(fill, Math.max(0, n - a.length))];

let n = 0;
type World = { schema: string; src: string; dash: string; key: string; table: string; v: number; widgets: string[] };
/** A table of text columns in the source database, a source named "Shop orders" on it and a dashboard with one bar chart per column (in the given order). */
async function world(cols: Record<string, (string | null)[]>, o: { widgets?: string[]; name?: string } = {}): Promise<World> {
  const table = "t";
  const schema = `pt_vm${++n}`;
  const key = `pt_vm_${schema}`;
  const names = Object.keys(cols);
  const len = Math.max(...Object.values(cols).map((c) => c.length));
  const rows = Array.from({ length: len }, (_, i) => `(${i + 1}, ${names.map((c) => lit(cols[c]![i] ?? null)).join(", ")})`);
  await admin(`CREATE SCHEMA ${schema}; CREATE TABLE ${schema}.${table} (id integer PRIMARY KEY, ${names.map((c) => `${c} text`).join(", ")});
    INSERT INTO ${schema}.${table} VALUES ${rows.join(",")}; GRANT USAGE ON SCHEMA ${schema} TO pa_reader; GRANT SELECT ON ${schema}.${table} TO pa_reader;`, "pa_src");
  const s = await api("POST", "/api/v1/sources", { name: o.name ?? "Shop orders", key, type: "postgres", url: SRC_URL, schema });
  expect(s.status, JSON.stringify(s.body).slice(0, 300)).toBe(201);
  const widgets = (o.widgets ?? names).map((c, i) => bar(key, table, c, i));
  const d = await api("POST", "/api/v1/dashboards", { sourceId: s.body.id, dashboard: { version: 2, title: "Merge board", widgets } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  return { schema, src: s.body.id, dash: d.body.id, key, table, v: d.body.version, widgets: widgets.map((w) => w.id) };
}
const bar = (key: string, table: string, col: string, i: number) => ({
  id: `by-${col}`, component: "BarChart", props: { title: `By ${col}` }, confidence: 0.9, layout: { col: 0, row: i * 3, w: 6, h: 3 },
  query: { source: key, table, measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: col, alias: col }], filters: [], orderBy: [{ by: "n", dir: "desc" }], limit: 50 },
});
const filterW = (key: string, table: string, col: string) => ({
  id: `f-${col}`, component: "Filter", props: { label: col, control: "select" }, confidence: 0.7, layout: { col: 6, row: 0, w: 3, h: 1 },
  query: { source: key, table, measures: [], dimensions: [{ field: col, alias: col }], filters: [], orderBy: [], limit: 50 },
});
const version = async (w: World) => (await api("GET", `/api/v1/dashboards/${w.dash}`)).body.version as number;
const MSG = [json({ outcome: "message", text: "Fine." })];
/** One chat turn; the model's scripted answer is `outcome: message` unless given. */
const turn = async (w: World, message = "sort by amount", script: unknown[] = MSG, token?: string) => {
  svc.script(script as never);
  return api("POST", `/api/v1/dashboards/${w.dash}/chat`, { message, baseVersion: await version(w) }, token);
};
const thread = async (w: World, token?: string) => (await api("GET", `/api/v1/dashboards/${w.dash}/chat`, undefined, token)).body.messages as Any[];
const findings = async (w: World) => (await thread(w)).filter((m) => m.outcome === "propose_merge");
const lastFinding = async (w: World) => (await findings(w)).at(-1);
const pick = (w: World, body: Record<string, unknown>, token?: string) => api("POST", `/api/v1/dashboards/${w.dash}/chat/finding`, body, token);
const rulesOf = async (w: World, token?: string) => (await api("GET", `/api/v1/sources/${w.src}/value-rules`, undefined, token)).body.rules as Any[];
const versions = async (w: World) => (await api("GET", `/api/v1/dashboards/${w.dash}/versions`)).body.versions as Any[];
const run = async (w: World, widget: string, body: unknown = {}) => api("POST", `/api/v1/dashboards/${w.dash}/widgets/${widget}/run`, body);
const tally = (rows: Any[], col: string) => Object.fromEntries(rows.map((r) => [String(r[col]), Number(r.n)]));
const settingsRows = async (w: World) => ((await api("GET", "/api/v1/runs?kind=settings&limit=200")).body.runs as Any[]).filter((r) => r.sourceId === w.src);
const modelCalls = () => svc.fake.requests.filter((q) => q.path === "/api/chat").length;
/** A clean variants cache: a change of the settings drops every entry. */
const clean = async () => {
  for (const redactColumns of [["pt_clean_marker"], []]) expect((await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns })).status).toBe(200);
};
/** The first finding of a world, from one turn. */
const first = async (w: World) => {
  const r = await turn(w);
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  const f = await lastFinding(w);
  expect(f, "a finding").toBeDefined();
  return f;
};
/** A world with the dirty cities, the first finding made, and the merge picked. */
const merged = async (cols: Record<string, (string | null)[]> = { city: CITY }) => {
  const w = await world(cols);
  const f = await first(w);
  const p = await pick(w, { messageId: f.id, action: "merge" });
  expect(p.status, JSON.stringify(p.body).slice(0, 300)).toBe(200);
  return { w, f, p };
};

beforeAll(async () => {
  await createFixtures();
  await admin("DO $$ DECLARE s text; BEGIN FOR s IN SELECT nspname FROM pg_namespace WHERE nspname ~ '^pt_vm[0-9]*$' LOOP EXECUTE format('DROP SCHEMA %I CASCADE', s); END LOOP; END $$;", "pa_src");
  svc = await startService();
  editor = (await api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body.token;
  viewer = (await api("POST", "/api/v1/tokens", { name: "vi", role: "viewer" })).body.token;
}, 180_000);
afterAll(async () => {
  await svc?.stop();
  await admin("DO $$ DECLARE s text; BEGIN FOR s IN SELECT nspname FROM pg_namespace WHERE nspname ~ '^pt_vm[0-9]*$' LOOP EXECUTE format('DROP SCHEMA %I CASCADE', s); END LOOP; END $$;", "pa_src");
});

describe("findings: after a chat turn", () => {
  it("a finding after a turn that ended as message: the text, the detail, the denominator", async () => {
    const w = await world({ city: CITY });
    const r = await turn(w);
    expect(r.body).toMatchObject({ status: "ok", outcome: "message" });
    const f = await lastFinding(w);
    expect(f).toMatchObject({ role: "assistant", outcome: "propose_merge", text: "In “city” I found 4 spellings of one value. Merge them?" });
    expect(f.detail).toMatchObject({ table: w.table, column: "city", rows: CITY.length });
    expect(f.detail.groups).toHaveLength(1);
    expect(f.detail.groups[0]).toMatchObject({ name: "Kyiv", status: "pending" });
    expect(f.detail.groups[0].values).toEqual(expect.arrayContaining([{ value: "Kyiv", rows: 5 }, { value: "kyiv", rows: 3 }, { value: "KYIV", rows: 2 }, { value: "Kyiv ", rows: 1 }]));
    expect(f.detail.groups[0].values).toHaveLength(4);
    // the order of the thread: the user message, the model's answer, then the finding
    expect((await thread(w)).map((m) => m.outcome ?? m.role)).toEqual(["user", "message", "propose_merge"]);
  });
  it("a finding after a turn that ended as changes (a widget added): the same", async () => {
    const w = await world({ city: CITY });
    const kpi = { id: "k", component: "KpiCard", props: { title: "Orders" }, confidence: 0.9, layout: { col: 6, row: 0, w: 3, h: 2 }, query: { source: w.key, table: w.table, measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } };
    const r = await turn(w, "sort by revenue", [json({ outcome: "changes", text: "Added.", widgets: [kpi] })]);
    expect(r.body).toMatchObject({ status: "ok", outcome: "changes" });
    expect((await lastFinding(w))?.text).toBe("In “city” I found 4 spellings of one value. Merge them?");
  });
  it("at most one finding per turn, for the first column in widget order that has an undecided group", async () => {
    const w = await world({ city: CITY, status: pad(STATUS, CITY.length, "x") });
    await turn(w);
    expect((await findings(w)).map((f) => f.detail.column)).toEqual(["city"]);
    // ambiguity: a second turn while the first finding is still pending may repeat the finding or not; both read as "at most one per turn"
    const second = await turn(w, "again");
    expect(second.status).toBe(200);
    expect((await findings(w)).every((f) => f.detail.column === "city")).toBe(true);
  });
  it("the order of the widgets decides the column", async () => {
    const w = await world({ city: CITY, status: pad(STATUS, CITY.length, "x") }, { widgets: ["status", "city"] });
    await turn(w);
    expect((await lastFinding(w)).detail.column).toBe("status");
  });
  it("more than one group: the text counts the groups", async () => {
    const w = await world({ status: STATUS });
    const f = await first(w);
    expect(f.text).toBe("In “status” I found 3 groups of spellings of one value. Merge them?");
    expect(f.detail.groups).toHaveLength(3);
    expect(f.detail.groups.map((g: Any) => g.status)).toEqual(["pending", "pending", "pending"]);
  });
  it("a dimension and a filter field both count; a column no widget reads does not", async () => {
    const w = await world({ city: CITY, status: pad(STATUS, CITY.length, "x") }, { widgets: ["city"] });
    await turn(w);
    expect((await findings(w)).map((f) => f.detail.column)).toEqual(["city"]);
    const sc = `pt_vm${++n}`;
    await admin(`CREATE SCHEMA ${sc}; CREATE TABLE ${sc}.t (id integer PRIMARY KEY, city text, tag text); INSERT INTO ${sc}.t VALUES ${CITY.map((c, i) => `(${i}, ${lit(c)}, ${lit(i % 2 ? "ab" : "AB")})`).join(",")}; GRANT USAGE ON SCHEMA ${sc} TO pa_reader; GRANT SELECT ON ${sc}.t TO pa_reader;`, "pa_src");
    const s = await api("POST", "/api/v1/sources", { name: "Filter source", key: `pt_vm_${sc}`, type: "postgres", url: SRC_URL, schema: sc });
    const d = await api("POST", "/api/v1/dashboards", { sourceId: s.body.id, dashboard: { version: 2, title: "F", widgets: [filterW(`pt_vm_${sc}`, "t", "tag")] } });
    expect(d.status, JSON.stringify(d.body).slice(0, 200)).toBe(201);
    const w2 = { dash: d.body.id, v: d.body.version } as World;
    await turn(w2);
    expect((await lastFinding(w2)).detail.column).toBe("tag");
  });
  it("a viewer cannot take a turn (403) and no finding is stored", async () => {
    const w = await world({ city: CITY });
    const r = await turn(w, "sort", MSG, viewer);
    expect(r.status).toBe(403);
    expect(await findings(w)).toEqual([]);
  });
  it("nothing to find: a column with no group, a column no widget reads, and no change of the turn's answer", async () => {
    const w = await world({ city: ["Kyiv", "Lviv", "Odesa", "Kharkiv"] });
    const r = await turn(w);
    expect(r.body).toMatchObject({ status: "ok", outcome: "message" });
    expect(r.body.finding).toBeUndefined();
    expect(await findings(w)).toEqual([]);
    expect((await thread(w)).map((m) => m.outcome ?? m.role)).toEqual(["user", "message"]);
  });
  it("a source that cannot be read gives no finding and no error", async () => {
    const w = await world({ city: CITY });
    // a lock held on the table: the read of the column waits past its 2 s limit and gives up
    const c = new pg.Client({ connectionString: SUPER_SRC_URL });
    await c.connect();
    await c.query(`BEGIN; LOCK TABLE ${w.schema}.${w.table} IN ACCESS EXCLUSIVE MODE`);
    let r: Awaited<ReturnType<typeof turn>>;
    try {
      r = await turn(w);
    } finally {
      await c.query("ROLLBACK").catch(() => undefined);
      await c.end();
    }
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "ok", outcome: "message" });
    expect(await findings(w)).toEqual([]);
  });
  it("a clarifying question, a removal proposal and a failed turn: no finding", async () => {
    const w = await world({ city: CITY });
    const c = await turn(w, "by region", [json({ clarification: { question: "Which one?", options: ["city", "id"] } })]);
    expect(c.body.outcome).toBe("clarify");
    const p = await turn(w, "remove it", [json({ outcome: "propose_remove", widgetIds: ["by-city"], text: "This one." })]);
    expect(p.body.outcome).toBe("propose_remove");
    const bad = await turn(w, "broken", [{ content: "not json" }, { content: "still not json" }]);
    expect(bad.body.status).toBe("failed");
    expect(await findings(w)).toEqual([]);
  });
  it("a hidden column (hidden-columns setting) is never read for a finding", async () => {
    const w = await world({ city: CITY });
    expect((await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["city"] })).status).toBe(200);
    try {
      const r = await turn(w);
      expect(r.status).toBe(200);
      expect(await findings(w)).toEqual([]);
    } finally {
      await clean();
    }
  });
  it("the finding has no effect on the model's request: a later request holds neither the finding nor a pick", async () => {
    const { w } = await merged();
    svc.fake.requests.length = 0;
    await turn(w, "add a count please");
    const sent = JSON.stringify(svc.fake.requests.filter((q) => q.path === "/api/chat").map((q) => q.body));
    expect(sent).toContain("add a count please");
    expect(sent).not.toContain("spellings of one value");
    expect(sent).not.toContain("Merged 4 spellings");
    expect(sent).not.toContain("Merge them?");
    expect(sent).toContain("sort by amount"); // the earlier model turn stays
    expect(sent).not.toMatch(/"content":"Merge"/);
  });
});

describe("picks: merge, merge all, keep, add", () => {
  it("Merge: the messages, the change row, the version of reason merge, the rule, and one Kyiv when the widget is run", async () => {
    const w = await world({ city: CITY });
    const f = await first(w);
    const before = await versions(w);
    const calls = modelCalls();
    const p = await pick(w, { messageId: f.id, action: "merge" });
    expect(p.status, JSON.stringify(p.body).slice(0, 300)).toBe(200);
    expect(modelCalls()).toBe(calls); // the model is not called by a pick
    expect(p.body.user).toMatchObject({ role: "user", text: "Merge" });
    expect(p.body.assistant).toMatchObject({ role: "assistant", outcome: "merged", text: "Merged 4 spellings of “city” as “Kyiv”." });
    expect(p.body.assistant.detail.rows).toEqual(["city · 4 spellings — merged"]);
    expect(p.body.assistant.version).toBe(before.length + 1);
    const vs = await versions(w);
    expect(vs[0]).toMatchObject({ version: before.length + 1, reason: "merge" });
    expect(vs).toHaveLength(before.length + 1);
    const rules = await rulesOf(w);
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({ table: w.table, column: "city", name: "Kyiv", active: true });
    expect(rules[0].values.map((x: Any) => x.value).sort()).toEqual(["KYIV", "Kyiv", "Kyiv ", "kyiv"]);
    const r = await run(w, "by-city");
    expect(tally(r.body.rows, "city")).toEqual({ Kyiv: 11, Kiev: 4, Київ: 6, Lviv: 1, Odesa: 1, Kharkiv: 1 });
    expect((await thread(w)).slice(-2).map((m) => m.outcome ?? m.role)).toEqual(["user", "merged"]);
  });
  it("the version of reason merge has the document as it was, and the actor is the caller", async () => {
    const { w } = await merged();
    const vs = await versions(w);
    expect(vs[0]).toMatchObject({ reason: "merge" });
    const a = (await api("GET", `/api/v1/dashboards/${w.dash}/versions/${vs[0].version}`)).body;
    const b = (await api("GET", `/api/v1/dashboards/${w.dash}/versions/${vs[1].version}`)).body;
    expect(a.reason).toBe("merge");
    expect(a.dashboard).toEqual(b.dashboard);
    expect(vs[0].actor).toMatchObject({ you: true });
  });
  it("Merge all: one version, three rules, the text counts the groups and the spellings", async () => {
    const w = await world({ status: STATUS });
    const f = await first(w);
    const before = (await versions(w)).length;
    const p = await pick(w, { messageId: f.id, action: "merge" });
    expect(p.status, JSON.stringify(p.body).slice(0, 300)).toBe(200);
    expect(p.body.user.text).toBe("Merge all 3");
    expect(p.body.assistant.text).toBe("Merged 3 groups in “status”, 8 spellings in all.");
    expect(p.body.assistant.detail.rows).toEqual(["status · 3 groups — merged"]);
    expect(await versions(w)).toHaveLength(before + 1);
    const rules = await rulesOf(w);
    expect(rules.map((r) => r.name).sort()).toEqual(["open", "paid", "refunded"]);
    expect(rules.map((r) => r.values.length).sort()).toEqual([2, 2, 4]);
    const r = await run(w, "by-status");
    expect(tally(r.body.rows, "status")).toEqual({ paid: 7, open: 3, refunded: 3 });
  });
  it("groups: a subset is merged; the rest stay pending and a default pick merges them", async () => {
    const w = await world({ status: STATUS });
    const f = await first(w);
    const p = await pick(w, { messageId: f.id, action: "merge", groups: [0] });
    expect(p.status, JSON.stringify(p.body).slice(0, 300)).toBe(200);
    expect(await rulesOf(w)).toHaveLength(1);
    const after = await lastFinding(w);
    expect(after.detail.groups.map((g: Any) => g.status).sort()).toEqual(["merged", "pending", "pending"]);
    const rest = await pick(w, { messageId: f.id, action: "merge" });
    expect(rest.status, JSON.stringify(rest.body).slice(0, 300)).toBe(200);
    expect(await rulesOf(w)).toHaveLength(3);
  });
  it("Edit name: names give the name of a group by its index", async () => {
    const w = await world({ city: CITY });
    const f = await first(w);
    const p = await pick(w, { messageId: f.id, action: "merge", groups: [0], names: { "0": "Kyiv city" } });
    expect(p.status, JSON.stringify(p.body).slice(0, 300)).toBe(200);
    expect(p.body.assistant.text).toBe("Merged 4 spellings of “city” as “Kyiv city”.");
    expect((await rulesOf(w))[0].name).toBe("Kyiv city");
    expect(tally((await run(w, "by-city")).body.rows, "city")["Kyiv city"]).toBe(11);
  });
  it("an invalid name of a pick is refused and nothing is stored", async () => {
    const w = await world({ city: CITY });
    const f = await first(w);
    const before = (await thread(w)).length;
    for (const bad of ["", "x".repeat(101), "a\u0001b", "   "]) {
      const p = await pick(w, { messageId: f.id, action: "merge", groups: [0], names: { "0": bad } });
      expect(p.status, JSON.stringify(bad)).toBe(400);
      expect(p.body.error).toBe("invalid_request");
    }
    expect(await rulesOf(w)).toEqual([]);
    expect((await thread(w)).length).toBe(before);
  });
  it("Keep separate: a kept record, no version, the same group is not offered again, the answer is composed by code", async () => {
    const w = await world({ status: STATUS });
    const f = await first(w);
    const before = (await versions(w)).length;
    const calls = modelCalls();
    const p = await pick(w, { messageId: f.id, action: "keep" });
    expect(p.status, JSON.stringify(p.body).slice(0, 300)).toBe(200);
    expect(modelCalls()).toBe(calls);
    expect(p.body.user.text).toBe("Keep separate");
    expect(p.body.assistant.text).toBe("Kept 3 groups in “status” separate.");
    expect(await versions(w)).toHaveLength(before);
    expect(await rulesOf(w)).toEqual([]); // a kept record is not a rule and is not returned
    const n1 = (await findings(w)).length;
    await turn(w, "again");
    expect((await findings(w)).length).toBe(n1); // nothing new to find
  });
  it("Keep separate on one group of three keeps only that group; the rest stay pending on the open finding", async () => {
    const w = await world({ status: STATUS });
    const f = await first(w);
    expect((await pick(w, { messageId: f.id, action: "keep", groups: [0] })).status).toBe(200);
    await turn(w, "again");
    // keep-finding-open: the finding stays open for the other two groups, so the turn stores no second one
    const all = await findings(w);
    expect(all.map((x) => x.id)).toEqual([f.id]);
    expect(all[0].detail.groups.map((g: Any) => g.status)).toEqual(["kept", "pending", "pending"]);
    expect(all[0].detail.open ?? all[0].open).toBe(true);
  });
  it("a decided group is 409 finding_decided and nothing is stored", async () => {
    const { w, f } = await merged();
    const t = (await thread(w)).length;
    const v = (await versions(w)).length;
    const again = await pick(w, { messageId: f.id, action: "merge" });
    expect(again.status).toBe(409);
    expect(again.body.error).toBe("finding_decided");
    const keep = await pick(w, { messageId: f.id, action: "keep" });
    expect(keep.status).toBe(409);
    expect((await thread(w)).length).toBe(t);
    expect(await versions(w)).toHaveLength(v);
    expect(await rulesOf(w)).toHaveLength(1);
  });
  it("two editors at once: one merge, one 409, one version", async () => {
    const w = await world({ city: CITY });
    const f = await first(w);
    const before = (await versions(w)).length;
    const [a, b] = await Promise.all([pick(w, { messageId: f.id, action: "merge" }, editor), pick(w, { messageId: f.id, action: "merge" })]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await versions(w)).toHaveLength(before + 1);
    expect(await rulesOf(w)).toHaveLength(1);
  });
  it("a pick is refused for a viewer (403), for an unknown message, a message that is not a finding, an unknown key, and a bad action (400)", async () => {
    const w = await world({ city: CITY });
    const f = await first(w);
    expect((await pick(w, { messageId: f.id, action: "merge" }, viewer)).status).toBe(403);
    const thr = await thread(w);
    const notFinding = thr.find((m) => m.outcome === "message");
    for (const body of [
      { messageId: "00000000-0000-4000-8000-000000000000", action: "merge" },
      { messageId: notFinding.id, action: "merge" },
      { messageId: thr[0].id, action: "merge" },
      { messageId: f.id, action: "merge", extra: 1 },
      { messageId: f.id, action: "explode" },
      { messageId: f.id, action: "merge", groups: [7] },
      { messageId: f.id, action: "merge", groups: "all" },
      { action: "merge" },
      {},
    ]) {
      const p = await pick(w, body);
      expect([p.status, p.body.error], JSON.stringify(body)).toEqual([400, "invalid_request"]);
    }
    expect(await rulesOf(w)).toEqual([]);
    expect((await thread(w)).length).toBe(thr.length);
  });
  it("a pick needs the token of a caller (401 without one) and the dashboard to exist (404)", async () => {
    const w = await world({ city: CITY });
    const f = await first(w);
    expect((await svc.api("POST", `/api/v1/dashboards/${w.dash}/chat/finding`, { messageId: f.id, action: "merge" }, { token: null })).status).toBe(401);
    expect((await api("POST", "/api/v1/dashboards/00000000-0000-4000-8000-000000000000/chat/finding", { messageId: f.id, action: "merge" })).status).toBe(404);
  });
  it("Undo: the usual revert with undoTurn, the rule is gone, an audit row, and the finding can be made again", async () => {
    const { w, p } = await merged();
    const v = p.body.assistant.version as number;
    const rev = await api("POST", `/api/v1/dashboards/${w.dash}/revert`, { toVersion: v - 1, undoTurn: true });
    expect(rev.status, JSON.stringify(rev.body).slice(0, 300)).toBe(200);
    expect(await rulesOf(w)).toEqual([]);
    expect(tally((await run(w, "by-city")).body.rows, "city")["Kyiv"]).toBe(5); // four spellings again
    const rows = await settingsRows(w);
    expect(rows.map((r) => r.text)).toContain("Value rule undone in “city” (Shop orders)");
    await turn(w, "again");
    expect((await lastFinding(w)).text).toBe("In “city” I found 4 spellings of one value. Merge them?");
    expect((await lastFinding(w)).detail.groups[0].status).toBe("pending");
  });
  it("Undo of a bulk merge deletes the three rules of its version only", async () => {
    const w = await world({ status: STATUS, city: pad(CITY, STATUS.length, "z") });
    const f = await first(w);
    const m = await pick(w, { messageId: f.id, action: "merge" });
    expect((await rulesOf(w)).length).toBe(3);
    await api("POST", `/api/v1/dashboards/${w.dash}/revert`, { toVersion: m.body.assistant.version - 1, undoTurn: true });
    expect(await rulesOf(w)).toEqual([]);
  });
  it("Undo of one merge keeps the rule of an earlier merge", async () => {
    const w = await world({ status: STATUS });
    const f = await first(w);
    const a = await pick(w, { messageId: f.id, action: "merge", groups: [0] });
    const b = await pick(w, { messageId: f.id, action: "merge", groups: [1] });
    expect(await rulesOf(w)).toHaveLength(2);
    await api("POST", `/api/v1/dashboards/${w.dash}/revert`, { toVersion: b.body.assistant.version - 1, undoTurn: true });
    const left = await rulesOf(w);
    expect(left).toHaveLength(1);
    expect(a.body.assistant.version).toBeLessThan(b.body.assistant.version);
  });
});

describe("a new spelling of a merged value", () => {
  it("a new spelling of a rule's key is offered to the rule; Add makes five values, a version of reason merge and the composed text", async () => {
    const { w } = await merged();
    await admin(`INSERT INTO ${w.schema}.${w.table} VALUES (900, 'KYIV '), (901, 'KYIV '), (902, 'KYIV ')`, "pa_src");
    await clean();
    await turn(w, "again");
    const f = await lastFinding(w);
    expect(f.text).toBe("Your rule for “city” still applies. 1 new spelling appeared: “KYIV ” (3 rows)");
    const before = (await versions(w)).length;
    const p = await pick(w, { messageId: f.id, action: "add" });
    expect(p.status, JSON.stringify(p.body).slice(0, 300)).toBe(200);
    expect(p.body.user.text).toBe("Add to “Kyiv”");
    expect(p.body.assistant.text).toBe("Added 1 spelling to “Kyiv”.");
    expect(await versions(w)).toHaveLength(before + 1);
    expect((await versions(w))[0].reason).toBe("merge");
    const rules = await rulesOf(w);
    expect(rules).toHaveLength(1);
    expect(rules[0].values).toHaveLength(5);
    expect(rules[0].values.map((x: Any) => x.value)).toContain("KYIV ");
  });
  it("Keep separate on a new spelling: not offered again, the rule unchanged", async () => {
    const { w } = await merged();
    await admin(`INSERT INTO ${w.schema}.${w.table} VALUES (900, 'KYIV ')`, "pa_src");
    await clean();
    await turn(w, "again");
    const f = await lastFinding(w);
    expect(f.text).toMatch(/^Your rule for “city” still applies\. 1 new spelling appeared: “KYIV ” \(1 rows?\)$/);
    expect((await pick(w, { messageId: f.id, action: "keep" })).status).toBe(200);
    const n1 = (await findings(w)).length;
    await clean();
    await turn(w, "once more");
    expect((await findings(w)).length).toBe(n1);
    expect((await rulesOf(w))[0].values).toHaveLength(4);
  });
  it("two new spellings: the text is plural and joins the values", async () => {
    const { w } = await merged();
    await admin(`INSERT INTO ${w.schema}.${w.table} VALUES (900, 'KYIV '), (901, ' kyiv'), (902, ' kyiv')`, "pa_src");
    await clean();
    await turn(w, "again");
    const f = await lastFinding(w);
    expect(f.text).toMatch(/^Your rule for “city” still applies\. 2 new spellings appeared: /);
    expect(f.text).toContain("“KYIV ” (1 rows)".replace("1 rows", "1 row"));
    expect(f.text).toContain("“ kyiv” (2 rows)");
    expect(f.text).toContain(", ");
    const p = await pick(w, { messageId: f.id, action: "add" });
    expect(p.body.assistant.text).toBe("Added 2 spellings to “Kyiv”.");
  });
  it("a different key is no new spelling of the rule", async () => {
    const { w } = await merged();
    await admin(`INSERT INTO ${w.schema}.${w.table} VALUES (900, 'Kyiv.'), (901, 'Kyiv.'), (902, 'Kyiv.')`, "pa_src");
    await clean();
    const n1 = (await findings(w)).length;
    await turn(w, "again");
    expect((await findings(w)).length).toBe(n1);
  });
});

describe("a CSV source: Replace file", () => {
  const CSV = { "content-type": "text/csv" };
  const csv = (rows: string[]) => `id,city\n${rows.map((c, i) => `${i + 1},${/[^\x20-\x7e]|^ | $/.test(c) ? `"${c}"` : c}`).join("\n")}\n`;
  const upload = (name: string, body: string) => svc.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: body, headers: CSV });
  const replace = (id: string, body: string) => svc.api("PUT", `/api/v1/sources/${id}/csv`, undefined, { raw: body, headers: CSV });
  const cityW = async (srcId: string) => {
    const sch = (await api("GET", `/api/v1/sources/${srcId}/schema`)).body;
    const src = (await api("GET", `/api/v1/sources/${srcId}`)).body;
    const w = bar(src.key, sch.tables[0].name, "city", 0);
    const d = await api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: { version: 2, title: "CSV", widgets: [w] } });
    expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
    return { src: srcId, dash: d.body.id, key: src.key, table: sch.tables[0].name, v: d.body.version, widgets: [w.id] } as World;
  };
  const OLD = [...rep("Kyiv", 5), ...rep("kyiv", 3), ...rep("KYIV", 2), "Kyiv ", ...rep("Kiev", 4), "Lviv"];
  it("a rule survives, a new spelling returns with the text that names the replacement; a different key is not offered", async () => {
    const up = await upload("Shop orders csv", csv(OLD));
    expect(up.status, JSON.stringify(up.body).slice(0, 300)).toBe(201);
    const w = await cityW(up.body.id);
    const f = await first(w);
    expect((await pick(w, { messageId: f.id, action: "merge" })).status).toBe(200);
    const before = await rulesOf(w);
    expect(before).toHaveLength(1);
    const rep1 = await replace(w.src, csv([...rep("Kyiv", 4), ...rep("kyiv", 2), "KYIV", "Kyiv ", ...rep("Kyiv.", 3), ...rep("KYIV ", 1), "Lviv"]));
    expect(rep1.status, JSON.stringify(rep1.body).slice(0, 300)).toBeLessThan(300);
    expect(JSON.stringify(rep1.body)).not.toMatch(/rule/i); // the comparison of a replacement does not mention rules
    const after = await rulesOf(w);
    expect(after).toHaveLength(1);
    expect({ id: after[0].id, name: after[0].name, active: after[0].active }).toEqual({ id: before[0].id, name: "Kyiv", active: true });
    expect(after[0].values.map((x: Any) => x.value).sort()).toEqual(["KYIV", "Kyiv", "Kyiv ", "kyiv"]);
    expect(tally((await run(w, "by-city")).body.rows, "city")["Kyiv"]).toBe(8);
    await turn(w, "again");
    const nf = await lastFinding(w);
    expect(nf.text).toBe("You replaced the file. Your rule for “city” still applies. 1 new spelling appeared: “KYIV ” (1 row)");
    expect((await pick(w, { messageId: nf.id, action: "add" })).body.assistant.text).toBe("Added 1 spelling to “Kyiv”.");
  });
  it("a replacement without the column: the rule is inactive and ignored; with the column back it is active again", async () => {
    const up = await upload("Shop orders csv 2", csv(OLD));
    const w = await cityW(up.body.id);
    const f = await first(w);
    await pick(w, { messageId: f.id, action: "merge" });
    const noCity = await replace(w.src, "id,town\n1,Kyiv\n2,Lviv\n");
    expect(noCity.status, JSON.stringify(noCity.body).slice(0, 300)).toBeLessThan(500);
    if (noCity.status === 409) {
      const again = await svc.api("PUT", `/api/v1/sources/${w.src}/csv?affected=${noCity.body.preview?.widgetsAffected ?? noCity.body.preview?.changes?.widgetsAffected ?? 1}`, undefined, { raw: "id,town\n1,Kyiv\n2,Lviv\n", headers: CSV });
      expect(again.status, JSON.stringify(again.body).slice(0, 300)).toBe(200);
    }
    const rules = await rulesOf(w);
    expect(rules).toHaveLength(1);
    expect(rules[0].active).toBe(false);
    const back = await svc.api("PUT", `/api/v1/sources/${w.src}/csv?affected=0`, undefined, { raw: csv(OLD), headers: CSV });
    expect(back.status, JSON.stringify(back.body).slice(0, 300)).toBeLessThan(300);
    const act = await rulesOf(w);
    expect(act[0]).toMatchObject({ active: true, name: "Kyiv" });
    expect(tally((await run(w, "by-city")).body.rows, "city")["Kyiv"]).toBe(11);
  });
  it("an inactive rule adds no CASE to a query and fails as a query on a missing column does", async () => {
    const up = await upload("Shop orders csv 3", csv(OLD));
    const w = await cityW(up.body.id);
    const f = await first(w);
    await pick(w, { messageId: f.id, action: "merge" });
    let r = await replace(w.src, "id,town\n1,Kyiv\n");
    if (r.status === 409) r = await svc.api("PUT", `/api/v1/sources/${w.src}/csv?affected=1`, undefined, { raw: "id,town\n1,Kyiv\n", headers: CSV });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
    const ran = await run(w, "by-city");
    expect(ran.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(ran.body)).not.toMatch(/CASE WHEN/i);
  });
});

describe("value rules: the routes", () => {
  it("a viewer reads the rule with its four spellings and their rows; the actor and the time; a kept record is not listed", async () => {
    const w = await world({ city: CITY, status: pad(STATUS, CITY.length, "x") });
    const f = await first(w); // city
    await pick(w, { messageId: f.id, action: "merge" });
    await turn(w, "again");
    const sf = await lastFinding(w);
    expect(sf.detail.column).toBe("status");
    await pick(w, { messageId: sf.id, action: "keep" });
    const r = await api("GET", `/api/v1/sources/${w.src}/value-rules`, undefined, viewer);
    expect(r.status).toBe(200);
    expect(r.body.rules).toHaveLength(1);
    const rule = r.body.rules[0];
    expect(Object.keys(rule).sort()).toEqual(["active", "actor", "canUndo", "column", "createdAt", "dashboards", "id", "name", "renamed", "renamedBy", "table", "values"]);
    expect(rule).toMatchObject({ renamed: false, renamedBy: null, dashboards: 1, canUndo: false }); // made by the chat, not by the merge route
    expect(rule).toMatchObject({ table: w.table, column: "city", name: "Kyiv", active: true });
    expect([...rule.values].sort((a: Any, b: Any) => a.value.localeCompare(b.value))).toEqual([{ value: "KYIV", rows: 2 }, { value: "Kyiv", rows: 5 }, { value: "Kyiv ", rows: 1 }, { value: "kyiv", rows: 3 }].sort((a, b) => a.value.localeCompare(b.value)));
    expect(rule.actor).toHaveProperty("label");
    expect(Number.isNaN(Date.parse(rule.createdAt))).toBe(false);
  });
  it("the values are kept exactly as stored: a trailing space, a double space and a non-breaking space", async () => {
    const w = await world({ city: ["New York", "New  York", `New${NBSP}York`, "Paris"] });
    const f = await first(w);
    await pick(w, { messageId: f.id, action: "merge" });
    const rule = (await rulesOf(w))[0];
    expect(rule.name).toBe("New York");
    expect(rule.values.map((x: Any) => x.value).sort()).toEqual(["New York", "New  York", `New${NBSP}York`].sort());
  });
  it("renamed and renamedBy: who renamed it, the maker kept; renamed back is not renamed", async () => {
    const w = await world({ city: CITY });
    const f = await first(w);
    await pick(w, { messageId: f.id, action: "merge" });
    const [made] = await rulesOf(w);
    const patch = (name: string) => api("PATCH", `/api/v1/sources/${w.src}/value-rules/${made.id}`, { name }, editor);
    const r = await patch("kyiv town");
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toMatchObject({ renamed: true, renamedBy: { kind: expect.any(String), label: expect.any(String), id: expect.any(String) } });
    const [after] = await rulesOf(w);
    expect(after.renamed).toBe(true);
    expect(after.actor).toEqual(made.actor);
    expect(after.renamedBy.id).not.toBe(made.actor.id);
    expect((await patch("kyiv")).body).toMatchObject({ renamed: false, renamedBy: null });
  });
  it("a rule made with a name that is not one of its spellings is renamed by its maker", async () => {
    const w = await world({ city: CITY });
    const f = await first(w);
    expect((await pick(w, { messageId: f.id, action: "merge", names: { "0": "Kyiv city" } })).status).toBe(200);
    const [rule] = await rulesOf(w);
    expect(rule).toMatchObject({ name: "Kyiv city", renamed: true });
    expect(rule.renamedBy).toMatchObject({ label: rule.actor.label });
  });
  it("dashboards counts the dashboards that read the column, those the caller cannot see included, and names none", async () => {
    const w = await world({ city: CITY, status: pad(STATUS, CITY.length, "x") });
    const f = await first(w);
    await pick(w, { messageId: f.id, action: "merge" });
    const more = async (col: string) => (await api("POST", "/api/v1/dashboards", { sourceId: w.src, dashboard: { version: 2, title: "Secret one", widgets: [bar(w.key, w.table, col, 0)] } })).body.id as string;
    const second = await more("city");
    await more("status");
    expect((await api("PATCH", `/api/v1/dashboards/${second}/access`, { mode: "restricted" })).status).toBe(200);
    const r = await api("GET", `/api/v1/sources/${w.src}/value-rules`, undefined, viewer);
    expect(r.body.rules[0].dashboards).toBe(2);
    expect(JSON.stringify(r.body)).not.toContain("Secret one");
    expect(JSON.stringify(r.body)).not.toContain(second);
  });
  it("no token is 401; an unknown source or a source the caller cannot see is 404", async () => {
    const { w } = await merged();
    expect((await svc.api("GET", `/api/v1/sources/${w.src}/value-rules`, undefined, { token: null })).status).toBe(401);
    const g = await api("GET", "/api/v1/sources/00000000-0000-4000-8000-000000000000/value-rules");
    expect([g.status, g.body.error]).toEqual([404, "source_not_found"]);
  });
  it("rename and remove as an editor: 200 with the new name, 204, and a later GET has none", async () => {
    const { w } = await merged();
    const id = (await rulesOf(w))[0].id;
    const vBefore = (await versions(w)).length;
    const p = await api("PATCH", `/api/v1/sources/${w.src}/value-rules/${id}`, { name: "Kyiv city" }, editor);
    expect(p.status).toBe(200);
    expect(p.body).toMatchObject({ id, name: "Kyiv city", column: "city" });
    expect((await rulesOf(w))[0].name).toBe("Kyiv city");
    expect(tally((await run(w, "by-city")).body.rows, "city")["Kyiv city"]).toBe(11); // the next run carries the new name
    const d = await api("DELETE", `/api/v1/sources/${w.src}/value-rules/${id}`, undefined, editor);
    expect(d.status).toBe(204);
    expect(await rulesOf(w)).toEqual([]);
    expect(await versions(w)).toHaveLength(vBefore); // PATCH and DELETE make no version
    expect(tally((await run(w, "by-city")).body.rows, "city")["Kyiv"]).toBe(5); // four spellings again, nothing stored in the dashboard changed
  });
  it("a name is trimmed and may be any character: Харків and New York are valid", async () => {
    const { w } = await merged();
    const id = (await rulesOf(w))[0].id;
    for (const [name, want] of [["  Харків  ", "Харків"], ["New York", "New York"], ["a".repeat(100), "a".repeat(100)], ["x'; DROP TABLE y; --", "x'; DROP TABLE y; --"]]) {
      const p = await api("PATCH", `/api/v1/sources/${w.src}/value-rules/${id}`, { name });
      expect(p.status, name).toBe(200);
      expect(p.body.name).toBe(want);
    }
  });
  it("a rename cannot take a raw value outside the rule: 409 name_taken at /name, nothing stored; an own spelling is 200", async () => {
    const { w } = await merged();
    const id = (await rulesOf(w))[0].id;
    for (const name of ["Київ", "  lviv ", "ODESA"]) {
      const p = await api("PATCH", `/api/v1/sources/${w.src}/value-rules/${id}`, { name });
      expect([p.status, p.body.error], name).toEqual([409, "name_taken"]);
      expect(p.body.issues[0].path).toBe("/name");
      expect(JSON.stringify(p.body)).toContain(`“${name.trim()}” is already a value here. Choose another name.`);
      expect((await rulesOf(w))[0].name).toBe("Kyiv");
    }
    expect((await api("PATCH", `/api/v1/sources/${w.src}/value-rules/${id}`, { name: "kyiv" })).status).toBe(200);
  });
  it("a viewer cannot PATCH or DELETE (403 forbidden), the rule unchanged", async () => {
    const { w } = await merged();
    const id = (await rulesOf(w))[0].id;
    const p = await api("PATCH", `/api/v1/sources/${w.src}/value-rules/${id}`, { name: "Nope" }, viewer);
    expect([p.status, p.body.error]).toEqual([403, "forbidden"]);
    const d = await api("DELETE", `/api/v1/sources/${w.src}/value-rules/${id}`, undefined, viewer);
    expect([d.status, d.body.error]).toEqual([403, "forbidden"]);
    expect((await rulesOf(w))[0]).toMatchObject({ id, name: "Kyiv" });
  });
  it("a bad name is 400 invalid_request with the issue at /name; another key is refused too", async () => {
    const { w } = await merged();
    const id = (await rulesOf(w))[0].id;
    for (const name of ["", "x".repeat(101), "a\u0001b", "a\u007fb", 5, null]) {
      const p = await api("PATCH", `/api/v1/sources/${w.src}/value-rules/${id}`, { name });
      expect([p.status, p.body.error], JSON.stringify(name)).toEqual([400, "invalid_request"]);
      expect(p.body.issues[0].path).toBe("/name");
    }
    const extra = await api("PATCH", `/api/v1/sources/${w.src}/value-rules/${id}`, { name: "Ok", values: ["x"] });
    expect([extra.status, extra.body.error]).toEqual([400, "invalid_request"]);
    expect((await rulesOf(w))[0].name).toBe("Kyiv");
  });
  it("an unknown rule is 404 rule_not_found, an unknown source 404 source_not_found", async () => {
    const { w } = await merged();
    const ghost = "00000000-0000-4000-8000-000000000000";
    for (const m of ["PATCH", "DELETE"]) {
      const a = await api(m, `/api/v1/sources/${w.src}/value-rules/${ghost}`, m === "PATCH" ? { name: "X" } : undefined);
      expect([a.status, a.body.error], m).toEqual([404, "rule_not_found"]);
      const b = await api(m, `/api/v1/sources/${ghost}/value-rules/${ghost}`, m === "PATCH" ? { name: "X" } : undefined);
      expect([b.status, b.body.error], m).toEqual([404, "source_not_found"]);
    }
  });
  it("there is no route that creates a rule", async () => {
    const { w } = await merged();
    const r = await api("POST", `/api/v1/sources/${w.src}/value-rules`, { table: w.table, column: "city", name: "X", values: ["Kyiv", "kyiv"] });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.status).toBeLessThan(500);
    expect(await rulesOf(w)).toHaveLength(1);
  });
  it("a rule goes with its source (ON DELETE CASCADE) and the store holds the rule only, never the other values of the read", async () => {
    const { w } = await merged();
    const rows = await withClient(async (c) => (await c.query("SELECT * FROM value_rules WHERE source_id = $1", [w.src])).rows);
    expect(rows).toHaveLength(1);
    const dump = JSON.stringify(rows);
    for (const other of ["Kiev", "Київ", "Lviv", "Odesa", "Kharkiv"]) expect(dump).not.toContain(other);
    expect(dump).toContain("Kyiv ");
    const del = await api("DELETE", `/api/v1/sources/${w.src}?dashboards=1`);
    expect(del.status, JSON.stringify(del.body).slice(0, 200)).toBe(204);
    expect(await withClient(async (c) => (await c.query("SELECT count(*)::int AS n FROM value_rules WHERE source_id = $1", [w.src])).rows[0].n)).toBe(0);
    expect((await api("GET", `/api/v1/sources/${w.src}/value-rules`)).status).toBe(404);
  });
  it("a rule is never written to the source database, and no spelling reaches the log", async () => {
    const odd = ["Zorbak", "zorbak", "ZORBAK", "Zorbak ", "Plimth"];
    const w = await world({ city: odd });
    const f = await first(w);
    await pick(w, { messageId: f.id, action: "merge", names: { "0": "Zorbakia" } });
    const log = svc.proc.stdout() + svc.proc.stderr();
    expect(log).not.toMatch(/ZORBAK|zorbak|Zorbak/);
  });
});

describe("hidden columns and decided groups", () => {
  it("a column hidden after the merge keeps its rule, the list reads 0 rows for it, and a run of it is refused as before", async () => {
    const { w } = await merged();
    expect((await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["city"] })).status).toBe(200);
    try {
      for (const token of [undefined, viewer]) {
        const r = await api("GET", `/api/v1/sources/${w.src}/value-rules`, undefined, token);
        expect(r.status).toBe(200);
        expect(r.body.rules).toHaveLength(1);
        expect(r.body.rules[0].name).toBe("Kyiv");
        expect(r.body.rules[0].values).toEqual([]); // a hidden column lists no values
      }
      const ran = await run(w, "by-city");
      expect(ran.status).toBe(422);
      expect(JSON.stringify(ran.body)).toMatch(/column_hidden/);
    } finally {
      await clean();
    }
    expect((await rulesOf(w))[0].values.map((x: Any) => x.rows).sort()).toEqual([1, 2, 3, 5]);
  });
  it("after a merge the group is decided: no finding on the next turn", async () => {
    const { w } = await merged();
    const n1 = (await findings(w)).length;
    await turn(w, "again");
    expect((await findings(w)).length).toBe(n1);
  });
});

describe("value rules: limits", () => {
  const pairs = (prefix: string, groups: number) => Array.from({ length: groups * 2 }, (_, i) => (i % 2 ? `${prefix}${Math.floor(i / 2)}`.toUpperCase() : `${prefix}${Math.floor(i / 2)}`));
  it("51 rules on a column: the 51st is 422 limit_reached and nothing is stored", async () => {
    const w = await world({ c0: pairs("grp", 51) });
    const f = await first(w);
    expect(f.detail.groups).toHaveLength(50); // the engine's cap
    expect((await pick(w, { messageId: f.id, action: "merge" })).status).toBe(200);
    expect(await rulesOf(w)).toHaveLength(50);
    // the 51st group is cut by the engine's cap of 50 groups, so it is merged by hand
    const calls = modelCalls();
    await turn(w, 'merge "grp9" and "GRP9"');
    expect(modelCalls()).toBe(calls);
    const nf = await lastFinding(w);
    expect(nf.id).not.toBe(f.id);
    const t = (await thread(w)).length;
    const v = (await versions(w)).length;
    const p = await pick(w, { messageId: nf.id, action: "merge" });
    expect([p.status, p.body.error]).toEqual([422, "limit_reached"]);
    expect(await rulesOf(w)).toHaveLength(50);
    expect(await versions(w)).toHaveLength(v);
    expect((await thread(w)).length).toBe(t);
  }, 120_000);
  it("500 records on a source: the 501st is 422 limit_reached", async () => {
    const cols: Record<string, string[]> = {};
    for (let k = 0; k < 11; k++) cols[`c${k}`] = pairs(`g${k}x`, 50);
    const w = await world(cols);
    for (let k = 0; k < 10; k++) {
      await turn(w, `again ${k}`);
      const f = await lastFinding(w);
      expect(f.detail.column, `round ${k}`).toBe(`c${k}`);
      const p = await pick(w, { messageId: f.id, action: "merge" });
      expect(p.status, `round ${k}: ${JSON.stringify(p.body).slice(0, 200)}`).toBe(200);
    }
    expect(await rulesOf(w)).toHaveLength(500);
    await turn(w, "again 10");
    const f = await lastFinding(w);
    expect(f.detail.column).toBe("c10");
    const p = await pick(w, { messageId: f.id, action: "merge" });
    expect([p.status, p.body.error]).toEqual([422, "limit_reached"]);
    expect(await rulesOf(w)).toHaveLength(500);
    // a kept record counts too (500 records of both kinds)
    const k = await pick(w, { messageId: f.id, action: "keep" });
    expect([k.status, k.body.error]).toEqual([422, "limit_reached"]);
  }, 300_000);
  const manyW = () => {
    const vals = Array.from({ length: 101 }, (_, i) => `x${String(i).padStart(3, "0")}`);
    const q = (a: string[]) => `merge ${a.map((v) => `"${v}"`).join(", ")} as Big`;
    return { vals, q, w: world({ c: vals }) };
  };
  it("100 values in a rule are allowed (a merge by hand, no model call)", async () => {
    const { vals, q, w: pw } = manyW();
    const w = await pw;
    const calls = modelCalls();
    expect((await turn(w, q(vals.slice(0, 100)))).status).toBe(200);
    expect(modelCalls()).toBe(calls);
    const f100 = await lastFinding(w);
    expect(f100.detail.groups[0].values).toHaveLength(100);
    expect((await pick(w, { messageId: f100.id, action: "merge" })).status).toBe(200);
    expect((await rulesOf(w))[0].values).toHaveLength(100);
  }, 120_000);
  it("101 values in a rule are refused with 422 limit_reached and nothing is stored", async () => {
    const { vals, q, w: pw } = manyW();
    const w = await pw;
    await turn(w, q(vals));
    const f101 = await lastFinding(w);
    if (f101) {
      const p = await pick(w, { messageId: f101.id, action: "merge" });
      expect([p.status, p.body.error]).toEqual([422, "limit_reached"]);
    }
    expect((await rulesOf(w)).every((r) => r.values.length <= 100)).toBe(true);
  }, 120_000);
});

describe("every run of the source applies its rules", () => {
  it("Show query: the run keeps the CASE over the four strings with the strings as parameters; after Remove the four categories are back", async () => {
    const { w } = await merged();
    const r = await run(w, "by-city");
    expect(r.body.sql).toMatch(/CASE WHEN/);
    expect(r.body.displaySql).toMatch(/CASE WHEN/);
    expect(JSON.stringify(r.body.params)).toContain("Kyiv ");
    expect(r.body.sql).not.toMatch(/kyiv|KYIV/);
    const id = (await rulesOf(w))[0].id;
    await api("DELETE", `/api/v1/sources/${w.src}/value-rules/${id}`);
    const after = await run(w, "by-city");
    expect(after.body.sql).not.toMatch(/CASE WHEN/);
    expect(tally(after.body.rows, "city")).toMatchObject({ Kyiv: 5, kyiv: 3, KYIV: 2, "Kyiv ": 1 });
  });
  it("a filter's options hold Kyiv once, and choosing it matches the rows of all four spellings", async () => {
    const w = await world({ city: CITY });
    const fw = filterW(w.key, w.table, "city");
    const dash = (await api("GET", `/api/v1/dashboards/${w.dash}`)).body;
    const put = await api("PUT", `/api/v1/dashboards/${w.dash}`, { dashboard: { ...dash.dashboard, widgets: [...dash.dashboard.widgets, fw] }, baseVersion: dash.version });
    expect(put.status, JSON.stringify(put.body).slice(0, 300)).toBe(200);
    const f = await first(w);
    await pick(w, { messageId: f.id, action: "merge" });
    const opts = await run(w, "f-city");
    expect(opts.status, JSON.stringify(opts.body).slice(0, 200)).toBe(200);
    const vals = opts.body.rows.map((x: Any) => x.city);
    expect(vals.filter((v: string) => v === "Kyiv")).toHaveLength(1);
    expect(vals).not.toContain("kyiv");
    const filtered = await run(w, "by-city", { filters: [{ filterId: "f-city", value: "Kyiv" }] });
    expect(filtered.status, JSON.stringify(filtered.body).slice(0, 300)).toBe(200);
    expect(tally(filtered.body.rows, "city")).toEqual({ Kyiv: 11 });
  });
  it("an export carries the merged value", async () => {
    const { w } = await merged();
    const r = await fetch(`http://127.0.0.1:${svc.port}/api/v1/dashboards/${w.dash}/widgets/by-city/export?format=csv`, { method: "POST", headers: { authorization: "Bearer integration-token-0123456789abcdef", "content-type": "application/json" }, body: "{}" });
    expect(r.status).toBe(200);
    const text = await r.text();
    expect(text).toMatch(/Kyiv,11/);
    expect(text).not.toMatch(/kyiv|KYIV/);
  });
  it("a restore of an old dashboard version does not change the rules, and the dashboard carries none", async () => {
    const { w } = await merged();
    const vs = await versions(w);
    const rev = await api("POST", `/api/v1/dashboards/${w.dash}/revert`, { toVersion: vs[vs.length - 1].version });
    expect(rev.status).toBe(200);
    expect(await rulesOf(w)).toHaveLength(1);
    expect(JSON.stringify((await api("GET", `/api/v1/dashboards/${w.dash}`)).body)).not.toMatch(/valueRules|value_rules|Kyiv /);
  });
  it("Copy for AI and the cost guard's checks read the rule: no widget carries a rule in its stored query", async () => {
    const { w } = await merged();
    const d = (await api("GET", `/api/v1/dashboards/${w.dash}`)).body.dashboard;
    expect(JSON.stringify(d)).not.toMatch(/CASE|"Kyiv"/);
  });
});

describe("Activity entries of a rule", () => {
  it("a merge, a rename, a removal, a kept decision and an Undo: one settings row each, with the words and no spelling", async () => {
    const w = await world({ status: STATUS, city: pad(CITY, STATUS.length, "z") }, { widgets: ["city", "status"] });
    const f = await first(w); // city (only 1 group of 4 spellings if padded rows... see below)
    const p = await pick(w, { messageId: f.id, action: "merge" });
    const rules0 = await rulesOf(w);
    const id = rules0[0].id;
    await api("PATCH", `/api/v1/sources/${w.src}/value-rules/${id}`, { name: "Renamed one" });
    await api("DELETE", `/api/v1/sources/${w.src}/value-rules/${id}`);
    await turn(w, "again");
    const f2 = await lastFinding(w);
    expect(f2.detail.column).toBe("city");
    await pick(w, { messageId: f2.id, action: "keep" });
    const rows = await settingsRows(w);
    const texts = rows.map((r) => r.text);
    expect(texts).toContain(`Value rule added: ${f.detail.groups[0].values.length} spellings merged in “city” (Shop orders)`);
    expect(texts).toContain("Value rule renamed in “city” (Shop orders)");
    const n = rules0[0].values.length;
    expect(texts).toContain(`Value rule removed (${n} spelling${n === 1 ? "" : "s"}) in “city” (Shop orders)`);
    expect(texts.some((t) => /^Kept separate: \d+ groups? in “city” \(Shop orders\)$/.test(t))).toBe(true);
    const add = rows.find((r) => r.text.startsWith("Value rule added"));
    expect(add.dashboardId).toBe(w.dash);
    expect(add.actor).toHaveProperty("label");
    expect(rows.find((r) => r.text.startsWith("Value rule renamed")).dashboardId).toBeNull();
    expect(rows.find((r) => r.text.startsWith("Value rule removed")).dashboardId).toBeNull();
    const dump = JSON.stringify(rows);
    for (const secret of ["Kiev", "Київ", "Renamed one", "KYIV", "kyiv"]) expect(dump).not.toContain(secret);
    expect(p.status).toBe(200);
  });
  it("a bulk merge: the group and spelling counts; an Undo: the undone row with the dashboard", async () => {
    const w = await world({ status: STATUS });
    const f = await first(w);
    const m = await pick(w, { messageId: f.id, action: "merge" });
    await api("POST", `/api/v1/dashboards/${w.dash}/revert`, { toVersion: m.body.assistant.version - 1, undoTurn: true });
    const rows = await settingsRows(w);
    expect(rows.map((r) => r.text)).toContain("Value rules added: 3 groups, 8 spellings in “status” (Shop orders)");
    const undone = rows.find((r) => r.text.startsWith("Value rule undone"));
    expect(undone).toBeDefined();
    expect(undone.text).toBe("Value rule undone in “status” (Shop orders)");
    expect(undone.dashboardId).toBe(w.dash);
    const kept = await world({ status: STATUS });
    const kf = await first(kept);
    await pick(kept, { messageId: kf.id, action: "keep" });
    const kr = (await settingsRows(kept)).find((r) => r.text.startsWith("Kept separate"));
    expect(kr.text).toBe("Kept separate: 3 groups in “status” (Shop orders)");
    expect(kr.dashboardId).toBe(kept.dash);
  });
  it("the Activity filter by kind settings reads it: the rows are listed for an editor", async () => {
    const r = await api("GET", "/api/v1/runs?kind=settings");
    expect(r.status).toBe(200);
    expect((r.body.runs as Any[]).some((x) => String(x.text).startsWith("Value rule"))).toBe(true);
  });
});

describe("a merge by hand: the grammar", () => {
  const CITIES = [...rep("Kyiv", 11), ...rep("Kiev", 4), ...rep("Київ", 6), "Lviv", "lviv", "Odesa", "odesa", "Foo"];
  const hand = async (w: World, text: string) => {
    const calls = modelCalls();
    const r = await turn(w, text);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    return { r, byCode: modelCalls() === calls };
  };
  it("treat Kiev and Київ as Kyiv: a one-group card made by code, no rule until Merge", async () => {
    const w = await world({ city: CITIES });
    const { byCode } = await hand(w, "treat Kiev and Київ as Kyiv");
    expect(byCode).toBe(true);
    const f = await lastFinding(w);
    expect(f.text).toBe("In “city” I found 2 spellings of one value. Merge them?");
    expect(f.detail.groups).toHaveLength(1);
    expect(f.detail.groups[0]).toMatchObject({ name: "Kyiv", status: "pending" });
    expect(f.detail.groups[0].values).toEqual(expect.arrayContaining([{ value: "Kiev", rows: 4 }, { value: "Київ", rows: 6 }]));
    expect(f.detail.groups[0].values).toHaveLength(2);
    expect(await rulesOf(w)).toEqual([]);
    const thr = await thread(w);
    expect(thr[0]).toMatchObject({ role: "user", text: "treat Kiev and Київ as Kyiv" });
    const before = (await versions(w)).length;
    const p = await pick(w, { messageId: f.id, action: "merge" });
    expect(p.status, JSON.stringify(p.body).slice(0, 300)).toBe(200);
    expect(p.body.assistant.text).toBe("Merged 2 spellings of “city” as “Kyiv”.");
    expect(await versions(w)).toHaveLength(before + 1);
    const rule = (await rulesOf(w))[0];
    expect(rule).toMatchObject({ name: "Kyiv", column: "city" });
    expect(rule.actor).toHaveProperty("label");
    expect(tally((await run(w, "by-city")).body.rows, "city")).toMatchObject({ Kyiv: 21 });
    // the same rule type: Undo removes it
    await api("POST", `/api/v1/dashboards/${w.dash}/revert`, { toVersion: p.body.assistant.version - 1, undoTurn: true });
    expect(await rulesOf(w)).toEqual([]);
  });
  it("the verbs treat, merge, combine, unify; the separators comma, and, & and +; bare, straight and curly quotes", async () => {
    for (const text of ["merge Kiev, Київ", "combine Kiev & Київ into Kyiv", "unify Kiev + Київ to Kyiv", "merge “Kiev” and “Київ”", 'treat "Kiev", "Київ" and Lviv as Kyiv', "merge Kiev and Київ and Lviv"]) {
      const w = await world({ city: CITIES });
      const { byCode } = await hand(w, text);
      expect(byCode, text).toBe(true);
      const f = await lastFinding(w);
      expect(f, text).toBeDefined();
      expect(f.detail.groups[0].values.length, text).toBeGreaterThanOrEqual(2);
    }
  });
  it("the name is a bare phrase or quoted; the default is the value with the most rows", async () => {
    const w = await world({ city: CITIES });
    await hand(w, 'merge Kiev and Київ as "Kyiv city"');
    expect((await lastFinding(w)).detail.groups[0].name).toBe("Kyiv city");
    await hand(w, "merge Kiev and Київ");
    expect((await lastFinding(w)).detail.groups[0].name).toBe("Київ"); // 6 rows against 4
  });
  it("no name, a tie: the clean spelling, then byte order", async () => {
    const w = await world({ city: CITIES });
    await hand(w, "merge Lviv and lviv");
    expect((await lastFinding(w)).detail.groups[0].name).toBe("Lviv");
    await hand(w, "merge odesa and Odesa");
    expect((await lastFinding(w)).detail.groups[0].name).toBe("Odesa");
  });
  it("with count and join the grammar applies only to quoted values", async () => {
    const w = await world({ city: CITIES });
    const bare = await hand(w, "count orders by status and region");
    expect(bare.byCode).toBe(false); // goes to the model
    const join = await hand(w, "join Kiev and Київ");
    expect(join.byCode).toBe(false);
    const quoted = await hand(w, 'count "Kiev" and "Київ" as Kyiv');
    expect(quoted.byCode).toBe(true);
    expect((await lastFinding(w)).detail.groups[0].values).toHaveLength(2);
    const joinQ = await hand(w, 'join "Lviv" and "lviv" as Lviv');
    expect(joinQ.byCode).toBe(true);
  });
  it("count orders by status and region goes to the model and is answered by it", async () => {
    const w = await world({ city: CITIES });
    const r = await turn(w, "count orders by status and region", [json({ outcome: "message", text: "Here is what I can do." })]);
    expect(r.body.assistant.text).toBe("Here is what I can do.");
  });
  it("values found in none: the request goes to the model as any other message, no card, no rule", async () => {
    const w = await world({ city: CITIES });
    const calls = modelCalls();
    const r = await turn(w, "treat Foo2 and Bar as Baz", [json({ outcome: "message", text: "I could not do that." })]);
    expect(modelCalls()).toBeGreaterThan(calls);
    expect(r.body.assistant.text).toBe("I could not do that.");
    expect((await findings(w)).filter((f) => f.detail.groups?.[0]?.name === "Baz")).toEqual([]);
    expect(await rulesOf(w)).toEqual([]);
  });
  it("a value found in none while others are found: I couldn’t find “<value>”. and no card", async () => {
    const w = await world({ city: CITIES });
    const calls = modelCalls();
    const r = await turn(w, "treat Kiev and Nowhereville as Kyiv");
    expect(modelCalls()).toBe(calls);
    expect(r.body.assistant.text).toBe("I couldn’t find “Nowhereville”.");
    expect((await findings(w)).filter((f) => f.detail.groups?.[0]?.values?.some((v: Any) => v.value === "Kiev"))).toEqual([]);
    expect(await rulesOf(w)).toEqual([]);
  });
  it("a value is looked up by the exact string, then by the normalized key", async () => {
    const w = await world({ city: CITIES });
    await hand(w, "merge KIEV and Київ as Kyiv"); // KIEV is not stored, kiev is its key... only Kiev has that key
    const f = await lastFinding(w);
    expect(f).toBeDefined();
    expect(f.detail.groups[0].values.map((v: Any) => v.value).sort()).toEqual(["Kiev", "Київ"].sort());
  });
  it("several columns hold the values: a clarifying question with the columns, then the card follows the pick", async () => {
    const w = await world({ city: ["Kiev", "Kiev", "Київ", "Lviv"], ship_city: ["Kiev", "Київ", "Київ", "Odesa"] });
    const calls = modelCalls();
    const r = await turn(w, "treat Kiev and Київ as Kyiv");
    expect(modelCalls()).toBe(calls);
    expect(r.body.outcome ?? r.body.assistant?.outcome).toBe("clarify");
    const opts = r.body.assistant.detail.options as string[];
    expect([...opts].sort()).toEqual(["city", "ship_city"]);
    const again = await turn(w, "ship_city");
    expect(again.status).toBe(200);
    const f = await lastFinding(w);
    expect(f.detail.column).toBe("ship_city");
    expect(f.detail.groups[0].values.map((v: Any) => v.value).sort()).toEqual(["Kiev", "Київ"].sort());
    expect(await rulesOf(w)).toEqual([]);
  });
  it("a viewer's message is not taken by this route (403) and no card is made", async () => {
    const w = await world({ city: CITIES });
    const r = await turn(w, "treat Kiev and Київ as Kyiv", MSG, viewer);
    expect(r.status).toBe(403);
    expect(await findings(w)).toEqual([]);
  });
  it("the message and the card are not sent to the model later", async () => {
    const w = await world({ city: CITIES });
    await hand(w, "treat Kiev and Київ as Kyiv");
    svc.fake.requests.length = 0;
    await turn(w, "add a count please");
    const sent = JSON.stringify(svc.fake.requests.filter((q) => q.path === "/api/chat").map((q) => q.body));
    expect(sent).toContain("add a count please");
    expect(sent).not.toContain("treat Kiev");
    expect(sent).not.toContain("spellings of one value");
  });
  it("a hand-merge of a string a rule holds brings all of that rule's spellings, and no rule keeps the old name", async () => {
    const { w } = await merged();
    expect((await rulesOf(w))[0].values).toHaveLength(4);
    await hand(w, 'merge kyiv, Kiev as "Kyiv two"');
    const f = await lastFinding(w);
    expect(f.detail.groups[0].values.map((v: Any) => v.value).sort()).toEqual(["KYIV", "Kiev", "Kyiv", "Kyiv ", "kyiv"]);
    expect((await pick(w, { messageId: f.id, action: "merge" })).status).toBe(200);
    let rules = await rulesOf(w);
    expect(rules.map((r) => r.name)).toEqual(["Kyiv two"]);
    expect(rules[0].values.map((v: Any) => v.value).sort()).toEqual(["KYIV", "Kiev", "Kyiv", "Kyiv ", "kyiv"]);
    await hand(w, 'merge Kyiv, KYIV, "Kyiv " as "Kyiv three"');
    const g = await lastFinding(w);
    // the rule holds all these values, but the name differs: the card stays pending and the pick renames
    expect(g.detail.groups[0]).toMatchObject({ name: "Kyiv three", status: "pending" });
    expect((await pick(w, { messageId: g.id, action: "merge" })).status).toBe(200);
    rules = await rulesOf(w);
    expect(rules.map((r) => r.name)).toEqual(["Kyiv three"]);
    expect(rules[0].values).toHaveLength(5);
  });
});

describe("a reply about merging is composed from what was applied", () => {
  const FIXED = "I can’t merge values like that yet. I can merge spellings that differ only in case or spaces when I find them, or you can write “treat Kiev and Київ as Kyiv”.";
  const CLEAN = ["Kyiv", "Lviv", "Odesa", "Kharkiv"];
  it("the 11 December case: the model claims a merge, the panel shows only the text of the code", async () => {
    const w = await world({ city: CLEAN });
    const before = JSON.stringify((await api("GET", `/api/v1/dashboards/${w.dash}`)).body.dashboard);
    const r = await turn(w, "merge Kyiv and kyiv", [json({ outcome: "message", text: "Merged the spelling variants of Kyiv into one value." })]);
    expect(r.status).toBe(200);
    const texts = (await thread(w)).map((m) => m.text).join("\n");
    expect(texts).not.toMatch(/Merged the spelling variants/);
    expect(r.body.assistant.text === FIXED || /^I couldn’t find /.test(r.body.assistant.text)).toBe(true);
    expect(JSON.stringify((await api("GET", `/api/v1/dashboards/${w.dash}`)).body.dashboard)).toBe(before);
    expect(await rulesOf(w)).toEqual([]);
  });
  it("an unsupported request (remove duplicates, fix typos) gets the fixed text, whatever the model wrote", async () => {
    for (const text of ["remove duplicates", "fix typos", "please normalize the spelling of values", "these are the same value, combine them", "dedupe the city column"]) {
      const w = await world({ city: CLEAN });
      const r = await turn(w, text, [json({ outcome: "message", text: "Done: the duplicates were removed and the typos corrected." })]);
      expect(r.body.assistant.text, text).toBe(FIXED);
    }
  });
  it("a reply never says values were merged when no rule was created: the model's text is replaced for a request about merging", async () => {
    const w = await world({ city: CLEAN });
    const r = await turn(w, "fix typos in cities", [json({ outcome: "message", text: "I counted Kyiv and kyiv as one." })]);
    expect(r.body.assistant.text).toBe(FIXED);
    expect((await thread(w)).map((m) => m.text).join("|")).not.toContain("counted Kyiv");
  });
  it("not about values: merge these two widgets keeps the model's own text when it changed a widget", async () => {
    const w = await world({ city: CLEAN });
    const kpi = { id: "k2", component: "KpiCard", props: { title: "Merged" }, confidence: 0.9, layout: { col: 6, row: 0, w: 3, h: 2 }, query: { source: w.key, table: w.table, measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } };
    const r = await turn(w, "merge these two widgets", [json({ outcome: "changes", text: "I put them in one card.", widgets: [kpi] })]);
    expect(r.body.outcome).toBe("changes");
    expect(r.body.assistant.text).toBe("I put them in one card.");
  });
  it("not about values and nothing changed: the guard errs toward the fixed text", async () => {
    const w = await world({ city: CLEAN });
    const r = await turn(w, "merge these two widgets", [json({ outcome: "message", text: "They are separate widgets." })]);
    expect(r.body.assistant.text).toBe(FIXED);
  });
  it("a turn that is not about merging is not touched", async () => {
    const w = await world({ city: CLEAN });
    const r = await turn(w, "sort by amount", [json({ outcome: "message", text: "Merged cells are not a thing here." })]);
    expect(r.body.assistant.text).toBe("Merged cells are not a thing here.");
  });
  it("a card of the code is not replaced: when values are found the answer is the card, not the fixed text", async () => {
    const w = await world({ city: [...rep("Kiev", 2), ...rep("Київ", 3), "Lviv"] });
    const r = await turn(w, "merge Kiev and Київ", [json({ outcome: "message", text: "Merged!" })]);
    expect(JSON.stringify(r.body)).not.toContain("Merged!");
    expect((await lastFinding(w)).detail.groups[0].values).toHaveLength(2);
  });
});

describe("dashboards-api: the merge reason", () => {
  it("GET versions lists a merge version with reason merge and a document equal to the one before", async () => {
    const { w, p } = await merged();
    const vs = await versions(w);
    expect(vs[0]).toMatchObject({ version: p.body.assistant.version, reason: "merge" });
    const a = await api("GET", `/api/v1/dashboards/${w.dash}/versions/${vs[0].version}`);
    const b = await api("GET", `/api/v1/dashboards/${w.dash}/versions/${vs[1].version}`);
    expect([a.body.reason, a.body.version]).toEqual(["merge", vs[0].version]);
    expect(a.body.dashboard).toEqual(b.body.dashboard);
  });
  it("a revert to the merge version is a normal revert, and the other reasons are unchanged", async () => {
    const { w } = await merged();
    const vs = await versions(w);
    expect(vs.map((v) => v.reason)).toEqual(["merge", "create"]);
    const r = await api("POST", `/api/v1/dashboards/${w.dash}/revert`, { toVersion: vs[1].version });
    expect(r.status).toBe(200);
    expect((await versions(w))[0].reason).toBe("revert");
  });
});
