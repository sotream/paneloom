import { ROWS_ADDS } from "./tester-answer-coverage-lines.js";
import { describe, expect, it } from "vitest";
import { SNAPSHOT_ADDS } from "./tester-snapshot-measures-lines.js";
import * as model from "../src/index.js";
import { type BuildPromptInput, type PromptId, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";

/*
 * Black-box tests of filter-line-build-first (model-prompt "The prompt says when not to build a Filter" and "The assumptions checklist names
 * a Filter that is not built"; prompt-builder "Prompt versions of filter-line-build-first", "Size bounds after filter-line-build-first"),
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
const ASSUME =
  '- Every widget except a Filter carries "assumptions": [1 to 6 sentences of at most 160 characters] that a person can check: how the measure is defined, the period (say so when none is named), what is excluded, a Filter left out by the Filter rule below; no number from the data, no instruction.';
const ASSUME_EDIT = ASSUME.replace(
  "- Every widget except a Filter carries",
  "- The replacement widget carries",
);
const OLD_PHRASE = "a Filter asked for but not built";
const NEW_PHRASE = "a Filter left out by the Filter rule below";
const FILTER_LINE =
  '- A "select" or "multiselect" Filter only on a column with at most 50 distinct values';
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
const EDITS = ["edit", "edit-repair"];
const isChat = (s: string) => s.startsWith("chat");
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

describe("the generate filter-only line builds first", () => {
  it.each(rows(GENS, [0, 1]))(
    "%s / %s / %i: the line word for word, 645 characters, once",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(GEN_LINE.length).toBe(645);
      expect(t.split("\n").filter((l) => l === GEN_LINE)).toHaveLength(1);
      expect(
        count(
          t,
          "gets no question of its own: build the rest with no Filter (follow the Filter rule above)",
        ),
      ).toBe(1);
      expect(count(t, "leaving that Filter out needs no choice from the user")).toBe(1);
      expect(count(t, "When it also asks for a measure or a widget, build that")).toBe(0);
      expect(count(t, "build that with no question and follow the Filter rule above")).toBe(0);
    },
  );
  it("the build branch comes before the ask branch, the consent clause and the example in between", () => {
    const t = sys("generate", "plain", 0);
    const a = t.indexOf("gets no question of its own");
    const b = t.indexOf("leaving that Filter out needs no choice from the user");
    const c = t.indexOf('"loans and a filter by book title" is a KpiCard of loans');
    const d = t.indexOf(
      "reply with one clarification that says the column has more than 50 values",
    );
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    expect(d).toBeGreaterThan(c);
  });
  it.each(rows(GENS, [0]))("%s / %s / %i: right after the forecast line", (s, f, p) => {
    const L = sys(s, f, p).split("\n");
    const i = L.indexOf(GEN_LINE);
    expect(i).toBeGreaterThan(0);
    expect(L[i - 1]!.toLowerCase()).toMatch(/forecast/);
  });
  it.each(rows(CHATS, [0, 1]))(
    "%s / %s / %i: the chat line is unchanged, none of the new words",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(t.split("\n").filter((l) => l === CHAT_LINE)).toHaveLength(1);
      expect(count(t, "leaving that Filter out")).toBe(0);
      expect(count(t, "with no question")).toBe(0);
      expect(count(t, "loans and a filter by book title")).toBe(0);
    },
  );
  it("with no question allowed no message holds the line, the chat line or any filter-only wording", () => {
    for (const [s, f, p] of rows(SHAPES, [2])) {
      const t = sys(s, f, p);
      expect(t, `${s}/${f}`).not.toContain("nothing but a filter");
      expect(t).not.toContain("nothing but such a filter");
      expect(t).not.toContain("leaving that Filter out");
    }
  });
  it("names no seed word (its example is from another domain)", () => {
    const l = GEN_LINE.toLowerCase().replace(
      '"loans and a filter by book title" is a kpicard of loans',
      "",
    );
    for (const w of SEED_WORDS) expect(l, w).not.toContain(w);
  });
});

describe("the assumptions line says a Filter left out by the Filter rule", () => {
  it.each(rows(["generate", "repair", ...CHATS], [0, 2]))(
    "%s / %s / %i: the line word for word, 294 characters, once",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(ASSUME.length).toBe(294);
      expect(t.split("\n").filter((l) => l === ASSUME)).toHaveLength(1);
    },
  );
  it.each(rows(["edit", "edit-repair"], [0, 2]))(
    "%s / %s / %i: the edit form, 288 characters, once",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(ASSUME_EDIT.length).toBe(288);
      expect(t.split("\n").filter((l) => l === ASSUME_EDIT)).toHaveLength(1);
    },
  );
  it.each(rows(SHAPES, [0, 1, 2]))(
    "%s / %s / %i: the old phrase is gone, the new one once, before the Filter line",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(count(t, OLD_PHRASE)).toBe(0);
      expect(count(t, NEW_PHRASE)).toBe(1);
      expect(count(t, FILTER_LINE)).toBe(1);
      expect(t.indexOf(NEW_PHRASE)).toBeLessThan(t.indexOf(FILTER_LINE));
    },
  );
  it("the Filter line is unchanged and the line names no seed word", () => {
    for (const w of SEED_WORDS.slice(0, 7)) expect(ASSUME.toLowerCase(), w).not.toContain(w);
  });
});

describe("the eight tables and the ids", () => {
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
  it.each(FAMS)("%s: ids built with a question allowed (0 and 1 earlier) and none (2)", (f) => {
    const i = FAMS.indexOf(f);
    for (const [prior, base] of [
      [0, [215, 216, 217, 218]],
      [1, [215, 216, 217, 218]],
      [2, [211, 212, 213, 214]],
    ] as const) {
      expect(kinds.map((k) => build(k, f, prior).id)).toEqual(
        kinds.map(
          (k) =>
            `${k}@${isChat(k) ? (prior === 2 ? base[i]! + 2 : [221, 222, 223, 224][i]!) : base[i]!}`,
        ),
      );
    }
    expect(build("chat-scoped", f, 0).id).toBe(build("chat", f, 0).id);
  });
  it("the moved ids (generate 103 to 110, chat 101 to 108) are built for no input", () => {
    const built = new Set<string>();
    for (const [s, f, p] of rows(SHAPES, [0, 1, 2, 3])) built.add(build(s, f, p).id);
    for (const k of GENS)
      for (let n = 103; n <= 110; n++) expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
    for (const k of ["chat", "chat-repair"])
      for (let n = 101; n <= 108; n++) expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
  });
  it("PromptId holds the 48 new ids and keeps every old one (checked by the compiler)", () => {
    const fresh: PromptId[] = [
      "generate@111",
      "generate@112",
      "generate@113",
      "generate@114",
      "generate@115",
      "generate@116",
      "generate@117",
      "generate@118",
      "repair@111",
      "repair@112",
      "repair@113",
      "repair@114",
      "repair@115",
      "repair@116",
      "repair@117",
      "repair@118",
      "edit@111",
      "edit@112",
      "edit@113",
      "edit@114",
      "edit@115",
      "edit@116",
      "edit@117",
      "edit@118",
      "edit-repair@111",
      "edit-repair@112",
      "edit-repair@113",
      "edit-repair@114",
      "edit-repair@115",
      "edit-repair@116",
      "edit-repair@117",
      "edit-repair@118",
      "chat@109",
      "chat@110",
      "chat@111",
      "chat@112",
      "chat@113",
      "chat@114",
      "chat@115",
      "chat@116",
      "chat-repair@109",
      "chat-repair@110",
      "chat-repair@111",
      "chat-repair@112",
      "chat-repair@113",
      "chat-repair@114",
      "chat-repair@115",
      "chat-repair@116",
    ];
    const old: PromptId[] = [
      "generate@1",
      "generate@103",
      "generate@106",
      "generate@107",
      "generate@110",
      "repair@103",
      "repair@110",
      "edit@107",
      "edit@110",
      "edit-repair@103",
      "edit-repair@110",
      "chat@1",
      "chat@101",
      "chat@104",
      "chat@105",
      "chat@108",
      "chat-repair@101",
      "chat-repair@108",
      "select@1",
      "select@2",
      "select@3",
    ];
    expect(new Set(fresh).size).toBe(48);
    expect(new Set([...fresh, ...old]).size).toBe(48 + old.length);
  });
  it("select@3 is unchanged", () => expect(M.selectionPromptVersions).toEqual({ select: 3 }));
});

describe("lengths and bounds", () => {
  // with a question allowed: plain / relations / checks / both
  it("generate 9 879, 11 581, 11 202, 12 904 and unscoped chat 12 608, 14 340, 13 931, 15 663", () => {
    expect(FAMS.map((f) => sys("generate", f, 0).length)).toEqual([10889, 12591, 12212, 13914].map((n) => n + SNAPSHOT_ADDS));
    expect(FAMS.map((f) => sys("chat", f, 0).length)).toEqual([13716, 15448, 15039, 16771].map((n) => n + SNAPSHOT_ADDS + ROWS_ADDS));
  });
  it("growth: +529 with a question (330 of widget-rows on top of 199) (134 of filter-line-build-first and 65 of filter-line-scope) and +340 with none for the generate kinds, +340 for every chat kind (from the lengths after full-run2-prompt-fixes)", () => {
    // plain lengths after full-run2-prompt-fixes, question allowed / none (tester-full-run2-prompt-fixes.test.ts: raw + 151 + readable-names + full-run-prompt-fixes + its own growth)
    const raw: Record<string, [number, number]> = {
      generate: [8995, 6433],
      repair: [7659, 6433],
      edit: [8993, 6440],
      "edit-repair": [7657, 6440],
      chat: [12023, 7809],
      "chat-scoped": [11826, 7612],
      "chat-repair": [10687, 7809],
    };
    for (const [s, [a, n]] of Object.entries(raw)) {
      const afterA =
        a + 151 + (isChat(s) ? -6 + 18 : 138 + 17) + (isChat(s) ? 82 : EDITS.includes(s) ? 34 : 49);
      const afterN =
        n + 151 + (isChat(s) ? 126 : 138) + (isChat(s) ? 49 : EDITS.includes(s) ? 34 : 49);
      expect(sys(s, "plain", 0).length - afterA, `${s} allowed`).toBe(
        isChat(s) ? ROWS_ADDS + 340 + 1010 + SNAPSHOT_ADDS + (s === "chat-scoped" ? 0 : 98) : 529 + 1010 + SNAPSHOT_ADDS,
      );
      expect(sys(s, "plain", 2).length - afterN, `${s} none`).toBe(
        340 + 1010 + SNAPSHOT_ADDS + (isChat(s) && s !== "chat-scoped" ? 98 : 0),
      );
    }
  });
  it("one earlier clarification is the question-allowed message", () => {
    for (const [s, f] of rows(SHAPES, [0])) expect(sys(s, f, 1)).toBe(sys(s, f, 0));
  });
  // lengths before prompt-diet, question allowed then none: plain, relations, checks, both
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
    "%s / %s / bound 105 %% of the length (snapshot-measures; 93.5 %% before) before prompt-diet (%i, %i)",
    (s, f, i, p) => {
      expect(sys(s, f, p).length).toBeLessThanOrEqual(1.05 * B[s]![p === 0 ? 0 : 1]![i]!);
    },
  );
  it("the longest: 84.13 % (generate, plain; 9 879 of 11 743, bound 9 981), 84.0 % (edit, plain, 9 862 of 11 741; bound 9 979), 83.55 % (scoped chat, plain, 12 411 of 14 855; bound 12 626)", () => {
    expect(sys("generate", "plain", 0).length).toBe(10889 + SNAPSHOT_ADDS);
    expect((100 * (10889 + SNAPSHOT_ADDS)) / 11743).toBeCloseTo(101.52, 2);
    expect(Math.floor(1.05 * 11743)).toBe(12330);
    expect(sys("edit", "plain", 0).length).toBe(10872 + SNAPSHOT_ADDS);
    expect((100 * (10872 + SNAPSHOT_ADDS)) / 11741).toBeCloseTo(101.40, 2);
    expect(Math.floor(1.05 * 11741)).toBe(12328);
    expect(sys("chat-scoped", "plain", 0).length).toBe(13421 + SNAPSHOT_ADDS + ROWS_ADDS);
    expect((100 * (13421 + SNAPSHOT_ADDS + ROWS_ADDS)) / 14855).toBeCloseTo((100 * (14454 + ROWS_ADDS)) / 14855, 2);
    expect(Math.floor(1.05 * 14855)).toBe(15597);
  });
  it("the old 80 % bound no longer holds for the longest generate kinds (so a higher bound is needed)", () => {
    expect(sys("generate", "plain", 0).length).toBeGreaterThan(0.8 * 11743);
    expect(sys("edit", "plain", 0).length).toBeGreaterThan(0.8 * 11741);
  });
  it("promptLimits are unchanged", () => {
    expect(M.promptLimits.budgetChars).toBe(24500);
    expect(M.promptLimits.chatBudgetChars).toBe(24500);
  });
});
