import { afterEach, describe, expect, it, vi } from "vitest";
import { DASHBOARD_VERSION } from "@paneloom/catalog";
import { D } from "./helpers.js";
import { COLLAPSED_KEY, defaultSource, emptyDashboard, pushFrom, readStored, removalApplied, restoredLines, stepsOf, summaryRows, removalRows, withoutWidgets, writeStored } from "../src/chat/model.js";
import type { ChatMessageView } from "../src/types.js";

const changes: ChatMessageView = {
  id: "m2", role: "assistant", text: "Done.", at: "x", outcome: "changes", version: 5,
  detail: { changes: [{ id: "a", action: "added", title: "Revenue" }, { id: "b", action: "replaced", title: "Leads" }], restored: [{ widgetId: "b", paths: ["/props/title", "/query/limit"] }] },
};

describe("the conversation helpers", () => {
  it("the summary is one row per widget by title", () => {
    expect(summaryRows(changes)).toEqual([{ id: "a", title: "Revenue", action: "Added" }, { id: "b", title: "Leads", action: "Replaced" }]);
    expect(summaryRows({ ...changes, detail: undefined })).toEqual([]);
  });

  it("a row has the stored type, else the widget's on the shown dashboard, else none; a stored non-catalog name is ignored", () => {
    const stored = (type?: string): ChatMessageView => ({ ...changes, detail: { changes: [{ id: D.widgets[0]!.id, action: "added", title: "T", ...(type && { type }) }] } });
    expect(summaryRows(stored("LineChart"), D)[0]!.type).toBe("LineChart");
    expect(summaryRows(stored(), D)[0]!.type).toBe(D.widgets[0]!.component);
    expect(summaryRows(stored("Nope"), D)[0]!.type).toBe(D.widgets[0]!.component);
    for (const t of ["constructor", "__proto__", "toString"]) expect(summaryRows(stored(t), { ...D, widgets: [] })[0]).not.toHaveProperty("type");
    expect(summaryRows(stored(), { ...D, widgets: [] })[0]).not.toHaveProperty("type");
    expect(summaryRows(stored())[0]).not.toHaveProperty("type");
  });

  it("a removal row takes the stored type, else the widget's on the shown dashboard, else none", () => {
    const id = D.widgets[0]!.id;
    const rm = (type?: string): ChatMessageView => ({ ...changes, outcome: "propose_remove", detail: { widgets: [{ id, title: "T", ...(type && { type }) }] } });
    expect(removalRows(rm("KpiCard"), { ...D, widgets: [] })[0]).toEqual({ id, title: "T", action: "Remove", type: "KpiCard" });
    expect(removalRows(rm(), D)[0]!.type).toBe(D.widgets[0]!.component);
    expect(removalRows(rm(), { ...D, widgets: [] })[0]).not.toHaveProperty("type");
    expect(removalRows(rm("constructor"))[0]).not.toHaveProperty("type");
  });

  it("a draft's default source: the remembered one while listed, else the most recently added (ties by id), else none", () => {
    const list = [{ id: "a", createdAt: "2026-01-01T00:00:00Z" }, { id: "b", createdAt: "2026-03-01T00:00:00Z" }, { id: "c", createdAt: "2026-02-01T00:00:00Z" }];
    expect(defaultSource(list, "c")).toBe("c");
    expect(defaultSource(list, "gone")).toBe("b");
    expect(defaultSource(list, null)).toBe("b");
    expect(defaultSource([{ id: "y", createdAt: "x" }, { id: "x", createdAt: "x" }], null)).toBe("x");
    expect(defaultSource([{ id: "only", createdAt: "x" }], null)).toBe("only");
    expect(defaultSource([], "a")).toBe("");
  });

  it("an older row whose title is its id shows the live widget's name, else the type name, else the stored text", () => {
    const f = { id: "filter_channel", component: "Filter", props: { label: "Channel", column: "channel" }, layout: { col: 0, row: 0, w: 3, h: 1 } };
    const row = (type?: string): ChatMessageView => ({ ...changes, detail: { changes: [{ id: "filter_channel", action: "added", title: "filter_channel", ...(type && { type }) }] } });
    expect(summaryRows(row(), { ...D, widgets: [f] } as never)[0]!.title).toBe("Channel");
    expect(summaryRows(row("Filter"), { ...D, widgets: [] })[0]!.title).toBe("Filter");
    expect(summaryRows(row(), { ...D, widgets: [] })[0]!.title).toBe("filter_channel");
    const rm: ChatMessageView = { ...changes, outcome: "propose_remove", detail: { widgets: [{ id: "filter_category", title: "filter_category", type: "Filter" }] } };
    expect(removalRows(rm, { ...D, widgets: [] })[0]!.title).toBe("Filter");
  });

  it("steps are what happened: a pending turn is one working step, a change reads, builds and stores", () => {
    expect(stepsOf(undefined)).toEqual([{ label: "Working on your request", done: false }]);
    expect(stepsOf({ ...changes, outcome: "message" })).toEqual([{ label: "Read your request", done: true }]);
    expect(stepsOf(changes).map((s) => s.label)).toEqual(["Read your request", "Built and checked 2 widgets", "Saved version 5"]);
    expect(stepsOf(changes).every((s) => s.done)).toBe(true);
    expect(stepsOf({ ...changes, detail: { changes: [changes.detail!.changes![0]!] } })[1]?.label).toBe("Built and checked 1 widget");
  });

  it("lists the pinned paths that were put back, by widget title", () => {
    expect(restoredLines(changes, (id) => (id === "b" ? "Leads" : id))).toEqual(["Leads: /props/title, /query/limit"]);
  });

  it("a removal is applied once none of its widgets is on the dashboard", () => {
    expect(removalApplied(["leads-total"], D)).toBe(false);
    expect(removalApplied(["leads-total"], withoutWidgets(D, ["leads-total"]))).toBe(true);
    expect(withoutWidgets(D, ["leads-total", "leads-by-stage"]).widgets.map((w) => w.id)).toEqual(D.widgets.map((w) => w.id).filter((id) => id !== "leads-total" && id !== "leads-by-stage"));
  });

  it("an applied removal closes every empty row, old gaps too, and keeps order and columns", () => {
    const w = (id: string, col: number, row: number, h = 1) => ({ ...D.widgets[0]!, id, layout: { col, row, w: 3, h } });
    const doc = { ...D, widgets: [w("k1", 0, 1), w("k2", 3, 1), w("c", 0, 2, 2), w("gone", 0, 4, 2), w("late", 0, 9)] };
    const out = withoutWidgets(doc, ["gone"]);
    expect(out.widgets.map((x) => [x.id, x.layout.col, x.layout.row])).toEqual([["k1", 0, 0], ["k2", 3, 0], ["c", 0, 1], ["late", 0, 3]]);
    expect(withoutWidgets(doc, []).widgets.map((x) => x.layout.row)).toEqual([0, 0, 1, 3, 5]);
  });

  it("a Filter loses a removed target, and goes with its last one", () => {
    const filter = { id: "f", component: "Filter", props: { label: "Stage", field: "stage", targets: ["a", "b"] }, layout: { col: 0, row: 0, w: 3, h: 1 } };
    const base = { ...D, widgets: [filter, ...D.widgets] } as never as typeof D;
    const one = withoutWidgets(base, ["a"]).widgets.find((w) => w.id === "f") as unknown as { props: { targets: string[] } };
    expect(one.props.targets).toEqual(["b"]);
    expect(withoutWidgets(base, ["a", "b"]).widgets.some((w) => w.id === "f")).toBe(false);
    // no explicit targets: every widget, so it stays
    const open = { ...D, widgets: [{ ...filter, props: { label: "Stage", field: "stage" } }, ...D.widgets] } as never as typeof D;
    expect(withoutWidgets(open, ["leads-total"]).widgets.some((w) => w.id === "f")).toBe(true);
  });

  it("an empty dashboard is valid for the catalog's own version", () => {
    expect(emptyDashboard("x")).toEqual({ version: DASHBOARD_VERSION, title: "x", widgets: [] });
  });
});

describe("the inspector rule", () => {
  it("the inspector sits beside the canvas only while the canvas keeps 600 px (review item 6)", () => {
    // window - panel - 48 page padding (space-6 on each side) - 400 inspector >= 600
    expect(pushFrom(0)).toBe(1048);
    expect(pushFrom(48)).toBe(1096);
    expect(pushFrom(340)).toBe(1388);
    expect(1280 >= pushFrom(340)).toBe(false);
    expect(1388 >= pushFrom(340) && 1387 < pushFrom(340)).toBe(true);
  });
});

describe("what the browser remembers", () => {
  afterEach(() => vi.restoreAllMocks());
  it("reads and writes, and works when storage is blocked", () => {
    writeStored(COLLAPSED_KEY, "1");
    expect(readStored(COLLAPSED_KEY)).toBe("1");
    writeStored(COLLAPSED_KEY, null);
    expect(readStored(COLLAPSED_KEY)).toBeNull();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readStored(COLLAPSED_KEY)).toBeNull();
    expect(() => writeStored(COLLAPSED_KEY, "1")).not.toThrow();
  });
});
