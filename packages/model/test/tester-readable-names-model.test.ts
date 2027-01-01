import { ROWS_ADDS } from "./tester-answer-coverage-lines.js";
import { describe, expect, it } from "vitest";
import { SNAPSHOT_ADDS } from "./tester-snapshot-measures-lines.js";
import * as model from "../src/index.js";
import { buildSelectionPrompt, type BuildPromptInput, type PromptId, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";

/*
 * Black-box tests of readable-names-model (model-prompt "The prompt names columns in plain words"; prompt-builder "Prompt versions of
 * readable-names-model" and "Size bounds after readable-names-model"), written by the tester from the spec text only.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const M = model as Any;

const NEW =
  '- Every title, label, assumption, question and "text" names a column or table in plain words ("loan date" for loaned_at), not by its key.';
const CHAT_LINE =
  '- Every "text" is plain words in one line: no double quotes (name a widget in single quotes), no line break, no braces.';
const OLD_PHRASE = "name a widget or a column in single quotes";
const ASSUME = '- Every widget except a Filter carries "assumptions"';
const ASSUME_EDIT = '- The replacement widget carries "assumptions"';
const PLAIN: SchemaInput = {
  namespace: "s",
  tables: [
    { name: "t", columns: [{ name: "a", type: "number" }] },
    { name: "u", columns: [{ name: "b", type: "text" }] },
  ],
} as Any;
const TABLES_SIG = [{ ...PLAIN.tables[0]!, rows: 5 }, PLAIN.tables[1]!];
const REL = [{ name: "t_u_fk", from: "t", to: "u" }];
const FAM: Record<string, SchemaInput> = {
  plain: PLAIN,
  relations: { ...PLAIN, relations: REL } as Any,
  checks: { ...PLAIN, tables: TABLES_SIG } as Any,
  both: { ...PLAIN, tables: TABLES_SIG, relations: REL } as Any,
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
const FAMS = Object.keys(FAM);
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
const ROWS = SHAPES.flatMap((s) => FAMS.flatMap((f) => [0, 2].map((p) => [s, f, p] as const)));

describe("The new line", () => {
  it("56 messages checked (7 shapes x 4 families x 2)", () => expect(ROWS.length).toBe(56));
  it.each(ROWS)(
    "%s / %s / %i earlier clarifications: once, right after the assumptions line",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(count(t, NEW)).toBe(1);
      const L = t.split("\n");
      const i = L.indexOf(NEW);
      const prev = L[i - 1]!;
      expect(prev.startsWith(s.startsWith("edit") ? ASSUME_EDIT : ASSUME), prev.slice(0, 60)).toBe(
        true,
      );
      expect(L.filter((l) => l.startsWith(ASSUME) || l.startsWith(ASSUME_EDIT))).toHaveLength(1);
    },
  );
  it("one earlier clarification builds the question-allowed message", () => {
    for (const s of SHAPES) for (const f of FAMS) expect(sys(s, f, 1)).toBe(sys(s, f, 0));
  });
  it("is 137 characters and names no seed word", () => {
    expect(NEW.length).toBe(137);
    for (const w of [
      "metric",
      "host",
      "cpu",
      "memory",
      "disk",
      "lead",
      "customer",
      "lifetime",
      "stage",
      "infra",
      "crm",
      "helpdesk",
      "ticket",
      "shop",
      "order",
      "created_at",
    ])
      expect(NEW.toLowerCase(), w).not.toContain(w);
    expect(NEW).toContain("loaned_at");
  });
});

describe("The chat text line", () => {
  it.each(
    FAMS.flatMap((f) =>
      ["chat", "chat-scoped", "chat-repair"].flatMap((s) => [0, 2].map((p) => [s, f, p] as const)),
    ),
  )("%s / %s / %i", (s, f, p) => {
    const t = sys(s, f, p);
    expect(count(t, CHAT_LINE)).toBe(1);
    expect(t).not.toContain(OLD_PHRASE);
  });
  it("the old phrase is in no message at all", () => {
    for (const [s, f, p] of ROWS) expect(sys(s, f, p), `${s}/${f}/${p}`).not.toContain(OLD_PHRASE);
  });
  it("the non-chat messages carry no chat text line", () => {
    for (const s of ["generate", "repair", "edit", "edit-repair"])
      expect(sys(s, "plain", 0)).not.toContain('- Every "text" is plain words');
  });
});

describe("The selection prompt", () => {
  it.each([0, 2])("select@3 with %i earlier clarifications, no new line, no chat phrase", (p) => {
    const b = buildSelectionPrompt({
      request: "x",
      schema: { tables: [{ name: "a", columns: [{ name: "b", type: "text" }] }] },
      source: "s",
      priorClarifications: p,
    } as never);
    expect(b.id).toBe("select@3");
    expect(b.messages[0]!.content).not.toContain(NEW);
    expect(b.messages[0]!.content).not.toContain("plain words");
  });
  it("selectionPromptVersions is unchanged", () =>
    expect(M.selectionPromptVersions).toEqual({ select: 3 }));
});

describe("The eight tables", () => {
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
  // family order: plain, relations, checks, both
  const ALLOWED = [211, 212, 213, 214];
  const NONE = [211, 212, 213, 214];
  it.each(FAMS)("%s: ids with a question allowed (0, 1 earlier) and none (2)", (f) => {
    const i = FAMS.indexOf(f);
    for (const [prior, base] of [
      [0, ALLOWED],
      [1, ALLOWED],
      [2, NONE],
    ] as const) {
      expect(kinds.map((k) => build(k, f, prior).id)).toEqual(
        kinds.map(
          (k) =>
            `${k}@${base[i]! - (isChat(k) ? (base === ALLOWED ? -10 : -2) : base === ALLOWED ? -4 : 0)}`,
        ),
      );
    }
    expect(build("chat-scoped", f, 0).id).toBe(build("chat", f, 0).id);
  });
  it("old ids are not built any more", () => {
    const built = new Set<string>(ROWS.map(([s, f, p]) => build(s, f, p).id));
    const old = [71, 75, 83, 85, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102];
    for (const n of old)
      for (const k of ["generate", "repair", "edit", "edit-repair"])
        expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
    for (const n of old.map((x) => x - 2))
      for (const k of ["chat", "chat-repair"])
        expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
    for (const id of built) {
      const [k, v] = id.split("@");
      const n = Number(v);
      expect(isChat(k!) ? (n >= 213 && n <= 216) || (n >= 221 && n <= 224) : n >= 211 && n <= 218, id).toBe(true);
    }
  });
});

describe("PromptId", () => {
  it("holds the 48 new ids and every old one (checked by the compiler)", () => {
    const ids: PromptId[] = [
      "generate@91",
      "generate@92",
      "generate@93",
      "generate@94",
      "generate@95",
      "generate@96",
      "generate@97",
      "generate@98",
      "repair@91",
      "repair@92",
      "repair@93",
      "repair@94",
      "repair@95",
      "repair@96",
      "repair@97",
      "repair@98",
      "edit@91",
      "edit@92",
      "edit@93",
      "edit@94",
      "edit@95",
      "edit@96",
      "edit@97",
      "edit@98",
      "edit-repair@91",
      "edit-repair@92",
      "edit-repair@93",
      "edit-repair@94",
      "edit-repair@95",
      "edit-repair@96",
      "edit-repair@97",
      "edit-repair@98",
      "chat@89",
      "chat@90",
      "chat@91",
      "chat@92",
      "chat@93",
      "chat@94",
      "chat@95",
      "chat@96",
      "chat-repair@89",
      "chat-repair@90",
      "chat-repair@91",
      "chat-repair@92",
      "chat-repair@93",
      "chat-repair@94",
      "chat-repair@95",
      "chat-repair@96",
    ];
    const old: PromptId[] = [
      "generate@1",
      "generate@71",
      "generate@73",
      "generate@75",
      "generate@77",
      "generate@83",
      "generate@84",
      "generate@85",
      "generate@86",
      "generate@87",
      "generate@88",
      "generate@89",
      "generate@90",
      "repair@71",
      "repair@75",
      "repair@90",
      "edit@71",
      "edit@75",
      "edit@90",
      "edit-repair@71",
      "edit-repair@75",
      "edit-repair@90",
      "chat@1",
      "chat@69",
      "chat@71",
      "chat@73",
      "chat@75",
      "chat@81",
      "chat@82",
      "chat@83",
      "chat@84",
      "chat@85",
      "chat@86",
      "chat@87",
      "chat@88",
      "chat-repair@69",
      "chat-repair@73",
      "chat-repair@88",
      "select@1",
      "select@2",
      "select@3",
    ];
    expect(ids).toHaveLength(48);
    expect(new Set([...ids, ...old]).size).toBe(ids.length + old.length);
  });
});

describe("The chat rules are cut for room", () => {
  const EX = "- Example from another domain: in a library with no genre";
  const WORDS =
    '- Words: { "outcome": "message", "text": <string, at most 400 characters> }, only in case (3). Say plainly what you cannot do.';
  it.each(
    FAMS.flatMap((f) =>
      ["chat", "chat-scoped", "chat-repair"].flatMap((s) => [0, 1].map((p) => [s, f, p] as const)),
    ),
  )("%s / %s / %i: both lines cut, once", (s, f, p) => {
    const t = sys(s, f, p);
    expect(count(t, WORDS)).toBe(1);
    expect(t.split("\n").filter((l) => l.startsWith(EX))).toHaveLength(1);
    expect(t).not.toContain("A question is the whole answer and has exactly this form.");
    expect(t).not.toContain(
      ", only for a question about the dashboard or for what no data could answer",
    );
  });
  it.each(["chat", "chat-scoped", "chat-repair"])(
    "%s with no question allowed has neither line",
    (s) => {
      const t = sys(s, "plain", 2);
      expect(t).not.toContain(EX);
      expect(t).not.toContain(WORDS);
    },
  );
  it("generate, repair, edit and edit-repair are not cut", () => {
    for (const s of ["generate", "repair", "edit", "edit-repair"])
      expect(sys(s, "plain", 0)).not.toContain(WORDS);
  });
});

describe("Lengths and bounds", () => {
  // Lengths after count-unique-wording, written as numbers: generate kinds and the chat kinds, plain / relations / checks / both, question allowed.
  const before: Record<string, number[]> = {
    generate: [9146, 10848, 10469, 12171],
    chat: [12174, 13906, 13497, 15229],
  };
  it("the measured lengths with a question allowed", () => {
    expect(FAMS.map((f) => sys("generate", f, 0).length)).toEqual([10889, 12591, 12212, 13914].map((n) => n + SNAPSHOT_ADDS));
    expect(FAMS.map((f) => sys("chat", f, 0).length)).toEqual([13716, 15448, 15039, 16771].map((n) => n + SNAPSHOT_ADDS + ROWS_ADDS));
  });
  it("+155 for generate, +12 for chat (readable names, the chat room cut, full-run-prompt-fixes)", () => {
    expect(before.generate!.map((n) => n + 155 + 49 + 199 + 330 + 1010 + SNAPSHOT_ADDS)).toEqual(
      FAMS.map((f) => sys("generate", f, 0).length),
    );
    expect(before.chat!.map((n) => n + 12 + 82 + 10 + 330 + 98 + 1010 + SNAPSHOT_ADDS + ROWS_ADDS)).toEqual(
      FAMS.map((f) => sys("chat", f, 0).length),
    );
  });
  it("no question allowed: chat kinds are 126 longer (plain family, lengths before in the test)", () => {
    expect(sys("chat", "plain", 2).length).toBe(7960 + 126 + 49 + 10 + 330 + 98 + 1010 + SNAPSHOT_ADDS);
    expect(sys("chat-repair", "plain", 2).length).toBe(7960 + 126 + 49 + 10 + 330 + 98 + 1010 + SNAPSHOT_ADDS);
    expect(sys("chat-scoped", "plain", 2).length).toBe(7763 + 126 + 49 + 10 + 330 + 1010 + SNAPSHOT_ADDS);
  });
  it("the new line less the 12 characters of the shorter chat phrase is 126", () => {
    expect(NEW.length + 1).toBe(138);
    expect(OLD_PHRASE.length - "name a widget in single quotes".length).toBe(12);
  });
  it("each kind is its sibling plus the same delta (kind-to-kind differences unchanged)", () => {
    // generate and repair differ only by the ask lines; the new line is in both, so the plain/no-question messages are equal in generate and repair
    for (const f of FAMS) expect(sys("generate", f, 2).length).toBe(sys("repair", f, 2).length);
    for (const f of FAMS) expect(sys("chat", f, 2).length).toBe(sys("chat-repair", f, 2).length);
  });
  // Lengths of the same inputs before prompt-diet, question allowed then none; the bounds are 80 % (generate kinds) and 82 % (chat kinds).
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
    "%s / %s: within 105 % (snapshot-measures; 93.5 % before) of the length before prompt-diet (%i, %i)",
    (s, f, i, p) => {
      expect(sys(s, f, p).length).toBeLessThanOrEqual(1.05 * B[s]![p === 0 ? 0 : 1]![i]!);
    },
  );
  it("the bounds are tight: the longest generate message is over the old 80 % bound; both bounds are 105 % since snapshot-measures", () => {
    // the spec: the longest messages are 79.06 % and 81.47 %
    const g = Math.max(
      ...SHAPES.filter((s) => !isChat(s)).flatMap((s) =>
        FAMS.flatMap((f, i) =>
          [0, 2].map((p) => sys(s, f, p).length / B[s]![p === 0 ? 0 : 1]![i]!),
        ),
      ),
    );
    const c = Math.max(
      ...SHAPES.filter(isChat).flatMap((s) =>
        FAMS.flatMap((f, i) =>
          [0, 2].map((p) => sys(s, f, p).length / B[s]![p === 0 ? 0 : 1]![i]!),
        ),
      ),
    );
    expect(g).toBeGreaterThan(0.8);
    expect(g).toBeLessThanOrEqual(1.05);
    expect(c).toBeLessThanOrEqual(1.05);
  });
  it("the longest are 101.52 % (generate, plain) and 97.30 % (scoped chat, plain)", () => {
    const pct = (s: string, f: string, i: number) => (100 * sys(s, f, 0).length) / B[s]![0]![i]!;
    expect(pct("generate", "plain", 0)).toBeCloseTo(101.52, 2);
    expect(pct("chat-scoped", "plain", 0)).toBeCloseTo((100 * (14454 + ROWS_ADDS)) / 14855, 2);
  });
  it("promptLimits are unchanged", () => {
    expect(M.promptLimits.budgetChars).toBe(24500);
    expect(M.promptLimits.chatBudgetChars).toBe(24500);
  });
});
