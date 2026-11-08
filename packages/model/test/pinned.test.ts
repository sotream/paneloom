import { describe, expect, it } from "vitest";
import { createScriptedProvider, editWidget, generateDashboard, type ModelProvider } from "../src/index.js";
import { readPinned, restorePinned, stripPinned } from "../src/pinned.js";
import { EXAMPLE_DASHBOARD as D, REQUEST, SCHEMA, SOURCE, clone, edited, json } from "./helpers.js";

const [W0, W1] = D.widgets as [(typeof D.widgets)[0], (typeof D.widgets)[0]];
const scripted = (...responses: unknown[]) => createScriptedProvider({ responses: responses as never });
const pinnedDash = (pinned: string[], props: Record<string, unknown> = {}) => {
  const d = clone(D);
  Object.assign(d.widgets[0]!, { pinned, props: { ...W0.props, ...props } });
  return d;
};
const edit = (dashboard: unknown, provider: ModelProvider) =>
  editWidget({ dashboard: dashboard as never, widgetId: "leads-total", instruction: "Change it", schema: SCHEMA, source: SOURCE, provider });

describe("pinned helpers", () => {
  it("reads only valid-looking paths", () => {
    expect(readPinned({ pinned: ["/props/title", "/layout", 3, "/query/orderBy"] })).toEqual(["/props/title", "/query/orderBy"]);
    expect(readPinned({})).toEqual([]);
    expect(readPinned(null)).toEqual([]);
  });
  it("strips pinned without touching the input", () => {
    const w = { id: "a", pinned: ["/props/title"] };
    expect(stripPinned(w)).toEqual({ id: "a" });
    expect(w.pinned).toEqual(["/props/title"]);
    expect(stripPinned(5)).toBe(5);
  });
  it("restores values, absences and the list; reports paths only", () => {
    const before = { props: { title: "A", format: "number" }, query: { orderBy: [{ by: "x", dir: "asc" }] }, pinned: ["/props/title", "/props/unit", "/query/orderBy"] };
    const cand = { props: { title: "B", format: "percent", unit: "k" }, query: { orderBy: [{ by: "x", dir: "asc" }] }, pinned: ["/props/format"] };
    const { widget, restored } = restorePinned(before, cand);
    expect(widget).toEqual({ props: { title: "A", format: "percent" }, query: cand.query, pinned: before.pinned });
    expect(restored).toEqual(["/props/title", "/props/unit"]);
    expect(cand.props.title).toBe("B");
  });
  it("a deep change of an object value counts; no pins means pinned is dropped", () => {
    const before = { props: { title: "A" }, query: { orderBy: [{ by: "x", dir: "asc" }] }, pinned: ["/query/orderBy"] };
    const r = restorePinned(before, { props: { title: "A" }, query: { orderBy: [{ by: "x", dir: "desc" }] } });
    expect(r.restored).toEqual(["/query/orderBy"]);
    expect((r.widget["query"] as { orderBy: unknown }).orderBy).toEqual(before.query.orderBy);
    const none = restorePinned({ props: {} }, { props: {}, pinned: ["/props/title"] });
    expect(none).toEqual({ widget: { props: {} }, restored: [] });
  });
});

describe("editWidget keeps pinned fields", () => {
  it("restores a changed pin and reports its path", async () => {
    const d = pinnedDash(["/props/title"]);
    const r = await edit(d, scripted(json(edited(W0, { props: { title: "Total", format: "percent" } }))));
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.widget.props).toEqual({ title: "Leads", format: "percent" });
    expect(r.widget.pinned).toEqual(["/props/title"]);
    expect(r.restored).toEqual(["/props/title"]);
    expect(r.dashboard.widgets[0]).toEqual(r.widget);
  });
  it("keeps a pin the model left alone: other change stored, restored empty", async () => {
    const d = pinnedDash(["/props/title"]);
    const r = await edit(d, scripted(json(edited(W0, { props: { title: "Leads", format: "percent" } }))));
    expect(r.status === "ok" && r.restored).toEqual([]);
    expect(r.status === "ok" && r.widget.props).toEqual({ title: "Leads", format: "percent" });
  });
  it("restored is an empty list when nothing is pinned, and the model's own pinned is ignored", async () => {
    const r = await edit(D, scripted(json({ ...edited(W0, { props: { title: "X" } }), pinned: ["/props/title"] })));
    expect(r.status === "ok" && r.restored).toEqual([]);
    expect(r.status === "ok" && "pinned" in r.widget).toBe(false);
    const d = pinnedDash(["/props/title"]);
    const r2 = await edit(d, scripted(json({ ...clone(d.widgets[0]), pinned: [] })));
    expect(r2.status === "ok" && r2.widget.pinned).toEqual(["/props/title"]);
  });
  it("a pinned absence stays absent", async () => {
    const d = pinnedDash(["/props/polarity"]);
    const r = await edit(d, scripted(json(edited(W0, { props: { title: "Leads", format: "number", polarity: "lower_is_better" } }))));
    expect(r.status === "ok" && r.widget.props).toEqual({ title: "Leads", format: "number" });
    expect(r.status === "ok" && r.restored).toEqual(["/props/polarity"]);
  });
  it("the model's answer is not changed by reference input, and the dashboard input stays as it was", async () => {
    const d = pinnedDash(["/props/title"]);
    const before = clone(d);
    await edit(d, scripted(json(edited(W0, { props: { title: "Total" } }))));
    expect(d).toEqual(before);
  });
  const toLine = json({ ...clone(W1), id: "leads-total", layout: { col: 0, row: 20, w: 4, h: 3 }, props: { title: "Line" } });
  it("invalid after the restore goes to the repair call", async () => {
    const d = pinnedDash(["/props/polarity"], { polarity: "higher_is_better" });
    const p = scripted(toLine, json(d.widgets[0]));
    const r = await edit(d, p);
    expect(p.calls).toHaveLength(2);
    expect(p.calls[1]!.messages.map((m) => m.content).join("\n")).toContain("/props/polarity");
    expect(r.status === "ok" && r.widget.component).toBe("KpiCard");
    expect(r.status === "ok" && r.restored).toEqual([]);
  });
  it("when the repair fails too, the edit fails and the widget is unchanged", async () => {
    const d = pinnedDash(["/props/polarity"], { polarity: "higher_is_better" });
    const before = clone(d);
    const r = await edit(d, scripted(toLine, toLine));
    expect(r.status).toBe("failed");
    expect(r.status === "failed" && r.error.code).toBe("invalid_widget");
    expect(r.status === "failed" && r.error.issues?.map((i) => i.path)).toContain("/props/polarity");
    expect(d).toEqual(before);
  });
});

describe("generateDashboard strips pinned", () => {
  it("the stored widgets have none", async () => {
    const d = clone(D);
    for (const w of d.widgets) Object.assign(w, { pinned: ["/props/title"], extra: undefined });
    const r = await generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider: scripted(json(d)) });
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.dashboard.widgets.some((w) => "pinned" in w)).toBe(false);
    expect(r.dashboard.widgets).toHaveLength(D.widgets.length);
  });
  it("also when a widget is judged one by one after a failed repair", async () => {
    const d = clone(D);
    for (const w of d.widgets) Object.assign(w, { pinned: ["/props/polarity"] });
    d.widgets[1]!.query.dimensions[0]!.field = "createdat";
    const bad = json(d);
    const r = await generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider: scripted(bad, bad) });
    expect(r.status).toBe("partial");
    if (r.status !== "partial") return;
    expect(r.dashboard.widgets.some((w) => "pinned" in w)).toBe(false);
  });
});
