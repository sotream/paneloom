import { describe, expect, it, vi } from "vitest";
import { createReportHandler, selectCards } from "../src/jobs/report.js";
import { bar, fakeDeps, kpi, line, measure, rowOf, slot, T0, type Reply } from "./jobs-fakes.js";

const report = (over: Parameters<typeof rowOf>[0] = {}) => rowOf({ kind: "report", name: "Weekly", widgetId: null, config: {}, ...over });
const items = (r: { outcome?: Record<string, unknown> | undefined }) => (r.outcome?.["notice"] as { items: { title: string; status: string; formatted: string; bucket?: string; class?: string }[] }).items;
const run = (widgets: unknown[], reply: (w: string, call: number) => Reply, row = report(), over = {}) => {
  const f = fakeDeps(widgets, reply, over);
  return { ...f, result: () => slot(createReportHandler(f.deps), row, T0) };
};

describe("which cards", () => {
  it("default: every KpiCard in layout order (row, then column), a chart and a filter left out", () => {
    const widgets = [bar("b"), kpi("c", {}, { col: 6, row: 0, w: 3, h: 2 }), kpi("a", {}, { col: 0, row: 2, w: 3, h: 2 }), kpi("d", {}, { col: 0, row: 0, w: 3, h: 2 }), line("l")];
    expect(selectCards(widgets as never, undefined).map((c) => c.id)).toEqual(["d", "c", "a"]);
  });

  it("at most 12; a list keeps its order and a missing or non-card id is a gone card", () => {
    const many = Array.from({ length: 15 }, (_, i) => kpi(`k${i}`, {}, { col: 0, row: i, w: 3, h: 2 }));
    expect(selectCards(many as never, undefined)).toHaveLength(12);
    const sel = selectCards([kpi("a"), kpi("b"), line("l")] as never, ["b", "l", "zzz", "a"]);
    expect(sel.map((s) => [s.id, s.card !== undefined])).toEqual([["b", true], ["l", false], ["zzz", false], ["a", true]]);
  });

  it("a card added later is in the next report", async () => {
    const widgets = [kpi("a")];
    const f = run(widgets, () => ({ value: 1 }));
    expect(items(await f.result())).toHaveLength(1);
    widgets.push(kpi("b", {}, { col: 3, row: 0, w: 3, h: 2 }));
    expect(items(await f.result())).toHaveLength(2);
  });
});

describe("the lines", () => {
  it("three kinds: a number, `no data` and `unavailable (column_hidden)`; the run is partial and still sent", async () => {
    const widgets = [kpi("a", { title: "Revenue", format: "number" }), kpi("b", { title: "Empty" }, { col: 3, row: 0, w: 3, h: 2 }), kpi("c", { title: "Salary" }, { col: 6, row: 0, w: 3, h: 2 })];
    const r = await run(widgets, (w) => (w === "a" ? { value: 1_240_000 } : w === "b" ? { rows: [] } : { error: "column_hidden" })).result();
    expect(items(r).map((i) => [i.title, i.status, i.formatted, i.class])).toEqual([["Revenue", "ok", "1,240,000", undefined], ["Empty", "no_data", "", undefined], ["Salary", "unavailable", "", "column_hidden"]]);
    expect(r.status).toBe("partial");
    expect(r.deliveries).toHaveLength(2); // one recipient, one destination
    expect(r.alert).toMatchObject({ state: { state: "ok" }, notice: null });
  });

  it("a percent, a currency of the source and a unit read exactly as the card does", async () => {
    const widgets = [
      kpi("p", { format: "percent" }), kpi("c", { format: "currency" }, { col: 3, row: 0, w: 3, h: 2 }), kpi("u", { unit: "ms" }, { col: 6, row: 0, w: 3, h: 2 }),
    ];
    const value = { p: 0.1234, c: 1234.5, u: 87 } as Record<string, number>;
    const r = await run(widgets, (w) => ({ value: value[w]!, currency: "EUR" })).result();
    expect(items(r).map((i) => i.formatted)).toEqual(["12.34%", "€1,234.50", "87 ms"]);
  });

  it("a value that is not a finite number is `unavailable (not_numeric)`, never printed", async () => {
    const r = await run([kpi("a"), kpi("b", {}, { col: 3, row: 0, w: 3, h: 2 })], (w) => (w === "a" ? { columns: [measure("n", "date")], rows: [{ n: "2026-11-17" }] } : { value: 3 })).result();
    expect(items(r)[0]).toMatchObject({ status: "unavailable", class: "not_numeric" });
    expect(JSON.stringify(r)).not.toContain("2026-11-17");
  });

  it("the cards run one after the other as reports, each through the run path", async () => {
    const f = run([kpi("a"), kpi("b", {}, { col: 3, row: 0, w: 3, h: 2 })], () => ({ value: 1 }));
    await f.result();
    expect(f.calls).toEqual([{ kind: "report", widget: "a", job: "job-1" }, { kind: "report", widget: "b", job: "job-1" }]);
  });

  it("stops starting queries at the deadline: the rest is `unavailable (timeout)`", async () => {
    const f = run([kpi("a"), kpi("b", {}, { col: 3, row: 0, w: 3, h: 2 })], () => ({ value: 1 }), report(), { deadlineMs: 300_000 });
    const now = vi.spyOn(performance, "now");
    let t = 0;
    now.mockImplementation(() => (t += 200_000));
    const r = await f.result();
    now.mockRestore();
    expect(items(r).map((i) => i.status)).toEqual(["ok", "unavailable"]);
    expect(items(r)[1]!.class).toBe("timeout");
    expect(f.calls).toHaveLength(1);
  });
});

describe("when a report is sent", () => {
  it("every line failing is an error: no delivery, the state `error`, the class of the failure", async () => {
    const f = run([kpi("a"), kpi("b", {}, { col: 3, row: 0, w: 3, h: 2 })], () => ({ error: "column_hidden" }));
    expect(await f.result()).toMatchObject({ status: "error", errorClass: "column_hidden", deliveries: undefined, alert: { state: { state: "error" }, notice: null } });
  });

  it("an empty table (no data on every line) is still a report that is sent", async () => {
    const r = await run([kpi("a")], () => ({ rows: [] })).result();
    expect(r.status).toBe("ok");
    expect(items(r)[0]!.status).toBe("no_data");
    expect(r.deliveries).toHaveLength(2);
  });

  it("a dashboard with no card is the run error `no_widgets`; a removed dashboard `widget_gone`", async () => {
    expect(await run([bar("b")], () => ({ value: 1 })).result()).toMatchObject({ status: "error", errorClass: "no_widgets" });
    const f = fakeDeps([kpi("a")], () => ({ value: 1 }), { loadDashboard: async () => Promise.reject(new Error("gone")) });
    expect(await slot(createReportHandler(f.deps), report(), T0)).toMatchObject({ status: "error", errorClass: "widget_gone" });
  });

  it("a transient failure of a card re-runs the report (attempts 1 and 2); the third attempt keeps its lines as unavailable", async () => {
    const widgets = [kpi("a"), kpi("b", {}, { col: 3, row: 0, w: 3, h: 2 })];
    const f = fakeDeps(widgets, (w) => (w === "b" ? { error: "source_unreachable" } : { value: 1 }));
    const handler = createReportHandler(f.deps);
    const ctx = (attempt: number) => ({ slot: T0, now: T0, attempt, signal: new AbortController().signal });
    expect(await handler.fire(report(), ctx(1))).toEqual({ type: "failed", errorClass: "source_unreachable" });
    expect(await handler.fire(report(), ctx(2))).toEqual({ type: "failed", errorClass: "source_unreachable" });
    const last = await handler.fire(report(), ctx(3));
    expect(last).toMatchObject({ type: "done", status: "partial" });
  });
});
