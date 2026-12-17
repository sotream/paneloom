import { afterEach, describe, expect, it, vi } from "vitest";
import { DASHBOARD_VERSION } from "@paneloom/catalog";
import { D } from "./helpers.js";
import { COLLAPSED_KEY, modelFailureOf, asksAboutData, dataIdeas, defaultSource, emptyDashboard, pushFrom, readStored, removalApplied, removalDone, restoredLines, summaryRows, removalRows, withoutWidgets, writeStored } from "../src/chat/model.js";
import type { ChatMessageView } from "../src/types.js";
import { CHAT_FAILED, MODEL_KEY_REFUSED, MODEL_NOT_FOUND, MODEL_BAD_CONFIG, MODEL_PROVIDER_DOWN, MODEL_RATE_LIMITED, modelRefused } from "../src/messages.js";

const changes: ChatMessageView = {
  id: "m2", role: "assistant", text: "Done.", at: "x", outcome: "changes", version: 5,
  detail: { changes: [{ id: "a", action: "added", title: "Revenue" }, { id: "b", action: "replaced", title: "Leads" }], restored: [{ widgetId: "b", paths: ["/props/title", "/query/limit"] }] },
};

describe("the conversation helpers", () => {
  it("the summary is one row per widget by title", () => {
    expect(summaryRows(changes)).toEqual([{ id: "a", title: "Revenue", action: "added" }, { id: "b", title: "Leads", action: "changed" }]);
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
    expect(removalRows(rm("KpiCard"), { ...D, widgets: [] }, false)[0]).toEqual({ id, title: "T", type: "KpiCard", inert: true });
    expect(removalRows(rm(), D, false)[0]!.type).toBe(D.widgets[0]!.component);
    expect(removalRows(rm(), { ...D, widgets: [] }, false)[0]).not.toHaveProperty("type");
    expect(removalRows(rm("constructor"), undefined, false)[0]).not.toHaveProperty("type");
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
    expect(removalRows(rm, { ...D, widgets: [] }, true)[0]!.title).toBe("Filter");
  });

  it("a row of a gone widget is inert, a low-confidence widget's row carries the Hint text, an applied removal says removed", () => {
    const w = D.widgets.find((x) => x.component !== "Filter")!;
    const one: ChatMessageView = { ...changes, detail: { changes: [{ id: w.id, action: "added", title: "T" }] } };
    expect(summaryRows(one, D)[0]).not.toHaveProperty("inert");
    expect(summaryRows(one, D)[0]).not.toHaveProperty("assumption");
    expect(summaryRows(one, { ...D, widgets: [] })[0]!.inert).toBe(true);
    const sure = { ...D, widgets: [{ ...w, confidence: 0.2, assumptions: ["Revenue is counted by order date.", "Refunds are left out."] }] } as never;
    expect(summaryRows(one, sure)[0]).not.toHaveProperty("assumption");
    expect(summaryRows(one, sure, new Set([w.id]))[0]!.assumption).toBe("Revenue is counted by order date. Refunds are left out.");
    const rm: ChatMessageView = { ...changes, outcome: "propose_remove", detail: { widgets: [{ id: w.id, title: "T" }] } };
    expect(removalRows(rm, D, false)[0]).not.toHaveProperty("action");
    expect(removalRows(rm, { ...D, widgets: [] }, true)[0]).toMatchObject({ action: "removed", inert: true });
  });

  it("a removal is done once the server kept its version, or (kept none) when its widgets are gone", () => {
    const id = D.widgets[0]!.id;
    const rm: ChatMessageView = { ...changes, outcome: "propose_remove", detail: { widgets: [{ id, title: "T" }] } };
    const open: ChatMessageView = { ...rm };
    delete open.version;
    expect(removalDone(open, D)).toBe(false);
    expect(removalDone({ ...open, version: 8 }, D)).toBe(true);
    expect(removalDone(open, { ...D, widgets: [] })).toBe(true);
  });

  it("lists the pinned paths that were put back, by widget title", () => {
    expect(restoredLines(changes, (id) => (id === "b" ? "Leads" : id))).toEqual(["Leads: /props/title, /query/limit"]);
  });

  it("a removal is applied once none of its widgets is on the dashboard", () => {
    expect(removalApplied(["leads-total"], D)).toBe(false);
    expect(removalApplied(["leads-total"], withoutWidgets(D, ["leads-total"]))).toBe(true);
    expect(withoutWidgets(D, ["leads-total", "leads-by-stage"]).widgets.map((w) => w.id)).toEqual(D.widgets.map((w) => w.id).filter((id) => id !== "leads-total" && id !== "leads-by-stage"));
  });

  it("an applied removal lays the rows out: empty rows close, old gaps too, the order stays, a row that lost a widget takes the default widths", () => {
    const w = (id: string, col: number, row: number, cw: number, h = 2) => ({ ...D.widgets[0]!, id, layout: { col, row, w: cw, h } });
    // rows in row form: three KPI cards, one in the middle, a KPI card in a gap row
    const doc = { ...D, widgets: [w("k1", 0, 1, 4), w("k2", 4, 1, 4), w("k3", 8, 1, 4), w("gone", 0, 3, 12), w("late", 0, 9, 12)] };
    const out = withoutWidgets(doc, ["gone", "k2"]);
    expect(out.widgets.map((x) => [x.id, x.layout.col, x.layout.row, x.layout.w, x.layout.h])).toEqual([["k1", 0, 0, 6, 2], ["k3", 6, 0, 6, 2], ["late", 0, 2, 12, 2]]);
    // nothing removed: every row keeps its widths and height, the gaps close
    expect(withoutWidgets(doc, []).widgets.map((x) => [x.layout.row, x.layout.w])).toEqual([[0, 4], [0, 4], [0, 4], [2, 12], [4, 12]]);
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

describe("ideas under an answer about the data", () => {
  it("recognises the closed list of phrases, ignoring case and punctuation", () => {
    for (const q of ["What data this source has?", "what’s in the source", "Whats in the source?", "so, WHICH tables are there", "What can I build?", "what can you show me", "What can I ask"]) expect(asksAboutData(q), q).toBe(true);
  });
  it("ignores other questions", () => {
    for (const q of ["show revenue by month", "what database is this", "Які дані тут є?", "whatdata"]) expect(asksAboutData(q), q).toBe(false);
  });
  it("drops what the dashboard shows (case and spaces ignored) and keeps at most three in order", () => {
    const s = ["Total mrr", "Mrr per month", "Churned accounts by plan", "Latest metrics", "More"].map((text) => ({ text }));
    expect(dataIdeas(s, [" total MRR "])).toEqual(["Mrr per month", "Churned accounts by plan", "Latest metrics"]);
    expect(dataIdeas(s.slice(0, 1), ["Total mrr"])).toEqual([]);
  });
});

describe("Retry after a source failure", () => {
  it("is shown for source_unreachable and query_timeout, not for source_error or a rejected query", async () => {
    const { requestFailureOf } = await import("../src/chat/model.js");
    const { ApiError } = await import("../src/api.js");
    const f = (status: number, code: string) => requestFailureOf(new ApiError(status, code), {}).retry;
    expect(f(502, "source_unreachable")).toBe(true);
    expect(f(504, "query_timeout")).toBe(true);
    expect(f(502, "source_error")).toBe(false);
    expect(f(422, "query_rejected")).toBe(false);
    expect(f(500, "internal")).toBe(true);
  });
});

describe("model failure texts by cause", () => {
  it.each([
    ["provider_http_error", 401, MODEL_KEY_REFUSED, false],
    ["provider_http_error", 403, MODEL_KEY_REFUSED, false],
    ["provider_http_error", 429, MODEL_RATE_LIMITED, true],
    ["provider_http_error", 500, MODEL_PROVIDER_DOWN, true],
    ["provider_http_error", 503, MODEL_PROVIDER_DOWN, true],
    ["provider_http_error", 529, MODEL_PROVIDER_DOWN, true],
    ["provider_http_error", 400, modelRefused(400), false],
    ["provider_http_error", 402, modelRefused(402), false],
    ["provider_http_error", 404, modelRefused(404), false],
    ["provider_http_error", 302, modelRefused(302), false],
    ["provider_http_error", undefined, CHAT_FAILED, true],
    ["model_not_found", undefined, MODEL_NOT_FOUND, false],
    ["invalid_config", undefined, MODEL_BAD_CONFIG, false],
    ["provider_bad_response", undefined, MODEL_PROVIDER_DOWN, true],
    ["provider_timeout", undefined, "The model took too long to answer.", true],
    ["answer_cut_off", undefined, "The answer was too long for the model and was cut off. Ask for less, or one thing at a time.", false],
    ["no_such_code", undefined, CHAT_FAILED, true],
  ])("%s %s", (code, status, message, retry) => {
    expect(modelFailureOf(code, status)).toEqual({ message, retry });
  });

  it("the texts are the issue's, word for word", () => {
    expect(MODEL_RATE_LIMITED).toBe("The model provider is limiting requests right now. Wait a minute and try again. Nothing was changed.");
    expect(modelRefused(402)).toBe("The model provider refused the request (HTTP 402). An admin can check the provider account and key. Nothing was changed.");
  });
});
