import { act, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FindingDetailView, FindingGroupView, ValueRuleView } from "../src/types.js";
import { layoutOf, nameError } from "../src/chat/findings.js";
import { columnsRead, filteredRule, markerOf, ruleLine, rulesOf } from "../src/value-rules.js";
import { removalText } from "../src/remove-rules-dialog.js";
import { useValueRulesState, type ValueRulesState } from "../src/value-rules.js";
import { D, EMPTY_ID, emptyDashboardApi, fakeApi, renderApp, SRC } from "./helpers.js";
import { answerAll, renderCanvas, viewport } from "./canvas-helpers.js";

const real = window.matchMedia;
beforeEach(() => {
  window.localStorage.clear();
  viewport(1440);
});
afterEach(() => {
  window.matchMedia = real;
  vi.restoreAllMocks();
});

const group = (name: string, rows: number, extra: Partial<FindingGroupView> = {}): FindingGroupView => ({
  name,
  rows,
  values: [{ value: name, rows: rows - 1 }, { value: `${name.toLowerCase()} `, rows: 1 }],
  changeRows: 1,
  status: "pending",
  ...extra,
});
const finding = (groups: FindingGroupView[], extra: Partial<FindingDetailView> = {}): FindingDetailView => ({ codeMade: true, kind: "merge", table: "leads", column: "city", rows: 1000, open: true, groups, ...extra });
const many = (n: number) => Array.from({ length: n }, (_, i) => group(`G${i}`, 100 - i));
const labels = (d: FindingDetailView, o = { canAct: true, reviewing: false }) =>
  layoutOf(d, o).flatMap((b) => (b.kind === "actions" ? b.buttons.map((x) => x.label) : b.kind === "line" ? [b.text] : b.kind === "card" ? [`card ${b.name}`, ...b.buttons.map((x) => x.label)] : [b.headline, ...b.buttons.map((x) => x.label)]));

describe("the layout of a finding", () => {
  it("other dashboards: a line above the merge buttons of an open finding", () => {
    expect(labels(finding([group("Kyiv", 11)], { open: true, others: 1 }))[0]).toBe("The numbers will also change in 1 other dashboard.");
    expect(labels(finding(many(12), { open: true, others: 2 }))).toContain("The numbers will also change in 2 other dashboards.");
    expect(labels(finding([group("Kyiv", 11)], { open: true, others: 0 }))[0]).toBe("card Kyiv");
  });

  it("groups merged in another dashboard fold into one line, with no card and no button", () => {
    const gone = { status: "merged" as const, elsewhere: true };
    expect(labels(finding([group("Kyiv", 11, gone)], { others: 1 }))).toEqual(["Merged in another dashboard."]);
    expect(labels(finding([group("Kyiv", 11, gone), group("Lviv", 5)], { open: true }))).toEqual(["Merged in another dashboard.", "card Lviv", "Keep separate", "Edit name", "Merge"]);
  });

  it("one group: a full card with Keep separate, Edit name and Merge", () => {
    expect(labels(finding([group("Kyiv", 11)]))).toEqual(["card Kyiv", "Keep separate", "Edit name", "Merge"]);
  });

  it("a suggestion of a model: one card with the AI note in place of the difference note, no bulk buttons", () => {
    const l = layoutOf(finding([group("Kyiv", 11)], { origin: "ai" }), { canAct: true, reviewing: false });
    const c = l[0]!;
    expect(c.kind === "card" && c.note).toBe("Suggested by AI. These may be the same place.");
    expect(labels(finding([group("Kyiv", 11)], { origin: "ai" }))).toEqual(["card Kyiv", "Keep separate", "Edit name", "Merge"]);
  });

  it("three groups: three cards and Merge all 3", () => {
    expect(labels(finding(many(3)))).toEqual(["card G0", "Keep separate", "Edit name", "Merge", "card G1", "Keep separate", "Edit name", "Merge", "card G2", "Keep separate", "Edit name", "Merge", "Merge all 3"]);
  });

  it("twelve groups: compact cards, the rest in a line, and three actions", () => {
    const l = layoutOf(finding(many(12)), { canAct: true, reviewing: false });
    expect(l.filter((b) => b.kind === "card" && b.variant === "compact")).toHaveLength(3);
    expect(labels(finding(many(12))).slice(-4)).toEqual(["9 more groups · 9 rows to change", "Keep separate", "Review each", "Merge all 12"]);
  });

  it("forty-seven groups: one summary with the share, and the cap and partial lines", () => {
    const s = layoutOf(finding(many(47), { rows: 9262 }), { canAct: true, reviewing: false })[0]!;
    expect(s.kind === "summary" && s.headline).toMatch(/^47 groups · [\d,]+ rows · \d+%$/);
    expect(s.kind === "summary" && s.more).toBe("and 44 more");
    const c = layoutOf(finding(many(47), { rows: 9262, more: true, partial: true }), { canAct: true, reviewing: false })[0]!;
    expect(c.kind === "summary" && c.headline).toMatch(/^50\+ groups · .* of the rows read$/);
    expect(c.kind === "summary" && c.limit).toContain("first 100,000 rows");
    expect(labels(finding(many(47)))).toContain("Review top 5");
  });

  it("a share below one percent reads <1%", () => {
    const s = layoutOf(finding(many(21), { rows: 10_000_000 }), { canAct: true, reviewing: false })[0]!;
    expect(s.kind === "summary" && s.headline.endsWith("<1%")).toBe(true);
  });

  it("no buttons for an older finding or a viewer", () => {
    expect(labels(finding([group("Kyiv", 11)]), { canAct: false, reviewing: false })).toEqual(["card Kyiv"]);
  });

  it("a review leaves a line per decision and shows the next group", () => {
    const g = many(12);
    g[0]!.status = "merged";
    g[1]!.status = "kept";
    expect(labels(finding(g))).toEqual(["Merged 2 spellings as “G0”.", "“G1” · 2 spellings · kept separate", "card G2", "Keep separate", "Edit name", "Merge"]);
  });

  it("Review top 5 ends with what is left and Merge the rest", () => {
    const g = many(47);
    for (let i = 0; i < 5; i++) g[i]!.status = "merged";
    const l = labels(finding(g));
    expect(l.at(-3)).toBe("42 groups left, 42 rows to change");
    expect(l.slice(-2)).toEqual(["Keep separate", "Merge the rest"]);
  });

  it("everything decided is lines only", () => {
    const g = many(2);
    g.forEach((x) => (x.status = "merged"));
    expect(labels(finding(g))).toEqual(["Merged 2 spellings as “G0”.", "Merged 2 spellings as “G1”."]);
  });

  it("a new spelling of a merged value: Keep separate and Add to", () => {
    expect(labels(finding([group("Kyiv", 3, { add: "r1", values: [{ value: "KYIV ", rows: 3 }] })], { kind: "add" }))).toEqual(["card Kyiv", "Keep separate", "Add to “Kyiv”"]);
  });

  it("a cut group says that only the listed spellings are merged", () => {
    const b = layoutOf(finding([group("Kyiv", 11, { more: true })]), { canAct: true, reviewing: false })[0]!;
    expect(b.kind === "card" && b.note).toContain("Only the 20 spellings listed are merged.");
  });

  it("a name is 1 to 100 characters with no control character", () => {
    expect(nameError("Kyiv")).toBeUndefined();
    expect(nameError("  ")).toBeTruthy();
    expect(nameError("a".repeat(101))).toBeTruthy();
    expect(nameError("a\nb")).toBeTruthy();
  });
});

const RULE: ValueRuleView = { id: "r1", table: "leads", column: "stage", name: "Won", values: [{ value: "won", rows: 3 }, { value: "WON", rows: 2 }], active: true, actor: { id: "u1", kind: "user", label: "Ada" }, createdAt: "2026-12-01T10:00:00.000Z", renamed: false, renamedBy: null, dashboards: 0 };

describe("the rules of a widget", () => {
  it("the columns a widget reads, its marker and its Choices line", () => {
    const bar = D.widgets.find((w) => w.id === "leads-by-stage")!;
    expect(columnsRead(bar.query).map((c) => c.column).sort()).toEqual(["created_at", "stage"]);
    expect(rulesOf([RULE, { ...RULE, id: "r2", active: false }], "leads", "stage")).toHaveLength(1);
    expect(markerOf(RULE)?.spellings).toHaveLength(2);
    expect(markerOf({ ...RULE, values: [] })).toBeUndefined();
    expect(ruleLine("stage", [RULE])).toBe("“stage”: 2 spellings merged as “Won”.");
    expect(ruleLine("stage", [RULE, { ...RULE, id: "r2" }])).toBe("“stage”: 2 groups merged, 4 spellings in all.");
    expect(ruleLine("stage", [RULE, { ...RULE, id: "r2", renamed: true }])).toBe("“stage”: 2 groups merged, 1 renamed");
  });

  it("the marker says who merged or renamed, and links to the list", () => {
    const me = { kind: "user", role: "editor", label: "Ada@x.test" } as never;
    expect(markerOf(RULE, { me })?.byline).toBe("Merged by you");
    expect(markerOf(RULE)?.byline).toBe("Merged by Ada");
    expect(markerOf({ ...RULE, actor: null })?.byline).toBe("Merged manually");
    const renamed = markerOf({ ...RULE, renamed: true, renamedBy: { id: "u2", kind: "user", label: "Ben" } }, { sourceId: "s1" });
    expect(renamed).toMatchObject({ title: "Renamed from won", byline: "Renamed by Ben", listHref: "#/sources/s1?table=leads&column=stage" });
    expect(markerOf({ ...RULE, renamed: true })?.byline).toBe("Renamed manually");
  });

  it("the removal dialog says what comes back, how many dashboards and what stays", () => {
    const email = { ...RULE, values: [{ value: "email", rows: 2 }, { value: "email ", rows: 1 }] };
    expect(removalText([email], 2, true)).toBe("“email” and “email ” will show as separate values again. The numbers will change in 2 dashboards. Your file stays as it is.");
    expect(removalText([{ ...RULE, values: [{ value: "a", rows: 1 }] }], 0, false)).toBe("“a” will show again as stored. Your database stays as it is.");
    expect(removalText([RULE, RULE], 1, true)).toBe("They will show as separate values again. The numbers will change in 1 dashboard. Your file stays as it is.");
    expect(removalText([{ ...RULE, active: false }], 3, true)).toBe("Your file stays as it is.");
  });

  it("a bulk pick leaves no line; decisions one at a time do", () => {
    const g = many(3);
    g.forEach((x) => Object.assign(x, { status: "merged", bulk: true }));
    expect(labels(finding(g))).toEqual([]);
    delete g[0]!.bulk;
    expect(labels(finding(g))).toEqual(["Merged 2 spellings as “G0”."]);
  });

  it("a KPI that filters on a merged value has the rule", () => {
    const q = { ...D.widgets[0]!.query, filters: [{ field: "stage", op: "eq", value: "Won" }] } as never;
    expect(filteredRule(q, [RULE])?.id).toBe("r1");
    expect(filteredRule(q, [{ ...RULE, name: "Lost" }])).toBeUndefined();
  });
});

const state = (rules: ValueRuleView[], changed = vi.fn()): ValueRulesState => ({ sourceId: "s1", rules, ready: true, changed, revision: () => 0 });

describe("markers on the canvas", () => {
  it("a bar of a merged value has the marker, an unmerged one has none", async () => {
    const api = fakeApi();
    answerAll(api);
    renderCanvas(api, { rules: state([{ ...RULE, name: "won" }]) });
    const chart = await screen.findByRole("region", { name: "Leads by stage" });
    await waitFor(() => expect(chart.querySelector('[data-state="ready"]')).toBeTruthy());
    // the fixture's stages are new, qualified, won, lost: only `won` is a name that a rule made
    expect(chart.querySelectorAll(".pl-merged-marker")).toHaveLength(1);
  });

  it("results do not paint before the rules are known, and then paint with their markers", async () => {
    const api = fakeApi();
    answerAll(api);
    const rules = { ...state([{ ...RULE, name: "won" }]), ready: false };
    const { update } = renderCanvas(api, { rules });
    await api.waitForCalls("POST", "/api/v1/dashboards/d1/widgets/leads-by-stage/run");
    const chart = await screen.findByRole("region", { name: "Leads by stage" });
    // the run has answered, the rules have not: no data on screen, so no marker can come later
    await new Promise((r) => setTimeout(r, 50));
    expect(chart.querySelector('[data-state="ready"]')).toBeNull();
    update({ rules: { ...rules, ready: true } });
    await waitFor(() => expect(chart.querySelector('[data-state="ready"]')).toBeTruthy());
    expect(chart.querySelectorAll(".pl-merged-marker")).toHaveLength(1);
  });

  it("a failed read of the rules is ready with none, and a slow one stops holding the results", async () => {
    const failed = renderHook(() => useValueRulesState("s1", () => Promise.reject(new Error("x"))));
    await waitFor(() => expect(failed.result.current.ready).toBe(true));
    expect(failed.result.current.rules).toEqual([]);
    vi.useFakeTimers();
    try {
      const slow = renderHook(() => useValueRulesState("s1", () => new Promise(() => {})));
      expect(slow.result.current.ready).toBe(false);
      await act(async () => { await vi.advanceTimersByTimeAsync(2600); });
      expect(slow.result.current.ready).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a change counts for the widgets only when the re-read list has it, so the marker goes with the value", async () => {
    const read = vi.fn(async () => ({ rules: [RULE] }));
    const h = renderHook(() => useValueRulesState("s1", read));
    await waitFor(() => expect(h.result.current.rules).toHaveLength(1));
    let release = () => {};
    read.mockImplementationOnce(() => new Promise((r) => (release = () => r({ rules: [] }))));
    act(() => h.result.current.changed("leads", "stage"));
    // the read is on its way: the widgets are not told to run again, and the marker still stands
    expect(h.result.current.revision("leads", "stage")).toBe(0);
    expect(h.result.current.rules).toHaveLength(1);
    await act(async () => release());
    // one render has both the list without the rule and the new revision
    expect(h.result.current.rules).toEqual([]);
    expect(h.result.current.revision("leads", "stage")).toBe(1);
  });

  it("after an Undo the marker and the merged label go in one paint: no frame shows a marker with the plain spellings, or the merged label without its marker", async () => {
    const api = fakeApi();
    let undone = false;
    // the server's answers: with the rule the stage is `won`, after the Undo the raw spellings `WON` and `Won`
    api.on("POST", "/api/v1/dashboards/d1/widgets/leads-by-stage/run", () => ({
      body: { columns: [{ alias: "stage", kind: "dimension", type: "text" }, { alias: "lead_count", kind: "measure", type: "number" }], rows: undone ? [{ stage: "WON", lead_count: 3 }, { stage: "Won", lead_count: 2 }] : [{ stage: "won", lead_count: 5 }], rowCount: 1, truncated: false, durationMs: 1, sql: "SELECT 2", params: [] },
    }));
    for (const id of ["leads-total", "leads-per-month", "recent-leads"]) api.on("POST", `/api/v1/dashboards/d1/widgets/${id}/run`, () => ({ status: 500, body: { error: "x" } }));
    let list = [{ ...RULE, name: "won" }];
    let state!: ValueRulesState;
    renderCanvas(api, { read: async () => ({ rules: [...list] }), onRules: (s) => (state = s) });
    const chart = await screen.findByRole("region", { name: "Leads by stage" });
    await waitFor(() => expect(chart.querySelectorAll(".pl-merged-marker")).toHaveLength(1));
    // every change of the DOM is a frame the person could see
    const bad: string[] = [];
    const look = () => {
      const labels = [...chart.querySelectorAll(".pl-bar-row__text")].map((e) => e.textContent);
      const markers = chart.querySelectorAll(".pl-merged-marker").length;
      if (markers > 0 && labels.some((l) => l === "WON" || l === "Won")) bad.push(`marker with ${labels}`);
      if (labels.includes("won") && markers === 0) bad.push("merged label without marker");
    };
    const watch = new MutationObserver(look);
    watch.observe(chart, { subtree: true, childList: true, characterData: true, attributes: true });
    // what the server does at the revert: the rule is gone, then the page is told
    undone = true;
    list = [];
    act(() => state.changed("leads", "stage"));
    await waitFor(() => expect(chart.textContent).toContain("WON"));
    watch.disconnect();
    expect(chart.querySelectorAll(".pl-merged-marker")).toHaveLength(0);
    expect(bad).toEqual([]);
  });

  it("the Choices row of a merged column has Change and Undo; Undo asks first", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("DELETE", "/api/v1/sources/s1/value-rules/r1", { status: 204 });
    const changed = vi.fn();
    const { user } = renderCanvas(api, { role: "editor", rules: state([RULE], changed) });
    await waitFor(() => expect(screen.getByRole("region", { name: "Leads by stage" }).querySelector('[data-state="ready"]')).toBeTruthy());
    await user.click(screen.getByRole("button", { name: "Show query for Leads by stage" }));
    const panel = screen.getByRole("complementary", { name: "Leads by stage" });
    const row = within(panel).getByText("“stage”: 2 spellings merged as “Won”.").closest("li")!;
    expect(within(row).getByText("You")).toBeTruthy();
    expect(within(row).queryByRole("button", { name: /^Show/ })).toBeNull();
    expect(within(row).getByRole("button", { name: /^Change/ })).toBeTruthy();
    await user.click(within(row).getByRole("button", { name: /^Undo/ }));
    const dialog = await screen.findByRole("alertdialog", { name: "Remove the rule “Won”?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(api.callsTo("DELETE", "/api/v1/sources/s1/value-rules/r1")).toHaveLength(0);
    await user.click(within(row).getByRole("button", { name: /^Undo/ }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove rule" }));
    await waitFor(() => expect(changed).toHaveBeenCalledWith("leads", "stage"));
    expect(api.callsTo("DELETE", "/api/v1/sources/s1/value-rules/r1")).toHaveLength(1);
  });

  it("an assumption with a spellings entry is hidden while its column has a rule, and listed again without it (value-rules-in-prompt)", async () => {
    const bar = D.widgets.find((w) => w.id === "leads-by-stage")!;
    const dashboard = { ...D, widgets: D.widgets.map((w) => (w.id === bar.id ? { ...w, assumptions: ["Counts leads per stage", "Stage names are used as stored", "Old line about spellings"], spellings: [{ assumption: 1, column: "stage" }] } : w)) } as typeof D;
    for (const [rules, shown] of [[[RULE], false], [[], true], [[{ ...RULE, column: "other" }], true]] as const) {
      const api = fakeApi();
      answerAll(api);
      const { user, unmount } = renderCanvas(api, { role: "editor", dashboard, rules: state([...rules]) });
      await waitFor(() => expect(screen.getByRole("region", { name: "Leads by stage" }).querySelector('[data-state="ready"]')).toBeTruthy());
      await user.click(screen.getByRole("button", { name: "Show query for Leads by stage" }));
      const panel = within(screen.getByRole("complementary", { name: "Leads by stage" }));
      expect(panel.getByText("Counts leads per stage")).toBeTruthy();
      expect(panel.getByText("Old line about spellings")).toBeTruthy();
      expect(panel.queryByText("Stage names are used as stored") !== null).toBe(shown);
      unmount();
    }
  });

  it("hides by index and waits for the rules: two equal sentences are not both hidden, and nothing is shown then removed (value-rules-in-prompt)", async () => {
    const bar = D.widgets.find((w) => w.id === "leads-by-stage")!;
    const same = "Stage names are used as stored";
    const dashboard = { ...D, widgets: D.widgets.map((w) => (w.id === bar.id ? { ...w, assumptions: [same, "Counts leads", same], spellings: [{ assumption: 0, column: "stage" }] } : w)) } as typeof D;
    for (const ready of [true, false]) {
      const api = fakeApi();
      answerAll(api);
      const { user, unmount } = renderCanvas(api, { role: "editor", dashboard, rules: { ...state([RULE]), ready } });
      if (ready) await waitFor(() => expect(screen.getByRole("region", { name: "Leads by stage" }).querySelector('[data-state="ready"]')).toBeTruthy());
      await user.click(screen.getByRole("button", { name: "Show query for Leads by stage" }));
      const panel = within(screen.getByRole("complementary", { name: "Leads by stage" }));
      expect(panel.queryAllByText(same)).toHaveLength(1); // index 0 has the entry (hidden, or held back while waiting); index 2 is the same sentence with no entry and stays
      expect(panel.queryByText("“stage”: 2 spellings merged as “Won”.") !== null).toBe(ready);
      unmount();
    }
  });

  it("a viewer sees the row and Show only", async () => {
    const api = fakeApi();
    answerAll(api);
    const { user } = renderCanvas(api, { role: "viewer", rules: state([RULE]) });
    await waitFor(() => expect(screen.getByRole("region", { name: "Leads by stage" }).querySelector('[data-state="ready"]')).toBeTruthy());
    await user.click(screen.getByRole("button", { name: "Show query for Leads by stage" }));
    const row = within(screen.getByRole("complementary", { name: "Leads by stage" })).getByText("“stage”: 2 spellings merged as “Won”.").closest("li")!;
    expect(within(row).getByRole("button", { name: /^Show/ })).toBeTruthy();
    expect(within(row).queryByRole("button", { name: /^(Change|Undo)/ })).toBeNull();
  });
});

const chat = `/api/v1/dashboards/${EMPTY_ID}/chat`;
const at = "2026-12-11T10:00:00.000Z";
const trace = { model: "m", promptIds: ["chat@1"] };

function findingMessage(d: FindingDetailView, id = "f1") {
  return { id, role: "assistant", text: "In “city” I found 4 spellings of one value. Merge them?", at, outcome: "propose_merge", detail: d };
}

describe("a finding in the chat", () => {
  async function opened(detail: FindingDetailView) {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    emptyDashboardApi(api);
    answerAll(api, EMPTY_ID);
    api.on("GET", chat, { body: { version: 1, messages: [findingMessage(detail)] } });
    api.on("GET", "/api/v1/sources/s1/value-rules", { body: { rules: [] } });
    const view = renderApp(api, { hash: `#/dashboards/${EMPTY_ID}` });
    await screen.findByRole("group", { name: /Kyiv/ });
    return { api, ...view };
  }
  const d1 = () => finding([group("Kyiv", 11)]);

  it("Merge sends the pick, then shows the result lines and the version", async () => {
    const { api, user } = await opened(d1());
    const done = { ...findingMessage(finding([group("Kyiv", 11, { status: "merged" })])) };
    api.on("POST", `${chat}/finding`, {
      body: {
        status: "ok",
        version: 2,
        user: { id: "u9", role: "user", text: "Merge", at },
        assistant: { id: "a9", role: "assistant", text: "Merged 2 spellings of “city” as “Kyiv”.", at, outcome: "merged", version: 2, detail: { codeMade: true, table: "leads", column: "city", groups: 1, spellings: 2, rows: ["city · 2 spellings — merged"] } },
        finding: done,
        trace,
      },
    });
    // the history is read again after a pick
    api.on("GET", chat, { body: { version: 2, messages: [done] } });
    const panel = screen.getByRole("complementary", { name: "Ask AI" });
    expect(within(panel).getByRole("button", { name: "Keep separate" })).toBeTruthy();
    expect(within(panel).getByRole("button", { name: "Edit name" })).toBeTruthy();
    await user.click(within(panel).getByRole("button", { name: "Merge" }));
    expect(await within(panel).findByText("Merged 2 spellings of “city” as “Kyiv”.")).toBeTruthy();
    expect(api.callsTo("POST", `${chat}/finding`)[0]!.body).toEqual({ messageId: "f1", action: "merge", groups: [0] });
    expect(within(panel).getByText("city · 2 spellings")).toBeTruthy();
    expect(within(panel).getByText("merged")).toBeTruthy();
    // the card has no buttons any more: its group is decided
    expect(within(panel).queryByRole("button", { name: "Merge" })).toBeNull();
    expect(within(panel).getByText("Merged 2 spellings as “Kyiv”.")).toBeTruthy();
  });

  it("Edit name opens the field inside the card and Merge sends the name", async () => {
    const { api, user } = await opened(d1());
    api.on("POST", `${chat}/finding`, { status: 409, body: { error: "finding_decided" } });
    const panel = screen.getByRole("complementary", { name: "Ask AI" });
    await user.click(within(panel).getByRole("button", { name: "Edit name" }));
    const field = within(panel).getByLabelText("Name shown on charts");
    await user.clear(field);
    await user.type(field, "Kyiv city");
    await user.click(within(panel).getByRole("button", { name: "Merge" }));
    await waitFor(() => expect(api.callsTo("POST", `${chat}/finding`)).toHaveLength(1));
    expect(api.callsTo("POST", `${chat}/finding`)[0]!.body).toEqual({ messageId: "f1", action: "merge", groups: [0], names: { 0: "Kyiv city" } });
  });

  it("a taken name keeps the field open with the server's line until the text changes", async () => {
    const { api, user } = await opened(d1());
    const message = "“Email” is already a value here. Choose another name.";
    api.on("POST", `${chat}/finding`, { status: 409, body: { error: "name_taken", message } });
    const panel = screen.getByRole("complementary", { name: "Ask AI" });
    await user.click(within(panel).getByRole("button", { name: "Edit name" }));
    const field = within(panel).getByLabelText("Name shown on charts");
    await user.clear(field);
    await user.type(field, "Email");
    await user.click(within(panel).getByRole("button", { name: "Merge" }));
    expect(await within(panel).findByText(message)).toBeTruthy();
    expect((field as HTMLInputElement).value).toBe("Email");
    await user.type(field, "s");
    expect(within(panel).queryByText(message)).toBeNull();
  });

  it("a 409 shows what the conversation holds now", async () => {
    const { api, user } = await opened(d1());
    api.on("POST", `${chat}/finding`, { status: 409, body: { error: "finding_decided" } });
    api.on("GET", chat, { body: { version: 2, messages: [findingMessage(finding([group("Kyiv", 11, { status: "merged" })]))] } });
    const panel = screen.getByRole("complementary", { name: "Ask AI" });
    await user.click(within(panel).getByRole("button", { name: "Merge" }));
    expect(await within(panel).findByText("Merged 2 spellings as “Kyiv”.")).toBeTruthy();
  });

  it("a viewer's finding is its text only", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    emptyDashboardApi(api);
    api.on("GET", chat, { body: { version: 1, messages: [findingMessage({ codeMade: true } as never)] } });
    renderApp(api, { hash: `#/dashboards/${EMPTY_ID}` });
    expect(await screen.findByText("In “city” I found 4 spellings of one value. Merge them?")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Merge" })).toBeNull();
  });
});

describe("the Value rules list of a source", () => {
  const P = "/api/v1/sources/s1";
  async function open(rules: ValueRuleView[], role = "admin") {
    const api = fakeApi();
    api.on("GET", P, { body: { ...SRC } });
    api.on("GET", `${P}/schema`, { body: { tables: [{ name: "leads", kind: "table", columns: [{ name: "city", type: "text", samples: ["Kyiv ", "kyiv", "lviv"] }] }], truncated: false } });
    api.on("GET", "/api/v1/settings", { body: { includeSamples: true, redactColumns: [], categoryValues: true, qualitySignals: true, model: { provider: "x" } } });
    api.on("GET", `${P}/value-rules`, { body: { rules } });
    api.on("GET", "/api/v1/session", { body: { ok: true, version: "1", actor: { kind: "token", role, label: "v" }, expiresAt: null } });
    const view = renderApp(api, { hash: "#/sources/s1" });
    return { api, ...view };
  }

  it("lists a table per column, and Remove rule in the menu asks first", async () => {
    const { api, user } = await open([RULE, { ...RULE, id: "r2", column: "city", name: "Kyiv", values: [{ value: "Kyiv ", rows: 1 }, { value: "kyiv", rows: 4 }] }]);
    api.on("DELETE", `${P}/value-rules/r1`, { status: 204 });
    const section = await screen.findByRole("region", { name: "Value rules" });
    expect(within(section).getAllByRole("table")).toHaveLength(2);
    const row = within(section).getByText("Won").closest("tr")!;
    expect(row.cells[1]!.textContent).toBe("won 3 · WON 2");
    expect(within(row).queryByRole("button", { name: /^Remove/ })).toBeNull();
    await user.click(within(row).getByRole("button", { name: "Actions for Won" }));
    await user.click(await screen.findByRole("menuitem", { name: "Remove rule" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Remove the rule “Won”?" });
    expect(api.callsTo("DELETE", `${P}/value-rules/r1`)).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Remove rule" }));
    await waitFor(() => expect(within(section).queryByText("Won")).toBeNull());
    expect(api.callsTo("DELETE", `${P}/value-rules/r1`)).toHaveLength(1);
  });

  it("a failed removal stays in the dialog and marks the row", async () => {
    const { api, user } = await open([RULE]);
    api.on("DELETE", `${P}/value-rules/r1`, { status: 500, body: { error: "x" } });
    const section = await screen.findByRole("region", { name: "Value rules" });
    await user.click(within(section).getByRole("button", { name: "Actions for Won" }));
    await user.click(await screen.findByRole("menuitem", { name: "Remove rule" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Remove rule" }));
    expect(await within(dialog).findByText("The change was not saved. Try again.")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(within(section).getByText("Won")).toBeTruthy();
    expect(within(section).getByText("The change was not saved. Try again.")).toBeTruthy();
  });

  it("Edit name patches the name", async () => {
    const { api, user } = await open([RULE]);
    api.on("PATCH", `${P}/value-rules/r1`, { body: { ...RULE, name: "Closed" } });
    const section = await screen.findByRole("region", { name: "Value rules" });
    await user.click(within(section).getByRole("button", { name: "Edit name: Won" }));
    const field = within(section).getByLabelText("Name shown on charts");
    await user.clear(field);
    await user.type(field, "Closed");
    await user.click(within(section).getByRole("button", { name: "Save" }));
    expect(await within(section).findByText("Closed")).toBeTruthy();
    expect(api.callsTo("PATCH", `${P}/value-rules/r1`)[0]!.body).toEqual({ name: "Closed" });
  });

  it("a taken name keeps the field open with the server's line until the text changes", async () => {
    const { api, user } = await open([RULE]);
    const message = "“email” is already a value here. Choose another name.";
    api.on("PATCH", `${P}/value-rules/r1`, { status: 409, body: { error: "name_taken", message } });
    const section = await screen.findByRole("region", { name: "Value rules" });
    await user.click(within(section).getByRole("button", { name: "Edit name: Won" }));
    const field = within(section).getByLabelText("Name shown on charts");
    await user.clear(field);
    await user.type(field, "email");
    await user.click(within(section).getByRole("button", { name: "Save" }));
    expect((await within(section).findByRole("alert")).textContent).toBe("“email” is already a value here. Choose another name, or merge them.");
    expect(within(section).queryByText("The change was not saved. Try again.")).toBeNull();
    await user.type(field, "s");
    expect(within(section).queryByRole("alert")).toBeNull();
  });

  it("active rules of one column with exactly the same name are marked", async () => {
    await open([RULE, { ...RULE, id: "r2" }, { ...RULE, id: "r3", name: "won" }, { ...RULE, id: "r4", column: "city" }]);
    const section = await screen.findByRole("region", { name: "Value rules" });
    expect(within(section).getAllByText(/Same name as another rule\. Their rows are counted together\./)).toHaveLength(2);
  });

  it("a rule whose column is gone is marked and has the menu only", async () => {
    await open([{ ...RULE, active: false }]);
    const section = await screen.findByRole("region", { name: "Value rules" });
    expect(within(section).getByText(/column not in the source/)).toBeTruthy();
    expect(within(section).queryByRole("button", { name: /^Edit name/ })).toBeNull();
    expect(within(section).getByRole("button", { name: "Actions for Won" })).toBeTruthy();
  });

  it("no rule, no section; a viewer sees no button", async () => {
    await open([]);
    await screen.findByText("leads");
    expect(screen.queryByRole("region", { name: "Value rules" })).toBeNull();
    cleanupDom();
    await open([RULE], "viewer");
    const section = await screen.findByRole("region", { name: "Value rules" });
    expect(within(section).queryByRole("button")).toBeNull();
  });

  it("sample values quote a spelling with an invisible difference", async () => {
    const { user } = await open([]);
    await user.click(await screen.findByRole("switch", { name: "Show sample values" }));
    expect(await screen.findByText(/"Kyiv "/)).toBeTruthy();
  });
});

import { cleanup } from "@testing-library/react";
const cleanupDom = () => cleanup();
