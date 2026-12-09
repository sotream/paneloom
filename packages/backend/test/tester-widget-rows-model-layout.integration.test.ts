import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box API tests of change widget-rows (#922): the layout of a version saved from a model answer. Written from the delta specs
 * generation-api "A version saved from a model answer has no empty row", layout-rules "A layout from the model" and "A widget added
 * or changed later", chat-panel "One conversation builds and edits", dashboard-validation "Model answers are checked without
 * positions". The model is the harness's scripted fake (no billed call).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let sourceId = "";
let n = 0;

beforeAll(async () => {
  await createFixtures();
  s = await startService();
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  sourceId = src.body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

type L = { col: number; row: number; w: number; h: number };
const Q = (o: Record<string, unknown> = {}) => ({ source: "crm", table: "leads", measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const COUNT = { agg: "count", alias: "n" };
const kpi = (id: string, l: L) => ({ id, component: "KpiCard", props: { title: id }, confidence: 0.9, layout: l, query: Q({ measures: [COUNT], limit: 1 }) });
const bar = (id: string, l: L) => ({ id, component: "BarChart", props: { title: id }, confidence: 0.9, layout: l, query: Q({ measures: [COUNT], dimensions: [{ field: "stage", alias: "stage" }], limit: 20 }) });
const line = (id: string, l: L, query: Record<string, unknown> = {}) => ({
  id, component: "LineChart", props: { title: id }, confidence: 0.9, layout: l,
  query: Q({ measures: [COUNT], dimensions: [{ field: "created_at", bucket: "month", alias: "m" }], limit: 120, ...query }),
});
const [, , , tableBase] = D.widgets as Any[];
const table = (id: string, l: L) => ({ ...tableBase, id, props: { ...tableBase.props, title: id }, layout: l });
const filter = (id: string, l: L) => ({ id, component: "Filter", props: { label: id, control: "select" }, confidence: 0.9, layout: l, query: Q({ dimensions: [{ field: "stage", alias: "stage" }] }) });

const doc = (widgets: Any[]) => ({ ...D, title: `Rows ${++n}`, widgets });
const newDash = async (widgets: Any[]) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc(widgets) });
  expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBe(201);
  return r.body as { id: string; version: number };
};
const latest = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body;
const lay = (d: Any): Any => Object.fromEntries(d.dashboard.widgets.map((w: Any) => [w.id, w.layout]));
const get = async (id: string, w: string) => (await latest(id)).dashboard.widgets.find((x: Any) => x.id === w);
const chat = (id: string, body: Record<string, unknown>) => s.api("POST", `/api/v1/dashboards/${id}/chat`, body);
const changes = (widgets: Any[]) => json({ outcome: "changes", text: "Done.", widgets });
const ok = (r: Any) => expect(r.body.status, JSON.stringify(r.body).slice(0, 500)).toBe("ok");
/** Chat turn on a dashboard at its current version; the model answers `widgets`. */
async function turn(id: string, widgets: Any[]) {
  s.script([changes(widgets)]);
  const r = await chat(id, { message: "change it", baseVersion: (await latest(id)).version });
  ok(r);
  return r;
}
/** No empty row: the sorted distinct `row` starts of the widgets (other than Filter) follow one another with no space. */
function noEmptyRow(d: Any) {
  const ws = d.dashboard.widgets.filter((w: Any) => w.component !== "Filter") as { layout: L }[];
  const starts = [...new Set(ws.map((w) => w.layout.row))].sort((a, b) => a - b);
  let next = 0;
  for (const r of starts) {
    expect(r, JSON.stringify(starts)).toBe(next);
    next = r + Math.max(...ws.filter((w) => w.layout.row === r).map((w) => w.layout.h));
  }
}
const DEFAULT_H = { KpiCard: 2, LineChart: 4, BarChart: 4, DataTable: 5 } as Record<string, number>;

describe("modelLayout: POST /api/v1/generate", () => {
  const generate = async (widgets: Any[]) => {
    s.script([json(doc(widgets))]);
    const r = await s.api("POST", "/api/v1/generate", { sourceId, request: "a dashboard" });
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
    const st = await latest(r.body.dashboardId);
    expect(r.body.dashboard, "the response is the stored document").toEqual(st.dashboard);
    return st;
  };

  it("a KPI card beside a bar chart is split into its own row: KPI 12x2, bar 12x4, table 12x5", async () => {
    const st = await generate([kpi("k", { col: 0, row: 0, w: 3, h: 2 }), bar("b", { col: 3, row: 0, w: 9, h: 4 }), table("t", { col: 0, row: 4, w: 12, h: 5 })]);
    expect(lay(st)).toEqual({ k: { col: 0, row: 0, w: 12, h: 2 }, b: { col: 0, row: 2, w: 12, h: 4 }, t: { col: 0, row: 6, w: 12, h: 5 } });
  });

  it("a line chart with three measures beside a bar chart is alone in its row, the bar chart in the next", async () => {
    const busy = line("busy", { col: 0, row: 0, w: 6, h: 4 }, { measures: [COUNT, { agg: "sum", field: "amount", alias: "s" }, { agg: "avg", field: "amount", alias: "a" }] });
    const st = await generate([busy, bar("b", { col: 6, row: 0, w: 6, h: 4 })]);
    expect(lay(st)).toEqual({ busy: { col: 0, row: 0, w: 12, h: 4 }, b: { col: 0, row: 4, w: 12, h: 4 } });
  });

  it("a day bucket over 2026-01-01..2026-06-30 (181 points) is alone; a month bucket stays beside the bar chart", async () => {
    const between = [{ field: "created_at", op: "between", value: ["2026-01-01", "2026-06-30"] }];
    const day = (bucket: string) => line("l", { col: 0, row: 0, w: 6, h: 4 }, { dimensions: [{ field: "created_at", bucket, alias: "d" }], filters: between, limit: 200 });
    const long = await generate([day("day"), bar("b", { col: 6, row: 0, w: 6, h: 4 })]);
    expect(lay(long)).toEqual({ l: { col: 0, row: 0, w: 12, h: 4 }, b: { col: 0, row: 4, w: 12, h: 4 } });
    const short = await generate([day("month"), bar("b", { col: 6, row: 0, w: 6, h: 4 })]);
    expect(lay(short)).toEqual({ l: { col: 0, row: 0, w: 6, h: 4 }, b: { col: 6, row: 0, w: 6, h: 4 } });
  });

  it("a bucket without a between filter has unknown points: the line chart is not moved", async () => {
    const st = await generate([line("l", { col: 0, row: 0, w: 6, h: 4 }, { dimensions: [{ field: "created_at", bucket: "day", alias: "d" }] }), bar("b", { col: 6, row: 0, w: 6, h: 4 })]);
    expect(lay(st)).toEqual({ l: { col: 0, row: 0, w: 6, h: 4 }, b: { col: 6, row: 0, w: 6, h: 4 } });
  });

  it("empty rows 2-3, a KPI card w 5 and a chart h 7 give no empty row and only default sizes", async () => {
    const st = await generate([kpi("k", { col: 0, row: 0, w: 5, h: 2 }), bar("b", { col: 0, row: 1, w: 12, h: 7 }), table("t", { col: 0, row: 4, w: 12, h: 5 })]);
    noEmptyRow(st);
    for (const w of st.dashboard.widgets) {
      expect(w.layout.h, w.id).toBe(DEFAULT_H[w.component]);
      expect(w.layout.w, w.id).toBe(12);
    }
    expect(st.dashboard.widgets.map((w: Any) => w.id)).toEqual(["k", "b", "t"]);
  });

  it("generate: widgets at rows 0 and 3 with nothing between: the second row follows the first", async () => {
    const st = await generate([kpi("a", { col: 0, row: 0, w: 3, h: 2 }), kpi("b", { col: 3, row: 3, w: 3, h: 2 })]);
    noEmptyRow(st);
    expect(lay(st).a.row).toBe(0);
    expect(lay(st).b.row).toBe(2);
  });
});

describe("modelLayout: the first chat turn on a dashboard with no widget", () => {
  const first = async (widgets: Any[]) => {
    const d = await newDash([]);
    const r = await turn(d.id, widgets);
    const st = await latest(d.id);
    expect(r.body.dashboard).toEqual(st.dashboard);
    return st;
  };

  it("a KPI card beside a bar chart is split into its own row", async () => {
    const st = await first([kpi("k", { col: 0, row: 0, w: 3, h: 2 }), bar("b", { col: 3, row: 0, w: 9, h: 4 })]);
    expect(lay(st)).toEqual({ k: { col: 0, row: 0, w: 12, h: 2 }, b: { col: 0, row: 2, w: 12, h: 4 } });
  });

  it("a busy line chart is alone in its row", async () => {
    const busy = line("busy", { col: 0, row: 0, w: 6, h: 4 }, { measures: [COUNT, { agg: "sum", field: "amount", alias: "s" }, { agg: "avg", field: "amount", alias: "a" }] });
    const st = await first([busy, bar("b", { col: 6, row: 0, w: 6, h: 4 })]);
    expect(lay(st)).toEqual({ busy: { col: 0, row: 0, w: 12, h: 4 }, b: { col: 0, row: 4, w: 12, h: 4 } });
  });

  it("a day bucket over 181 days is alone; gaps and odd sizes leave no empty row and only default sizes", async () => {
    const between = [{ field: "created_at", op: "between", value: ["2026-01-01", "2026-06-30"] }];
    const st = await first([line("l", { col: 0, row: 0, w: 6, h: 4 }, { dimensions: [{ field: "created_at", bucket: "day", alias: "d" }], filters: between, limit: 200 }), bar("b", { col: 6, row: 0, w: 6, h: 4 })]);
    expect(lay(st)).toEqual({ l: { col: 0, row: 0, w: 12, h: 4 }, b: { col: 0, row: 4, w: 12, h: 4 } });
    const odd = await first([kpi("k", { col: 0, row: 0, w: 5, h: 2 }), bar("b", { col: 0, row: 6, w: 12, h: 7 })]);
    noEmptyRow(odd);
    expect(lay(odd)).toEqual({ k: { col: 0, row: 0, w: 12, h: 2 }, b: { col: 0, row: 2, w: 12, h: 4 } });
  });

  it("a dashboard with only a Filter counts as having no widget: the model's widgets are laid out by modelLayout", async () => {
    const d = await newDash([filter("f", { col: 0, row: 0, w: 3, h: 1 })]);
    await turn(d.id, [kpi("k", { col: 0, row: 1, w: 3, h: 2 }), bar("b", { col: 3, row: 1, w: 9, h: 4 })]);
    const l = lay(await latest(d.id));
    expect(l.k.w).toBe(12);
    expect(l.b.w).toBe(12);
    expect(l.b.row).toBeGreaterThan(l.k.row);
  });
});

describe("mergeLayout: a chat turn on a dashboard that has widgets", () => {
  /** Three KPI cards at [4,4,4] in row 0 and a bar chart alone at row 2. */
  const base = () => [kpi("k1", { col: 0, row: 0, w: 4, h: 2 }), kpi("k2", { col: 4, row: 0, w: 4, h: 2 }), kpi("k3", { col: 8, row: 0, w: 4, h: 2 }), bar("rev", { col: 0, row: 2, w: 12, h: 4 })];
  const unchanged = (before: Any, after: Any, ids: string[]) => {
    for (const id of ids) expect(after[id], id).toEqual(before[id]);
  };

  it("a KPI card added joins the row of three: four cards of w 3, the chart row unchanged", async () => {
    const d = await newDash([...base().slice(0, 3), bar("c1", { col: 0, row: 2, w: 6, h: 4 }), bar("c2", { col: 6, row: 2, w: 6, h: 4 })]);
    const before = lay(await latest(d.id));
    await turn(d.id, [kpi("k4", { col: 0, row: 20, w: 3, h: 2 })]);
    const after = lay(await latest(d.id));
    expect(["k1", "k2", "k3", "k4"].map((id) => after[id])).toEqual([0, 3, 6, 9].map((col) => ({ col, row: 0, w: 3, h: 2 })));
    unchanged(before, after, ["c1", "c2"]);
  });

  it("a line chart added beside the bar chart that is alone in the last row: [6, 6], h at least 4", async () => {
    const d = await newDash(base());
    const before = lay(await latest(d.id));
    await turn(d.id, [line("trend", { col: 0, row: 20, w: 6, h: 4 })]);
    const after = lay(await latest(d.id));
    expect([after.rev.w, after.trend.w]).toEqual([6, 6]);
    expect(after.rev.row).toBe(after.trend.row);
    expect(after.rev.col).toBeLessThan(after.trend.col);
    expect(after.rev.h).toBeGreaterThanOrEqual(4);
    expect(after.trend.h).toBe(after.rev.h);
    unchanged(before, after, ["k1", "k2", "k3"]);
  });

  it("a table added is alone in a new last row, w 12, h 5; everything else keeps its place and size", async () => {
    const d = await newDash(base());
    const before = lay(await latest(d.id));
    await turn(d.id, [table("t", { col: 0, row: 20, w: 12, h: 5 })]);
    const after = lay(await latest(d.id));
    expect(after.t).toEqual({ col: 0, row: 6, w: 12, h: 5 });
    unchanged(before, after, ["k1", "k2", "k3", "rev"]);
  });

  it("a taller chart: replaced with h 6, its row is 6 rows high", async () => {
    const d = await newDash(base());
    const rev = await get(d.id, "rev");
    await turn(d.id, [{ ...rev, layout: { ...rev.layout, h: 6 } }]);
    expect((await get(d.id, "rev")).layout).toEqual({ col: 0, row: 2, w: 12, h: 6 });
  });

  it("wider in a full row: 'Revenue' w 6 overlapping its neighbour is not repaired and the row is [6, 2, 2, 2]", async () => {
    const d = await newDash([1, 2, 3, 4].map((i) => kpi(`r${i}`, { col: (i - 1) * 3, row: 0, w: 3, h: 2 })));
    const r1 = await get(d.id, "r1");
    s.script([changes([{ ...r1, layout: { col: 0, row: 0, w: 6, h: 2 } }])]);
    const calls0 = s.fake.requests.length;
    const r = await chat(d.id, { message: "make r1 wider", baseVersion: (await latest(d.id)).version });
    ok(r);
    const l = lay(await latest(d.id));
    expect([1, 2, 3, 4].map((i) => l[`r${i}`])).toEqual([
      { col: 0, row: 0, w: 6, h: 2 },
      { col: 6, row: 0, w: 2, h: 2 },
      { col: 8, row: 0, w: 2, h: 2 },
      { col: 10, row: 0, w: 2, h: 2 },
    ]);
    expect(s.fake.requests.length - calls0, "one model call only (no repair)").toBe(1);
  });

  it("a place asked for: a line chart with row 2 col 6 joins Revenue at [6, 6]; the table row is unchanged", async () => {
    const d = await newDash([kpi("k", { col: 0, row: 0, w: 12, h: 2 }), bar("rev", { col: 0, row: 2, w: 12, h: 4 }), table("t", { col: 0, row: 6, w: 12, h: 5 })]);
    const before = lay(await latest(d.id));
    await turn(d.id, [line("trend", { col: 6, row: 2, w: 6, h: 4 })]);
    const after = lay(await latest(d.id));
    expect(after.rev).toEqual({ col: 0, row: 2, w: 6, h: 4 });
    expect(after.trend).toEqual({ col: 6, row: 2, w: 6, h: 4 });
    unchanged(before, after, ["k", "t"]);
  });

  it("moved to the top: the table answered at row 0 col 0 is a new first row (w 12, h 5) above the KPI cards", async () => {
    const d = await newDash([...[0, 1, 2, 3].map((i) => kpi(`k${i}`, { col: i * 3, row: 0, w: 3, h: 2 })), table("t", { col: 0, row: 2, w: 12, h: 5 })]);
    const t = await get(d.id, "t");
    await turn(d.id, [{ ...t, layout: { col: 0, row: 0, w: 12, h: 5 } }]);
    const l = lay(await latest(d.id));
    expect(l.t).toEqual({ col: 0, row: 0, w: 12, h: 5 });
    for (const i of [0, 1, 2, 3]) expect(l[`k${i}`], `k${i}`).toEqual({ col: i * 3, row: 5, w: 3, h: 2 });
  });

  it("a person arranged by hand (table on top, [8, 4] chart row): a title change keeps every row's widths and heights", async () => {
    const d = await newDash([table("t", { col: 0, row: 0, w: 12, h: 5 }), kpi("k1", { col: 0, row: 5, w: 5, h: 2 }), kpi("k2", { col: 5, row: 5, w: 3, h: 2 }), kpi("k3", { col: 8, row: 5, w: 4, h: 2 }), bar("b", { col: 0, row: 7, w: 8, h: 6 }), line("l", { col: 8, row: 7, w: 4, h: 6 })]);
    const before = lay(await latest(d.id));
    const l = await get(d.id, "l");
    await turn(d.id, [{ ...l, props: { ...l.props, title: "Renamed" } }]);
    expect(lay(await latest(d.id))).toEqual(before);
  });

  it("a document with no empty row keeps its layouts when only a title changes", async () => {
    const d = await newDash(base());
    const before = lay(await latest(d.id));
    const rev = await get(d.id, "rev");
    await turn(d.id, [{ ...rev, props: { ...rev.props, title: "Revenue 2" } }]);
    expect(lay(await latest(d.id))).toEqual(before);
  });

  it("an old gap elsewhere closes on a chat change, the order is kept; Undo returns the version with the gap", async () => {
    const d = await newDash([kpi("a", { col: 0, row: 0, w: 3, h: 2 }), kpi("b", { col: 0, row: 6, w: 3, h: 2 }), kpi("c", { col: 0, row: 8, w: 3, h: 2 })]);
    const a = await get(d.id, "a");
    const r = await turn(d.id, [{ ...a, props: { ...a.props, title: "A2" } }]);
    const st = await latest(d.id);
    noEmptyRow(st);
    expect(st.dashboard.widgets.map((w: Any) => w.id)).toEqual(["a", "b", "c"]);
    expect(r.body.dashboard).toEqual(st.dashboard);
    expect((await s.api("POST", `/api/v1/dashboards/${d.id}/revert`, { toVersion: d.version })).status).toBe(200);
    expect(Object.values<L>(lay(await latest(d.id))).map((l) => l.row)).toEqual([0, 6, 8]);
  });

  it("a model edit of one widget closes an old gap elsewhere: the widget at row 5 keeps its place in the order", async () => {
    const d = await newDash([kpi("a", { col: 0, row: 0, w: 3, h: 2 }), kpi("b", { col: 0, row: 5, w: 3, h: 2 }), kpi("c", { col: 0, row: 7, w: 3, h: 2 })]);
    const a = await get(d.id, "a");
    s.script([json({ ...a, props: { ...a.props, title: "A edited" } })]);
    const r = await s.api("POST", `/api/v1/dashboards/${d.id}/widgets/a/edit`, { instruction: "rename" });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const st = await latest(d.id);
    expect(st.version).toBe(d.version + 1);
    noEmptyRow(st);
    expect(st.dashboard.widgets.map((w: Any) => w.id)).toEqual(["a", "b", "c"]);
    const l = lay(st);
    expect(l.a.row).toBeLessThan(l.b.row);
    expect(l.b.row).toBeLessThan(l.c.row);
  });

  it("a model edit of one widget in a dashboard with no empty row keeps the other layouts", async () => {
    const d = await newDash(base());
    const before = lay(await latest(d.id));
    const rev = await get(d.id, "rev");
    s.script([json({ ...rev, props: { ...rev.props, title: "Revenue 3" } })]);
    const r = await s.api("POST", `/api/v1/dashboards/${d.id}/widgets/rev/edit`, { instruction: "rename" });
    expect(r.status).toBe(200);
    expect(lay(await latest(d.id))).toEqual(before);
  });
});

describe("saves that store nothing, or store as sent", () => {
  it("a question, a text answer and a removal proposal store no version and change no layout", async () => {
    const d = await newDash([kpi("a", { col: 0, row: 0, w: 3, h: 2 }), kpi("b", { col: 0, row: 5, w: 5, h: 2 })]);
    const before = await latest(d.id);
    const versions = (await s.api("GET", `/api/v1/dashboards/${d.id}/versions`)).body;
    for (const reply of [
      { clarification: { question: "Which one?", options: ["a", "b"] } },
      { outcome: "answer", text: "Just text." },
      { outcome: "propose_remove", widgetIds: ["a"], text: "Remove a?" },
    ]) {
      s.script([json(reply)]);
      await chat(d.id, { message: "hm", baseVersion: d.version });
    }
    const after = await latest(d.id);
    expect(after.version).toBe(before.version);
    expect(lay(after)).toEqual(lay(before));
    expect((await s.api("GET", `/api/v1/dashboards/${d.id}/versions`)).body).toEqual(versions);
  });

  it("PUT /dashboards/:id stores a valid document with an empty row and odd widths as sent", async () => {
    const d = await newDash([kpi("a", { col: 0, row: 0, w: 3, h: 2 })]);
    const sent = [kpi("a", { col: 0, row: 0, w: 5, h: 2 }), kpi("b", { col: 0, row: 7, w: 3, h: 2 })];
    const put = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: d.version, dashboard: doc(sent) });
    expect(put.status, JSON.stringify(put.body).slice(0, 300)).toBe(200);
    expect(lay(await latest(d.id))).toEqual({ a: { col: 0, row: 0, w: 5, h: 2 }, b: { col: 0, row: 7, w: 3, h: 2 } });
  });

  it("an old dashboard (empty row, widths that are not rows) is read as stored, every time", async () => {
    const sent = { a: { col: 0, row: 0, w: 5, h: 2 }, b: { col: 5, row: 9, w: 3, h: 3 }, c: { col: 0, row: 12, w: 12, h: 12 } };
    const d = await newDash([kpi("a", sent.a), kpi("b", sent.b), table("c", sent.c)]);
    expect(lay(await latest(d.id))).toEqual(sent);
    expect(lay(await latest(d.id))).toEqual(sent);
    const list = await s.api("GET", `/api/v1/dashboards/${d.id}/versions/${d.version}`);
    expect(list.status).toBe(200);
    expect(lay({ dashboard: list.body.dashboard ?? list.body.document ?? list.body })).toEqual(sent);
  });
});
