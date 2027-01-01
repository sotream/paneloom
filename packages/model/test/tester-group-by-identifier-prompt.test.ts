import { ROWS_ADDS } from "./tester-answer-coverage-lines.js";
import { describe, expect, it } from "vitest";
import { SNAPSHOT_ADDS } from "./tester-snapshot-measures-lines.js";
import * as model from "../src/index.js";
import { buildSelectionPrompt, describeCatalog, promptLimits, type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";
import { REQUEST, SCHEMA, SOURCE } from "./helpers.js";

/*
 * Black-box tests of group-by-identifier, written from the spec text only (model-prompt "The prompt groups a table per person or item by its id",
 * "The join line says that unmatched rows stay", "The shortened system text"; prompt-builder "Prompt versions of the identifier rule" and
 * "Size bounds after the identifier rule"). The full template, ids and lengths are also covered by tester-prompt-diet.test.ts.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const M = model as Any;
const ID =
  "- A table per recorded person or item groups by its id and shows its name beside it, as two can share a name: loans per member has member_id and name.";
const EMPTY = "Unmatched base rows stay as one empty group.";
const RECORDS = "- A list of records (a DataTable with no measure, a dimension per column)";
const PLAIN: SchemaInput = {
  namespace: "s",
  tables: [
    { name: "t", columns: [{ name: "a", type: "number" }] },
    { name: "u", columns: [{ name: "b", type: "text" }] },
  ],
} as Any;
const REL = [{ name: "t_u_fk", from: "t", to: "u" }];
const FAM: Record<string, { schema: SchemaInput; rel: boolean; off: number }> = {
  plain: { schema: PLAIN, rel: false, off: 0 },
  relations: { schema: { ...PLAIN, relations: REL } as Any, rel: true, off: 1 },
  checks: {
    schema: { ...PLAIN, tables: [{ ...PLAIN.tables[0]!, rows: 5 }, PLAIN.tables[1]!] } as Any,
    rel: false,
    off: 2,
  },
  both: {
    schema: {
      ...PLAIN,
      tables: [{ ...PLAIN.tables[0]!, rows: 5 }, PLAIN.tables[1]!],
      relations: REL,
    } as Any,
    rel: true,
    off: 3,
  },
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
const build = (s: string, f: string, p: number) =>
  buildPrompt({
    ...INPUT[s],
    schema: FAM[f]!.schema,
    source: "s",
    priorClarifications: p,
  } as BuildPromptInput);
const sys = (s: string, f: string, p: number) => build(s, f, p).messages[0]!.content;
const cases = SHAPES.flatMap((s) =>
  Object.keys(FAM).flatMap((f) => [0, 1, 2].map((p) => [s, f, p] as const)),
);

describe("the identifier line", () => {
  it.each(cases)("%s / %s / %i: once, directly after the records line", (s, f, p) => {
    const L = sys(s, f, p).split("\n");
    expect(L.filter((l) => l === ID)).toHaveLength(1);
    expect(L[L.indexOf(ID) - 1]!.startsWith(RECORDS)).toBe(true);
  });
  it("says recorded, and names neither patient nor cost per", () => {
    expect(ID).toContain("recorded");
    expect(ID.toLowerCase()).not.toContain("patient");
    expect(ID.toLowerCase()).not.toContain("cost per");
  });
  it("is 150 characters, 151 with its line feed, and general", () => {
    expect(ID.length).toBe(150);
    for (const w of [
      "customer",
      "product",
      "employee",
      "manager",
      "vendor",
      "warehouse",
      "dana",
      "smith",
      "order",
      "shop",
    ])
      expect(ID.toLowerCase(), w).not.toContain(w);
  });
  it("is there with no question allowed, and the message then has no 'clarification'", () => {
    for (const s of SHAPES)
      for (const f of Object.keys(FAM)) {
        const t = sys(s, f, 2);
        expect(t).toContain(ID);
        expect(t.toLowerCase()).not.toContain("clarification");
      }
  });
});

describe("the empty-group sentence", () => {
  it.each(cases)(
    "%s / %s / %i: once at the end of the second join line, in the relation families only",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(t.split(EMPTY).length - 1).toBe(FAM[f]!.rel ? 1 : 0);
      if (!FAM[f]!.rel) return;
      const L = t.split("\n");
      const j = L.findIndex((l) => l.startsWith("- The base"));
      expect(L[j]!.endsWith(`${EMPTY}`)).toBe(true);
      expect(L[j - 1]!.startsWith("- A query may carry")).toBe(true);
    },
  );
  it("is general", () => {
    for (const w of ["customer", "order", "shop", "clarification"])
      expect(EMPTY.toLowerCase(), w).not.toContain(w);
  });
});

// "removed, the text before" is withdrawn by join-depth-and-names (prompt-builder "Withdrawn comparisons"); lengths are pinned in tester-join-depth-and-names-prompt.test.ts.

describe("ids", () => {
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
  it.each(Object.keys(FAM))("%s: 0, 1 and 2 earlier clarifications", (f) => {
    const o = FAM[f]!.off;
    for (const p of [0, 1]) {
      const b = kinds.map((k) => build(k, f, p));
      expect(b.map((x) => x.id)).toEqual(
        kinds.map((k) => `${k}@${(k.startsWith("chat") ? 10 : 4) + [211, 212, 213, 214][o]!}`),
      );
      expect(b.every((x) => x.clarificationAllowed)).toBe(true);
    }
    const n = kinds.map((k) => build(k, f, 2));
    expect(n.map((x) => x.id)).toEqual(
      kinds.map((k) => `${k}@${(k.startsWith("chat") ? 2 : 0) + [211, 212, 213, 214][o]!}`),
    );
    expect(n.every((x) => x.clarificationAllowed === false)).toBe(true);
  });
  it("select@3 and its limits are unchanged, the catalog text is 3 271 characters (widget-rows)", () => {
    for (const p of [0, 2])
      expect(
        buildSelectionPrompt({
          request: REQUEST,
          schema: SCHEMA,
          source: SOURCE,
          priorClarifications: p,
        } as never).id,
      ).toBe("select@3");
    expect(promptLimits.budgetChars).toBe(24500);
    expect(promptLimits.chatBudgetChars).toBe(24500);
    expect(describeCatalog().length).toBe(3271);
  });
});

describe("size bounds 105 % (snapshot-measures; 93.5 % before value-rules-in-prompt 85 %) of the length before prompt-diet", () => {
  // The spec's measured lengths with a question allowed (generate, chat unscoped), for plain, relations, data checks, both.
  it("measured lengths", () => {
    const f = Object.keys(FAM);
    expect(f.map((x) => sys("generate", x, 0).length)).toEqual([10889, 12591, 12212, 13914].map((n) => n + SNAPSHOT_ADDS));
    expect(f.map((x) => sys("chat", x, 0).length)).toEqual([13716, 15448, 15039, 16771].map((n) => n + SNAPSHOT_ADDS + ROWS_ADDS));
  });
  // Lengths before prompt-diet (design "Context" table), question allowed then none, for plain, relations, checks, both.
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
  it.each(
    SHAPES.flatMap((s) =>
      Object.keys(FAM).flatMap((f, i) => [0, 2].map((p) => [s, f, i, p] as const)),
    ),
  )("%s / %s / %i: %i", (s, f, i, p) => {
    expect(sys(s, f, p).length).toBeLessThanOrEqual(1.05 * B[s]![p === 0 ? 0 : 1]![i]!);
  });
});
