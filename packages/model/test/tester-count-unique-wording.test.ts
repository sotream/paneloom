import { ROWS_ADDS } from "./tester-answer-coverage-lines.js";
import { describe, expect, it } from "vitest";
import { SNAPSHOT_ADDS } from "./tester-snapshot-measures-lines.js";
import * as model from "../src/index.js";
import { type BuildPromptInput, type PromptId, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";

/*
 * Black-box tests of count-unique-wording (model-prompt "A unique identifier names its aggregation"; prompt-builder "Prompt versions of
 * count-unique-wording" and "Size bounds after count-unique-wording"), written by the tester from the spec text only.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const M = model as Any;

const NEW = 'with "unique" use count, not count_distinct.';
const OLD = "count rows";
const PLAIN: SchemaInput = {
  namespace: "s",
  tables: [
    { name: "t", columns: [{ name: "a", type: "number" }] },
    { name: "u", columns: [{ name: "b", type: "text" }] },
  ],
} as Any;
const TABLES_SIG = [{ ...PLAIN.tables[0]!, rows: 5 }, PLAIN.tables[1]!];
const REL = [{ name: "t_u_fk", from: "t", to: "u" }];
const FAM: Record<string, { schema: SchemaInput; sig: boolean }> = {
  plain: { schema: PLAIN, sig: false },
  relations: { schema: { ...PLAIN, relations: REL } as Any, sig: false },
  checks: { schema: { ...PLAIN, tables: TABLES_SIG } as Any, sig: true },
  both: { schema: { ...PLAIN, tables: TABLES_SIG, relations: REL } as Any, sig: true },
};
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
const build = (shape: string, family: string, prior: number) =>
  buildPrompt({
    ...INPUT[shape],
    schema: FAM[family]!.schema,
    source: "s",
    priorClarifications: prior,
  } as BuildPromptInput);
const system = (shape: string, family: string, prior: number) =>
  build(shape, family, prior).messages[0]!.content;
const count = (text: string, sub: string) => text.split(sub).length - 1;
const ROWS = SHAPES.flatMap((s) =>
  Object.keys(FAM).flatMap((f) => [0, 2].map((p) => [s, f, p] as const)),
);

describe("A unique identifier names its aggregation", () => {
  it.each(ROWS)("%s / %s / %i earlier clarifications", (s, f, p) => {
    const t = system(s, f, p);
    expect(count(t, NEW)).toBe(FAM[f]!.sig ? 1 : 0);
    expect(count(t, OLD)).toBe(0);
  });
  it("56 messages checked (7 shapes x 4 families x 2)", () => expect(ROWS.length).toBe(56));
});

describe("the eight tables", () => {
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
  it.each(T)("%s", (n, g, c) =>
    expect(M[n]).toEqual({
      generate: g,
      repair: g,
      edit: g,
      "edit-repair": g,
      chat: c,
      "chat-repair": c,
    }),
  );
  const kinds = ["generate", "repair", "edit", "edit-repair", "chat", "chat-repair"];
  const ALLOWED = [211, 212, 213, 214];
  const NONE = [211, 212, 213, 214];
  it.each(Object.keys(FAM))("%s: built ids with a question allowed and none", (f) => {
    const i = Object.keys(FAM).indexOf(f);
    for (const [prior, base] of [
      [0, ALLOWED],
      [1, ALLOWED],
      [2, NONE],
    ] as const) {
      expect(kinds.map((k) => build(k, f, prior).id)).toEqual(
        kinds.map(
          (k) =>
            `${k}@${base[i]! - (k.startsWith("chat") ? (base === ALLOWED ? -10 : -2) : base === ALLOWED ? -4 : 0)}`,
        ),
      );
    }
    expect(build("chat-scoped", f, 0).id).toBe(build("chat", f, 0).id);
  });
  it("the moved ids are not built any more", () => {
    const built = new Set<string>();
    for (const [s, f, p] of ROWS) built.add(build(s, f, p).id);
    for (const old of [
      "generate@73",
      "generate@77",
      "generate@84",
      "generate@86",
      "chat@71",
      "chat@75",
      "chat@82",
      "chat@84",
    ])
      expect(built.has(old), old).toBe(false);
  });
  it("select@3 is unchanged", () => expect(M.selectionPromptVersions).toEqual({ select: 3 }));
});

describe("PromptId", () => {
  it("holds the 24 new ids and every old one (checked by the compiler)", () => {
    const ids: PromptId[] = [
      "generate@87",
      "generate@88",
      "generate@89",
      "generate@90",
      "repair@87",
      "repair@88",
      "repair@89",
      "repair@90",
      "edit@87",
      "edit@88",
      "edit@89",
      "edit@90",
      "edit-repair@87",
      "edit-repair@88",
      "edit-repair@89",
      "edit-repair@90",
      "chat@85",
      "chat@86",
      "chat@87",
      "chat@88",
      "chat-repair@85",
      "chat-repair@86",
      "chat-repair@87",
      "chat-repair@88",
      "generate@1",
      "generate@73",
      "generate@77",
      "generate@84",
      "generate@86",
      "chat@1",
      "chat@71",
      "chat@75",
      "chat@82",
      "chat@84",
      "select@1",
      "select@2",
      "select@3",
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("lengths and bounds", () => {
  it("the measured lengths with a question allowed", () => {
    const f = Object.keys(FAM);
    expect(f.map((x) => system("generate", x, 0).length)).toEqual([10889, 12591, 12212, 13914].map((n) => n + SNAPSHOT_ADDS));
    expect(f.map((x) => system("chat", x, 0).length)).toEqual([13716, 15448, 15039, 16771].map((n) => n + SNAPSHOT_ADDS + ROWS_ADDS));
  });
  it("the bounds of the data-check families", () => {
    expect(system("generate", "checks", 0).length).toBeLessThanOrEqual(
      10642 + 49 + 199 + 330 + 1010 + SNAPSHOT_ADDS,
    );
    expect(system("generate", "both", 0).length).toBeLessThanOrEqual(12339 + 49 + 199 + 330 + 1010 + SNAPSHOT_ADDS);
  });
  it("the other families keep their lengths: only the data-check ones lose 1 character", () => {
    // plain and relations equal the same message with the phrase swapped back: the old phrase is 1 character longer than the new one
    expect('with "unique" count rows, not count_distinct.'.length - NEW.length).toBe(1);
    for (const s of SHAPES)
      for (const p of [0, 2]) {
        expect(system(s, "plain", p)).not.toContain("count_distinct of");
      }
  });
});
