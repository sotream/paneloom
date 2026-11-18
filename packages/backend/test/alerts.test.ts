import { describe, expect, it } from "vitest";
import { createAlertHandler, parseAlertConfig, readAlert } from "../src/jobs/alert.js";
import { emailTarget } from "../src/jobs/outbox.js";
import { bar, fakeDeps, events, kpi, line, measure, MIN, play, rowOf, slot, T0, type Reply } from "./jobs-fakes.js";

const cfg = (over: Record<string, unknown> = {}) => ({ condition: { operator: "gt", threshold: 100 }, ...over });
const seq = (values: (number | null)[]) => (_w: string, call: number): Reply => ({ value: values[call - 1] ?? null });
const handlerFor = (values: (number | null)[], widgets: unknown[] = [kpi("w1")]) => {
  const f = fakeDeps(widgets, seq(values));
  return { ...f, handler: createAlertHandler(f.deps) };
};
const at = (...minutes: number[]) => minutes.map((m) => ({ at: m * MIN }));

describe("what an alert watches", () => {
  it("reads a KpiCard, and a LineChart at its last and previous bucket with the rows out of order", async () => {
    const rows = [{ day: "2026-11-17", revenue: 80, n: 1 }, { day: "2026-11-15", revenue: 50, n: 2 }, { day: "2026-11-16", revenue: 100, n: 3 }];
    const columns = [{ alias: "day", kind: "dimension", type: "date" }, measure("revenue"), measure("n")];
    const { deps } = fakeDeps([kpi("k"), line("l")], (w) => (w === "k" ? { value: 1240 } : { rows, columns }));
    const read = (widgetId: string, config: Record<string, unknown>) => readAlert(deps, rowOf({ widgetId }), parseAlertConfig(cfg(config))!, new AbortController().signal);
    expect(await read("k", {})).toMatchObject({ type: "checked", value: 1240, met: true });
    expect(await read("l", {})).toMatchObject({ type: "checked", value: 80, bucket: "2026-11-17" });
    expect(await read("l", { point: "previous" })).toMatchObject({ type: "checked", value: 100, bucket: "2026-11-16" });
    expect(await read("l", { measure: "n" })).toMatchObject({ value: 1 });
    expect(await read("l", { measure: "gone" })).toEqual({ type: "failed", errorClass: "measure_gone" });
  });

  it("a card, a chart that is not alertable and a removed widget are classes, not values", async () => {
    const { deps } = fakeDeps([bar("b"), kpi("k")], () => ({ value: 1 }));
    const r = (widgetId: string) => readAlert(deps, rowOf({ widgetId }), parseAlertConfig(cfg())!, new AbortController().signal);
    expect(await r("b")).toEqual({ type: "failed", errorClass: "not_alertable" });
    expect(await r("nope")).toEqual({ type: "failed", errorClass: "widget_gone" });
  });

  it("a text or date measure is `not_numeric` and a cut result `truncated`; no date reaches the run, the notice or a delivery", async () => {
    const date = fakeDeps([kpi("w1")], () => ({ columns: [measure("n", "date")], rows: [{ n: "2026-11-17T00:00:00Z" }] }));
    const r = await slot(createAlertHandler(date.deps), rowOf(), T0);
    expect(r).toMatchObject({ status: "error", errorClass: "not_numeric" });
    expect(JSON.stringify(r)).not.toContain("2026-11-17");
    const cut = fakeDeps([kpi("w1")], () => ({ value: 5, truncated: true }));
    expect(await slot(createAlertHandler(cut.deps), rowOf(), T0)).toMatchObject({ status: "error", errorClass: "truncated" });
  });

  it("the run goes through the run path as an alert, with the job's id and the widget's own id", async () => {
    const { handler, calls } = handlerFor([150]);
    await slot(handler, rowOf(), T0);
    expect(calls).toEqual([{ kind: "alert", widget: "w1", job: "job-1" }]);
  });
});

describe("the condition", () => {
  it.each([["gt", false], ["gte", true], ["lt", false], ["lte", true], ["eq", true], ["neq", false]])("100 %s 100 is met: %s", async (operator, met) => {
    const { handler } = handlerFor([100]);
    const r = await slot(handler, rowOf({ config: cfg({ condition: { operator, threshold: 100 } }) }), T0);
    expect(r.outcome).toMatchObject({ value: 100, met });
  });

  it("a stored config that does not parse fails the fire as `internal`", async () => {
    const { handler } = handlerFor([1]);
    expect(await slot(handler, rowOf({ config: { condition: { operator: "gt", threshold: "100" } } }), T0)).toMatchObject({ status: "error", errorClass: "internal" });
  });
});

describe("states and the notices that go out", () => {
  it("for two checks: ok after the first three (the 90 clears the counter), triggered after the fourth, one notice", async () => {
    const { handler } = handlerFor([150, 90, 150, 160]);
    const { log } = await play(handler, rowOf({ config: cfg({ forChecks: 2 }) }), at(0, 5, 10, 15));
    expect(log.map((l) => l.alert?.state.state)).toEqual(["ok", "ok", "ok", "triggered"]);
    expect(events(log)).toEqual([null, null, null, "alert.triggered"]);
  });

  it("recovery: one alert.recovered when the trigger notice was sent", async () => {
    const { handler } = handlerFor([150, 90]);
    const { log } = await play(handler, rowOf(), at(0, 5));
    expect(events(log)).toEqual(["alert.triggered", "alert.recovered"]);
  });

  it("flapping inside the cooldown: one trigger notice, the recovery in between is queued, the suppressed run says cooldown", async () => {
    const f = handlerFor([150, 90, 150]);
    const { log } = await play(f.handler, rowOf(), at(0, 10, 20));
    expect(events(log)).toEqual(["alert.triggered", "alert.recovered", null]);
    expect(log[2]!.alert).toMatchObject({ suppressed: "cooldown" });
    expect(log[2]!.outcome).toMatchObject({ suppressed: "cooldown" });
    expect(log[2]!.deliveries).toBeUndefined();
    expect(f.notified).toEqual(["email:suppressed", "webhook:suppressed"]);
  });

  it("a suppressed trigger has no recovery", async () => {
    const { handler } = handlerFor([150, 90, 150, 90]);
    const { log } = await play(handler, rowOf(), at(0, 10, 20, 30));
    expect(events(log)).toEqual(["alert.triggered", "alert.recovered", null, null]);
  });

  it("error and back: one alert.error at the third failed fire, none for a fourth, one recovery after a success", async () => {
    const f = fakeDeps([kpi("w1")], (_w, call) => (call <= 4 ? { error: "source_unreachable" } : { value: 50 }));
    const { log, state } = await play(createAlertHandler(f.deps), rowOf(), at(0, 5, 10, 15, 20));
    expect(events(log)).toEqual([null, null, "alert.error", null, "alert.recovered"]);
    expect(state.state).toBe("ok");
    expect(log[2]!.deliveries?.map((d) => d.event)).toEqual(["alert.error", "alert.error"]);
  });

  it("a reminder about every 120 minutes while triggered for 5 hours of 30-minute checks, not at every check", async () => {
    const { handler } = handlerFor(Array(11).fill(150));
    const { log } = await play(handler, rowOf({ config: cfg({ renotifyMinutes: 120 }) }), at(...Array.from({ length: 11 }, (_, i) => i * 30)));
    const when = log.map((l, i) => [i * 30, l.alert?.notice]).filter(([, n]) => n).map(([m, n]) => [m, n]);
    expect(when).toEqual([[0, "alert.triggered"], [120, "alert.still_triggered"], [240, "alert.still_triggered"]]);
  });

  it("the notice and the outbox rows: a recipient by hash and a destination, the stored last value, a typed notice", async () => {
    const { handler } = handlerFor([150]);
    const r = await slot(handler, rowOf({ recipients: ["Ops@Example.test"] }), T0);
    expect(r.deliveries).toEqual([
      { channel: "email", target: emailTarget("ops@example.test"), event: "alert.triggered" },
      { channel: "webhook", target: "11111111-1111-4111-8111-111111111111", event: "alert.triggered" },
    ]);
    expect(JSON.stringify(r.deliveries)).not.toContain("example.test");
    expect(r.alert).toMatchObject({ lastValue: 150 });
    expect(r.outcome).toMatchObject({
      value: 150, met: true,
      notice: { event: "alert.triggered", job: { id: "job-1", kind: "alert", name: "Revenue alert" }, dashboard: { id: "dash-1", title: "Sales" }, items: [{ title: "Card w1", status: "ok", value: 150, formatted: "150" }], alert: { operator: "gt", threshold: 100, previousState: "ok", state: "triggered" }, test: false },
    });
  });
});

describe("no data is not a value", () => {
  const none = (v?: object) => ({ rows: [], ...v });
  it("ignored: a triggered alert stays triggered, nothing is queued, the run is no_data", async () => {
    const f = fakeDeps([kpi("w1")], () => none());
    const state = { ...rowOf().alertState, state: "triggered" as const, notifiedTrigger: true };
    const r = await slot(createAlertHandler(f.deps), rowOf({ config: cfg({ onNoData: "ignore" }), alertState: state }), T0);
    expect(r).toMatchObject({ status: "no_data", alert: { state, notice: null } });
    expect(r.errorClass).toBeUndefined();
  });

  it("a null measure and a non-finite number are no data too", async () => {
    for (const rows of [[{ n: null }], [{ n: "abc" }], [{ n: Number.POSITIVE_INFINITY }]]) {
      const f = fakeDeps([kpi("w1")], () => ({ rows }));
      expect((await slot(createAlertHandler(f.deps), rowOf(), T0)).status).toBe("no_data");
    }
  });

  it("three in a row with onNoData error: the third puts it in error (class no_data) and queues one alert.error with no value", async () => {
    const f = fakeDeps([kpi("w1")], () => none());
    const { log } = await play(createAlertHandler(f.deps), rowOf(), at(0, 5, 10));
    expect(log.map((l) => l.status)).toEqual(["no_data", "no_data", "no_data"]);
    expect(log.map((l) => l.errorClass)).toEqual(["no_data", "no_data", "no_data"]);
    expect(events(log)).toEqual([null, null, "alert.error"]);
    expect(log[2]!.alert?.state.state).toBe("error");
    expect(log[2]!.outcome).toMatchObject({ notice: { items: [{ status: "no_data", value: null }] } });
  });

  it("does not count as a check: a met streak is not advanced by it", async () => {
    const f = fakeDeps([kpi("w1")], (_w, call) => (call === 2 ? none() : { value: 150 }));
    const { log } = await play(createAlertHandler(f.deps), rowOf({ config: cfg({ forChecks: 2, onNoData: "ignore" }) }), at(0, 5, 10));
    expect(log.map((l) => l.alert?.state.state)).toEqual(["ok", "ok", "triggered"]);
  });
});

describe("a failure names its class and nothing else", () => {
  it("a hidden column: error column_hidden, and the notice after three failed fires names the class and no column", async () => {
    const f = fakeDeps([kpi("w1", { title: "Salary" })], () => ({ error: "column_hidden" }));
    const { log } = await play(createAlertHandler(f.deps), rowOf(), at(0, 5, 10));
    expect(log.map((l) => [l.status, l.errorClass])).toEqual(Array(3).fill(["error", "column_hidden"]));
    const notice = log[2]!.outcome?.["notice"] as { items: { status: string; class: string }[] };
    expect(notice.items).toMatchObject([{ status: "unavailable", class: "column_hidden" }]);
    expect(JSON.stringify(log)).not.toMatch(/salary_hidden|CANARY/);
  });

  it("a transient class goes back to the runner (it retries inside the slot); the handler does not retry itself", async () => {
    const f = fakeDeps([kpi("w1")], () => ({ error: "busy" }));
    const out = await createAlertHandler(f.deps).fire(rowOf(), { slot: T0, now: T0, attempt: 1, signal: new AbortController().signal });
    expect(out).toEqual({ type: "failed", errorClass: "busy" });
    expect(f.calls).toHaveLength(1);
  });

  it("a row holding text in another column never reaches the notice", async () => {
    const f = fakeDeps([kpi("w1")], () => ({ columns: [measure(), { alias: "name", kind: "dimension", type: "text" }], rows: [{ n: 150, name: "CANARY-ROW" }] }));
    const r = await slot(createAlertHandler(f.deps), rowOf(), T0);
    expect(JSON.stringify(r)).not.toContain("CANARY-ROW");
  });
});
