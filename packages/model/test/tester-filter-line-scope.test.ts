import { ROWS_ADDS } from "./tester-answer-coverage-lines.js";
import { describe, expect, it } from "vitest";
import { SNAPSHOT_ADDS } from "./tester-snapshot-measures-lines.js";
import * as model from "../src/index.js";
import { type BuildPromptInput, type PromptId, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";

/*
 * Black-box tests of filter-line-scope (model-prompt "The prompt says when not to build a Filter" and "The assumptions checklist names
 * a Filter that is not built"; prompt-builder "Prompt versions of filter-line-scope", "Size bounds after filter-line-scope", "Room for the schema after filter-line-scope"),
 * written by the tester from the spec text only. The room bounds (20 500 / 4 000, measured 20 381 / 20 251 / 20 251 and 4 119) are pinned
 * in packages/evals/test/tester-group-by-identifier-room.test.ts.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const M = model as Any;

const GEN_LINE =
  '- A filter on a column with more than 50 distinct values, asked for with a measure or a widget, gets no question of its own: build the rest with no Filter (follow the Filter rule above), and an assumption says the column has more than 50 values; leaving that Filter out needs no choice from the user ("loans and a filter by book title" is a KpiCard of loans), and every other reason to ask above still holds. When the request asks for nothing but such a filter (no measure and no other widget), reply with one clarification that says the column has more than 50 values and offers asking for one value in a chat message, such as "show only Dune".';
// the chat line, unchanged
const CHAT_LINE =
  "- A request for nothing but a filter on a column with more than 50 distinct values (no measure, no other widget) gets one question that says the column has more than 50 values and offers asking for one value in the chat. When it also asks for a measure or a widget, build that and follow the Filter rule above: no Filter, and an assumption says the column has more than 50 values.";
const SEED_WORDS = [
  "lead",
  "customer",
  "ticket",
  "helpdesk",
  "shop",
  "crm",
  "infra",
  "book",
  "loan",
];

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
const CHATS = ["chat", "chat-scoped", "chat-repair"];
const build = (s: string, f: string, p: number) =>
  buildPrompt({
    ...INPUT[s],
    schema: FAM[f]!,
    source: "s",
    priorClarifications: p,
  } as BuildPromptInput);
const sys = (s: string, f: string, p: number) => build(s, f, p).messages[0]!.content;
const count = (t: string, sub: string) => t.split(sub).length - 1;
const rows = (shapes: string[], priors: number[]) =>
  shapes.flatMap((s) => FAMS.flatMap((f) => priors.map((p) => [s, f, p] as const)));

const OLD_OPENING =
  "A request for a measure or a widget and also a filter on a column with more than 50 distinct values";
const PHRASES = [
  "A filter on a column with more than 50 distinct values, asked for with a measure or a widget, gets no question of its own: build the rest with no Filter (follow the Filter rule above)",
  "leaving that Filter out needs no choice from the user",
  "and every other reason to ask above still holds.",
  "reply with one clarification that says the column has more than 50 values",
];

describe("the V3 generate line", () => {
  it("is 645 characters and names no seed word", () => {
    expect(GEN_LINE.length).toBe(645);
    const l = GEN_LINE.toLowerCase().replace(
      '"loans and a filter by book title" is a kpicard of loans',
      "",
    );
    for (const w of SEED_WORDS) expect(l, w).not.toContain(w);
  });
  it.each(rows(GENS, [0, 1]))(
    "%s / %s / %i: word for word once, phrases once, old wording nowhere",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(t.split("\n").filter((l) => l === GEN_LINE)).toHaveLength(1);
      for (const ph of PHRASES) expect(count(t, ph), ph).toBe(1);
      expect(count(t, "is built with no question")).toBe(0);
      expect(count(t, "When it also asks for a measure or a widget, build that")).toBe(0);
      expect(count(t, OLD_OPENING)).toBe(0);
    },
  );
  it("the filter is the subject, then the build branch, the consent clause, the example, the kept reasons to ask, then the ask branch", () => {
    const t = sys("generate", "plain", 0);
    const ix = [
      ...PHRASES.slice(0, 2),
      '"loans and a filter by book title" is a KpiCard of loans',
      ...PHRASES.slice(2),
    ].map((x) => t.indexOf(x));
    expect(ix[0]).toBeGreaterThan(0);
    for (let i = 1; i < ix.length; i++) expect(ix[i]!, String(i)).toBeGreaterThan(ix[i - 1]!);
    expect(
      GEN_LINE.startsWith(
        "- A filter on a column with more than 50 distinct values, asked for with a measure or a widget, gets no question of its own",
      ),
    ).toBe(true);
  });
  it.each(rows(GENS, [0, 1]))("%s / %s / %i: right after the forecast line", (s, f, p) => {
    const L = sys(s, f, p).split("\n");
    const i = L.indexOf(GEN_LINE);
    expect(i).toBeGreaterThan(0);
    expect(L[i - 1]!.toLowerCase()).toMatch(/forecast/);
  });
  it.each(rows(CHATS, [0, 1]))(
    "%s / %s / %i: the chat line unchanged, none of the new words",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(t.split("\n").filter((l) => l === CHAT_LINE)).toHaveLength(1);
      for (const w of [
        "leaving that Filter out",
        "gets no question of its own",
        "every other reason to ask above still holds",
        "loans and a filter by book title",
      ])
        expect(count(t, w), w).toBe(0);
    },
  );
  it("with no question allowed no message holds the line", () => {
    for (const [s, f, p] of rows(SHAPES, [2])) {
      const t = sys(s, f, p);
      expect(t, `${s}/${f}`).not.toContain("gets no question of its own");
      expect(t).not.toContain("leaving that Filter out");
      expect(t).not.toContain("nothing but a filter");
    }
  });
});

describe("ids and tables of filter-line-scope", () => {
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
  it.each(FAMS)(
    "%s: generate kinds @207-@210 with a question, chat @209-@212, none @203-@206 and @205-@208",
    (f) => {
      const i = FAMS.indexOf(f);
      for (const p of [0, 1]) {
        for (const k of GENS) expect(build(k, f, p).id).toBe(`${k}@${215 + i}`);
        for (const k of ["chat", "chat-scoped"]) expect(build(k, f, p).id).toBe(`chat@${221 + i}`);
        expect(build("chat-repair", f, p).id).toBe(`chat-repair@${221 + i}`);
      }
      for (const k of GENS) expect(build(k, f, 2).id).toBe(`${k}@${211 + i}`);
      expect(build("chat", f, 2).id).toBe(`chat@${213 + i}`);
    },
  );
  it("generate, repair, edit and edit-repair @119 to @122 and chat @113 to @116 are built for no input; @203-@210 and chat @205-@212 are", () => {
    const built = new Set<string>();
    for (const [s, f, p] of rows(SHAPES, [0, 1, 2, 3])) built.add(build(s, f, p).id);
    for (const k of GENS) {
      for (let n = 111; n <= 122; n++) expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
      for (const n of [211, 212, 213, 214, 215, 216, 217, 218])
        expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(true);
    }
    for (const k of ["chat", "chat-repair"]) {
      for (let n = 109; n <= 116; n++) expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
      for (const n of [213, 214, 215, 216, 221, 222, 223, 224]) expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(true);
      for (let n = 217; n <= 220; n++) expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
    }
  });
  it("PromptId holds the 32 ids of widget-rows and keeps every earlier one (checked by the compiler)", () => {
    const fresh: PromptId[] = [];
    for (const k of GENS)
      for (const n of [123, 124, 125, 126, 127, 128, 129, 130]) fresh.push(`${k}@${n}` as PromptId);
    const old: PromptId[] = [
      "generate@1",
      "generate@115",
      "generate@116",
      "generate@117",
      "generate@118",
      "repair@115",
      "repair@118",
      "edit@115",
      "edit@118",
      "edit-repair@115",
      "edit-repair@118",
      "generate@111",
      "generate@114",
      "generate@119",
      "generate@122",
      "chat@1",
      "chat@109",
      "chat@113",
      "chat@116",
      "chat-repair@109",
      "chat-repair@116",
      "select@1",
      "select@2",
      "select@3",
    ];
    expect(new Set(fresh).size).toBe(32);
    expect(new Set([...fresh, ...old]).size).toBe(32 + old.length);
  });
  it("select@3 is unchanged", () => expect(M.selectionPromptVersions).toEqual({ select: 3 }));
});

describe("lengths and bounds of filter-line-scope", () => {
  // question allowed: plain / relations / data checks / both
  const L0: Record<string, number[]> = {
    generate: [10889, 12591, 12212, 13914],
    repair: [9553, 11255, 10876, 12578],
    edit: [10872, 12574, 12195, 13897],
    "edit-repair": [9536, 11238, 10859, 12561],
    chat: [13716, 15448, 15039, 16771],
  };
  // snapshot-measures: every message is longer by the one line
  const L: Record<string, number[]> = Object.fromEntries(Object.entries(L0).map(([k, v]) => [k, v.map((n) => n + SNAPSHOT_ADDS + (k === "chat" ? ROWS_ADDS : 0))]));
  it.each(Object.keys(L))("%s lengths", (s) => {
    expect(FAMS.map((f) => sys(s, f, 0).length)).toEqual(L[s]);
    expect(FAMS.map((f) => sys(s, f, 1).length)).toEqual(L[s]);
  });
  it("the generate kinds are 65 longer than after filter-line-build-first, the chat kinds and every message with none unchanged", () => {
    const before: Record<string, number[]> = {
      generate: [9484, 11186, 10807, 12509],
      edit: [9467, 11169, 10790, 12492],
    };
    for (const k of Object.keys(before))
      expect(FAMS.map((f) => sys(k, f, 0).length - 65 - 330 - 1010 - SNAPSHOT_ADDS)).toEqual(before[k]);
    for (const k of ["repair", "edit-repair"]) {
      const n = FAMS.map((f) => sys(k, f, 0).length - 65 - 330 - 1010 - SNAPSHOT_ADDS);
      expect(n[1]! - n[0]!).toBe(L[k]![1]! - L[k]![0]!);
    }
    // the line itself grew 580 to 645
    expect(GEN_LINE.length - 580).toBe(65);
    // none allowed: same length for generate and repair kinds as the 2-earlier rows, i.e. the line is absent
    for (const k of GENS)
      for (const f of FAMS) expect(sys(k, f, 2)).not.toContain("every other reason to ask above");
  });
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
  it("the longest: generate plain 11 922 of bound 12 330 (408 to spare), edit plain 11 905 of 12 328 (423), scoped chat 14 454 of 15 597 (1 143)", () => {
    expect(Math.floor(1.05 * 11743) - sys("generate", "plain", 0).length).toBe(408);
    expect(Math.floor(1.05 * 11741) - sys("edit", "plain", 0).length).toBe(423);
    expect(Math.floor(1.05 * 14855) + ROWS_ADDS - sys("chat-scoped", "plain", 0).length).toBe(1143);
    expect((100 * (10889 + SNAPSHOT_ADDS)) / 11743).toBeCloseTo(101.52, 2);
    expect((100 * (10872 + SNAPSHOT_ADDS)) / 11741).toBeCloseTo(101.40, 2);
    expect((100 * 12411) / 14855).toBeCloseTo(83.55, 2);
  });
  it("promptLimits are unchanged (the room 20 381 / 4 119 is pinned in tester-group-by-identifier-room.test.ts)", () => {
    expect(M.promptLimits.budgetChars).toBe(24500);
    expect(M.promptLimits.chatBudgetChars).toBe(24500);
  });
});
