import { ROWS_ADDS } from "./tester-answer-coverage-lines.js";
import { describe, expect, it } from "vitest";
import { SNAPSHOT_ADDS } from "./tester-snapshot-measures-lines.js";
import * as model from "../src/index.js";
import { createScriptedProvider, describeCatalog, editWidget, generateDashboard, type BuildPromptInput, type PromptId, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";
import { EXAMPLE_DASHBOARD, SCHEMA, SOURCE, REQUEST, clone, edited, json } from "./helpers.js";

/*
 * Black-box tests of widget-rows (prompt-builder "The catalog description", "Prompt versions of widget-rows", "Size bounds after widget-rows";
 * dashboard-generation "Per-widget outcomes"; widget-editing "Validation of the replacement"), written by the tester from the spec text only.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const M = model as Any;

const LAYOUT =
  'Layout: widgets sit in rows of 1 to 4 that fill the 12 columns and share one height; widgets with the same "row" are one row, in the order of "col"; w is a widget\'s share of the 12 columns and h its row\'s height in rows; the app sets the sizes, so change w or h, or move a widget, only when the request asks; a new widget goes below the others unless the request names a place, and joins a row by taking its "row"; at most 24 widgets.';

const PLAIN: SchemaInput = {
  namespace: "s",
  tables: [
    { name: "t", columns: [{ name: "a", type: "number" }] },
    { name: "u", columns: [{ name: "b", type: "text" }] },
  ],
} as Any;
const SIG = [{ ...PLAIN.tables[0]!, rows: 5 }, PLAIN.tables[1]!];
const REL = [{ name: "t_u_fk", from: "t", to: "u" }];
const FAM: Record<string, SchemaInput> = {
  plain: PLAIN,
  relations: { ...PLAIN, relations: REL } as Any,
  checks: { ...PLAIN, tables: SIG } as Any,
  both: { ...PLAIN, tables: SIG, relations: REL } as Any,
};
const FAMS = Object.keys(FAM);
const widget = {
  id: "w1",
  component: "BarChart",
  props: { title: "x" },
  query: {
    source: "s",
    table: "t",
    measures: [],
    dimensions: [],
    filters: [],
    orderBy: [],
    limit: 10,
  },
  layout: { col: 0, row: 0, w: 4, h: 3 },
  confidence: 1,
};
const rep = { previousOutput: "{}", issues: [] };
const INPUT: Record<string, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "x" },
  repair: { kind: "repair", request: "x", ...rep },
  edit: { kind: "edit", instruction: "x", widget, others: [] },
  "edit-repair": { kind: "edit-repair", instruction: "x", widget, others: [], ...rep },
  chat: { kind: "chat", request: "x", history: [], dashboardTitle: "D", widgets: [] },
  "chat-scoped": { kind: "chat", request: "x", history: [], widget, others: [] },
  "chat-repair": {
    kind: "chat-repair",
    request: "x",
    history: [],
    dashboardTitle: "D",
    widgets: [],
    ...rep,
  },
};
const SHAPES = Object.keys(INPUT);
const GENS = ["generate", "repair", "edit", "edit-repair"];
const build = (s: string, f: string, p: number) =>
  buildPrompt({
    ...INPUT[s],
    schema: FAM[f]!,
    source: "s",
    priorClarifications: p,
  } as BuildPromptInput);
const sys = (s: string, f: string, p: number) => build(s, f, p).messages[0]!.content;
const count = (t: string, sub: string) => t.split(sub).length - 1;
const rows = SHAPES.flatMap((s) => FAMS.flatMap((f) => [0, 1, 2].map((p) => [s, f, p] as const)));

describe("the catalog description of widget-rows", () => {
  const text = describeCatalog();
  it("starts with the layout line word for word, once", () => {
    expect(text.startsWith(`${LAYOUT}\n\nComponent KpiCard:`)).toBe(true);
    expect(count(text, "Layout:")).toBe(1);
  });
  it("the layout line takes its numbers from the rules and holds no old wording", () => {
    expect(LAYOUT).toContain("rows of 1 to 4");
    expect(text).not.toContain("widgets must not overlap");
    expect(text).not.toContain("rows 0..199");
    expect(text).not.toContain("sizes are columns x rows");
  });
  it("the sizes: 2x2 to 12x8 for KpiCard, 3x3 to 12x8 for the other row components, 2x1 to 6x2 for Filter", () => {
    const size = (name: string) =>
      text
        .split("\n\n")
        .find((b) => b.startsWith(`Component ${name}:`))!
        .split("\n")[1]!;
    expect(size("KpiCard")).toMatch(/^ {2}size 2x2 to 12x8; measures 1;/);
    for (const n of ["LineChart", "BarChart", "DataTable"])
      expect(size(n), n).toMatch(/^ {2}size 3x3 to 12x8; /);
    expect(size("Filter")).toMatch(/^ {2}size 2x1 to 6x2; /);
    expect(text).not.toContain("size 2x2 to 4x3");
    expect(text).not.toContain("size 4x3");
    expect(text).not.toContain("to 12x12");
  });
  it("is 3 271 characters (2 941 before widget-rows)", () => {
    expect(text.length).toBe(3271);
    expect(text.length - 2941).toBe(330);
  });
  it("only the layout line and the four sizes differ from the text of 2 941 characters", () => {
    // 2 941 -> 3 271: the layout line and the four size lines are the only changes
    const OLD =
      "Layout: 12 columns, rows 0..199, sizes are columns x rows, widgets must not overlap, at most 24 widgets.";
    const oldText = text
      .replace(LAYOUT, OLD)
      .replace("size 2x2 to 12x8; measures 1;", "size 2x2 to 4x3; measures 1;")
      .replace("size 3x3 to 12x8; measures 1 to 4;", "size 4x3 to 12x8; measures 1 to 4;")
      .replace(
        "size 3x3 to 12x8; measures 1; dimensions 1 (no bucket)",
        "size 4x3 to 12x8; measures 1; dimensions 1 (no bucket)",
      )
      .replace("size 3x3 to 12x8; measures 0 to 12;", "size 4x3 to 12x12; measures 0 to 12;");
    expect(oldText.length).toBe(2941);
  });
  it("every system message holds the layout line once and no old wording", () => {
    for (const [s, f, p] of rows) {
      const t = sys(s, f, p);
      expect(count(t, LAYOUT), `${s}/${f}/${p}`).toBe(1);
      expect(t).not.toContain("widgets must not overlap");
      expect(t).not.toContain("rows 0..199");
    }
  });
});

describe("prompt versions of widget-rows", () => {
  const T: [string, number, number][] = [
    ["promptVersions", 211, 213],
    ["joinPromptVersions", 212, 214],
    ["signalPromptVersions", 213, 215],
    ["signalJoinPromptVersions", 214, 216],
    ["clarifyPromptVersions", 215, 221],
    ["clarifyJoinPromptVersions", 216, 222],
    ["clarifySignalPromptVersions", 217, 223],
    ["clarifySignalJoinPromptVersions", 218, 224],
  ];
  it.each(T)("the eight tables: %s", (n, g, c) =>
    expect(M[n]).toEqual({
      generate: g,
      repair: g,
      edit: g,
      "edit-repair": g,
      chat: c,
      "chat-repair": c,
    }),
  );
  it.each(FAMS)("%s: the ids built with a question allowed and with none", (f) => {
    const i = FAMS.indexOf(f);
    for (const p of [0, 1]) {
      for (const k of GENS) expect(build(k, f, p).id).toBe(`${k}@${215 + i}`);
      for (const k of ["chat", "chat-scoped"]) expect(build(k, f, p).id).toBe(`chat@${221 + i}`);
      expect(build("chat-repair", f, p).id).toBe(`chat-repair@${221 + i}`);
    }
    for (const k of GENS) expect(build(k, f, 2).id).toBe(`${k}@${211 + i}`);
    expect(build("chat", f, 2).id).toBe(`chat@${213 + i}`);
    expect(build("chat-repair", f, 2).id).toBe(`chat-repair@${213 + i}`);
  });
  it("the ids @111 to @114, @119 to @122 and chat @109 to @116 are no longer built", () => {
    const built = new Set<string>();
    for (const [s, f, p] of rows) built.add(build(s, f, p).id);
    for (const k of GENS)
      for (const n of [111, 112, 113, 114, 119, 120, 121, 122])
        expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
    for (const k of ["chat", "chat-repair"])
      for (let n = 109; n <= 116; n++) expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
  });
  it("PromptId keeps every earlier id and holds the new ones (checked by the compiler)", () => {
    const ids: PromptId[] = [
      "generate@1",
      "generate@111",
      "generate@114",
      "generate@119",
      "generate@122",
      "generate@123",
      "generate@126",
      "generate@127",
      "generate@130",
      "repair@123",
      "repair@130",
      "edit@123",
      "edit@130",
      "edit-repair@123",
      "edit-repair@130",
      "chat@1",
      "chat@109",
      "chat@116",
      "chat@117",
      "chat@120",
      "chat@121",
      "chat@124",
      "chat-repair@117",
      "chat-repair@124",
      "select@1",
      "select@2",
      "select@3",
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("select@3 is unchanged: the selection prompt has no catalog description", () => {
    expect(M.selectionPromptVersions).toEqual({ select: 3 });
  });
});

describe("size bounds after widget-rows", () => {
  // question allowed, plain / relations / checks / both
  const L0: Record<string, number[]> = {
    generate: [10889, 12591, 12212, 13914],
    repair: [9553, 11255, 10876, 12578],
    edit: [10872, 12574, 12195, 13897],
    "edit-repair": [9536, 11238, 10859, 12561],
    chat: [13716, 15448, 15039, 16771],
  };
  // snapshot-measures: every message is longer by the one line
  const L: Record<string, number[]> = Object.fromEntries(Object.entries(L0).map(([k, v]) => [k, v.map((n) => n + SNAPSHOT_ADDS + (k === "chat" ? ROWS_ADDS : 0))]));
  it.each(Object.keys(L))(
    "%s lengths, each 330 (+1 010 of value-rules-in-prompt, + the line of snapshot-measures) longer than after filter-line-scope",
    (s) => {
      for (const p of [0, 1]) expect(FAMS.map((f) => sys(s, f, p).length)).toEqual(L[s]);
      expect(sys("generate", "plain", 0).length - 330 - 1010 - SNAPSHOT_ADDS).toBe(9549);
      expect(sys("chat-scoped", "plain", 0).length - 330 - 1010 - SNAPSHOT_ADDS - ROWS_ADDS).toBe(12081);
    },
  );
  const B: Record<string, number[][]> = {
    generate: [
      [11743, 13918, 13446, 15621],
      [8725, 10900, 10428, 12603],
    ],
    repair: [
      [10238, 12413, 11941, 14116],
      [8725, 10900, 10428, 12603],
    ],
    edit: [
      [11741, 13916, 13444, 15619],
      [8732, 10907, 10435, 12610],
    ],
    "edit-repair": [
      [10236, 12411, 11939, 14114],
      [8732, 10907, 10435, 12610],
    ],
    chat: [
      [15136, 17374, 16839, 19077],
      [10520, 12758, 12223, 14461],
    ],
    "chat-scoped": [
      [14855, 17093, 16558, 18796],
      [10239, 12477, 11942, 14180],
    ],
    "chat-repair": [
      [13631, 15869, 15334, 17572],
      [10520, 12758, 12223, 14461],
    ],
  };
  it.each(SHAPES.flatMap((s) => FAMS.flatMap((f, i) => [0, 2].map((p) => [s, f, i, p] as const))))(
    "%s / %s: within 105 %% (snapshot-measures; 93.5 %% before) of the length before prompt-diet (%i, %i)",
    (s, f, i, p) => {
      expect(sys(s, f, p).length).toBeLessThanOrEqual(1.05 * B[s]![p === 0 ? 0 : 1]![i]!);
    },
  );
  it("records the room: generate plain 11 922, scoped chat plain 14 454", () => {
    expect(sys("generate", "plain", 0).length).toBe(10889 + SNAPSHOT_ADDS);
    expect(sys("chat-scoped", "plain", 0).length).toBe(13421 + SNAPSHOT_ADDS + ROWS_ADDS);
    expect(Math.floor(1.05 * 11743) - (10889 + SNAPSHOT_ADDS)).toBe(408);
    expect(Math.floor(1.05 * 14855) + ROWS_ADDS - (13421 + SNAPSHOT_ADDS + ROWS_ADDS)).toBe(1143);
  });
  it("promptLimits are unchanged", () => {
    expect(M.promptLimits.budgetChars).toBe(24500);
    expect(M.promptLimits.chatBudgetChars).toBe(24500);
  });
});

describe("positions: order in a model answer", () => {
  const D = EXAMPLE_DASHBOARD;
  const scripted = (...r: string[]) => createScriptedProvider({ responses: r as never });
  const gen = (provider: ReturnType<typeof scripted>) =>
    generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider } as never);
  it("an overlap is not an issue, not repaired, and the result is ok", async () => {
    const d = clone(D);
    d.widgets[2]!.layout = { col: 0, row: 3, w: 6, h: 3 };
    const p = scripted(json(d), json(d));
    const r = await gen(p);
    expect(r.status).toBe("ok");
    expect(p.calls).toHaveLength(1);
  });
  it("a layout that is too large is still an issue on that widget only", async () => {
    const d = clone(D);
    d.widgets[2]!.layout = { col: 0, row: 3, w: 6, h: 9 };
    const r = await gen(scripted(json(d), json(d)));
    expect(r.status).toBe("partial");
    if (r.status !== "partial") return;
    expect(r.widgets.map((w) => w.status)).toEqual(["ok", "ok", "error", "ok"]);
    expect(r.widgets[2]!.issues!.some((i) => i.code === "layout_too_large")).toBe(true);
    expect(r.widgets.flatMap((w) => w.issues ?? []).some((i) => i.code === "layout_overlap")).toBe(
      false,
    );
  });
  it("editing: an overlap is no issue, a layout that is too large is repaired once", async () => {
    const W2 = D.widgets[2]!;
    const overlap = scripted(json(edited(W2, { layout: { col: 0, row: 3, w: 6, h: 3 } })));
    const a = await editWidget({
      dashboard: D,
      widgetId: "leads-by-stage",
      instruction: "Move it",
      schema: SCHEMA,
      source: SOURCE,
      provider: overlap,
    } as never);
    expect(a.status).toBe("ok");
    expect(overlap.calls).toHaveLength(1);
    const big = scripted(json(edited(W2, { layout: { col: 0, row: 3, w: 6, h: 9 } })), json(W2));
    const b = await editWidget({
      dashboard: D,
      widgetId: "leads-by-stage",
      instruction: "Move it",
      schema: SCHEMA,
      source: SOURCE,
      provider: big,
    } as never);
    expect(b.status).toBe("ok");
    expect(big.calls).toHaveLength(2);
    const text = big.calls[1]!.messages[3]!.content;
    const issues = JSON.parse(
      text.slice(text.indexOf("<issues>\n") + 9, text.indexOf("\n</issues>")),
    ) as { code: string }[];
    expect(issues).toContainEqual(
      expect.objectContaining({ code: "layout_too_large", path: "/layout" }),
    );
    expect(issues.some((i) => i.code === "layout_overlap")).toBe(false);
  });
});
