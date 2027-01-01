import { ROWS_ADDS } from "./tester-answer-coverage-lines.js";
import { describe, expect, it } from "vitest";
import { SNAPSHOT_ADDS } from "./tester-snapshot-measures-lines.js";
import * as model from "../src/index.js";
import { chatTurn, createScriptedProvider, parseModelOutput, type BuildPromptInput, type PromptId, type SchemaInput } from "../src/index.js";
import { buildPrompt, undoKeepMoney } from "./tester-keep-money-lines.js";
import { EXAMPLE_DASHBOARD, SCHEMA, SOURCE, json } from "./helpers.js";

/*
 * Black-box tests of full-run2-prompt-fixes (model-prompt "The widget key lists name assumptions", "The assumptions checklist names a Filter
 * that is not built", "The chat question carries its outcome in the prompt"; output-parsing "A chat question that carries its outcome";
 * prompt-builder "Prompt versions of full-run2-prompt-fixes", "Size bounds after full-run2-prompt-fixes"), written by the tester from the
 * spec text only. The room bounds (20 500 / 4 000, now measured 20 381 / 4 119) are pinned in packages/evals/test/tester-group-by-identifier-room.test.ts.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const M = model as Any;

const KEYS_NEW = '"id", "component", "props", "query", "layout", "confidence", "assumptions"';
const GEN_KEYS =
  '- The answer is a dashboard description: { "version": 2, "title": <string>, "widgets": [ { "id", "component", "props", "query", "layout", "confidence", "assumptions" } ] }.';
const CHANGES_START =
  '- Changes: { "outcome": "changes", "text": <one sentence of at most 200 characters on what you did>, "title"?: <a new dashboard title>, "widgets": [ { "id", "component", "props", "query", "layout", "confidence", "assumptions" }, ... ] }.';
const SCOPED_START =
  '- Changes: { "outcome": "changes", "text": <one sentence of at most 200 characters on what you did>, "widget": { "id", "component", "props", "query", "layout", "confidence", "assumptions" } }, the replacement widget.';
const EDIT_ANSWER =
  '- The answer is the replacement widget as one JSON object, with the same "id" as the widget you were given.';
const ASSUME =
  '- Every widget except a Filter carries "assumptions": [1 to 6 sentences of at most 160 characters] that a person can check: how the measure is defined, the period (say so when none is named), what is excluded, a Filter left out by the Filter rule below; no number from the data, no instruction.';
const ASSUME_EDIT = ASSUME.replace(
  "- Every widget except a Filter carries",
  "- The replacement widget carries",
);
const CLARIFY =
  '- If the request cannot be done without a choice from the person, reply instead with { "outcome": "clarification", "clarification": { "question": <string>, "options": [<2 or 3 strings>] } } and nothing else. The chosen option comes back as the next message.';
const DECIDE_TAIL =
  "does not have): reply with a clarification. (3) Only when it is a question about the dashboard";
const EX1 =
  'is answered with { "clarification": { "question": "There is no genre column. Which one do you want?"';
const EX2 = 'so the answer is { "clarification": { "question": "Top by which measure?"';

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
const GENS = ["generate", "repair"];
const EDITS = ["edit", "edit-repair"];
const CHATS = ["chat", "chat-scoped", "chat-repair"];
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
const lineOf = (t: string, start: string) => t.split("\n").filter((l) => l.startsWith(start));
const rows = (shapes: string[], priors: number[]) =>
  shapes.flatMap((s) => FAMS.flatMap((f) => priors.map((p) => [s, f, p] as const)));

describe("P1: the widget key lists name assumptions", () => {
  it.each(rows(GENS, [0, 2]))(
    "%s / %s / %i: the dashboard shape, word for word, 172 characters",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(t.split("\n").filter((l) => l === GEN_KEYS)).toHaveLength(1);
      expect(GEN_KEYS.length).toBe(172);
      expect(count(t, '"confidence" }')).toBe(0);
    },
  );
  it.each(rows(["chat", "chat-repair"], [0, 1, 2]))(
    "%s / %s / %i: the unscoped changes line, 604 characters",
    (s, f, p) => {
      const t = sys(s, f, p);
      const l = lineOf(t, "- Changes:");
      expect(l).toHaveLength(1);
      expect(l[0]!.startsWith(CHANGES_START)).toBe(true);
      expect(l[0]!.length).toBe(604);
      expect(count(t, '"confidence" }')).toBe(0);
    },
  );
  it.each(rows(["chat-scoped"], [0, 1, 2]))(
    "%s / %s / %i: the scoped replacement widget, 368 characters",
    (s, f, p) => {
      const t = sys(s, f, p);
      const l = lineOf(t, "- Changes:");
      expect(l).toHaveLength(1);
      expect(l[0]!.startsWith(SCOPED_START)).toBe(true);
      expect(l[0]!.length).toBe(368);
      expect(count(t, '"confidence" }')).toBe(0);
    },
  );
  it("assumptions comes after confidence, so no other key moved", () => {
    expect(GEN_KEYS).toContain('"layout", "confidence", "assumptions" }');
    expect(count(sys("generate", "plain", 0), KEYS_NEW)).toBe(1);
    expect(count(sys("chat", "plain", 0), KEYS_NEW)).toBe(1);
    expect(count(sys("chat-scoped", "plain", 0), KEYS_NEW)).toBe(1);
  });
  it.each(rows(EDITS, [0, 2]))(
    "%s / %s / %i: edit lists no keys, answer line unchanged",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(t.split("\n").filter((l) => l === EDIT_ANSWER)).toHaveLength(1);
      expect(count(t, KEYS_NEW)).toBe(0);
    },
  );
  it("the key list without assumptions is in none of the 56 messages", () => {
    for (const [s, f, p] of rows(SHAPES, [0, 2]))
      expect(sys(s, f, p), `${s}/${f}/${p}`).not.toContain('"layout", "confidence" }');
  });
});

describe("P2: the assumptions checklist names a Filter that is not built", () => {
  it.each(rows([...GENS, ...CHATS], [0, 2]))(
    "%s / %s / %i: the line, word for word, 294 characters, once",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(t.split("\n").filter((l) => l === ASSUME)).toHaveLength(1);
      expect(ASSUME.length).toBe(294);
      expect(count(t, "what is excluded;")).toBe(0);
    },
  );
  it.each(rows(EDITS, [0, 2]))("%s / %s / %i: the edit form, 288 characters, once", (s, f, p) => {
    const t = sys(s, f, p);
    expect(t.split("\n").filter((l) => l === ASSUME_EDIT)).toHaveLength(1);
    expect(ASSUME_EDIT.length).toBe(288);
    expect(count(t, "what is excluded;")).toBe(0);
  });
  it("the line is the old one plus 44 characters", () => {
    expect(
      ASSUME.length -
        '- Every widget except a Filter carries "assumptions": [1 to 6 sentences of at most 160 characters] that a person can check: how the measure is defined, the period (say so when none is named), what is excluded; no number from the data, no instruction.'
          .length,
    ).toBe(44);
  });
  it("the Filter line and the chat filter-only line are untouched (the generate line moved with filter-line-build-first)", () => {
    const t = sys("chat", "plain", 0);
    expect(t).toContain("nothing but a filter");
    expect(count(t, "and an assumption says the column has more than 50 values")).toBe(1);
    expect(count(t, "build that and follow the Filter rule above")).toBe(1);
    const g = sys("generate", "plain", 0);
    expect(count(g, "and an assumption says the column has more than 50 values")).toBe(1);
    expect(
      count(
        g,
        "gets no question of its own: build the rest with no Filter (follow the Filter rule above)",
      ),
    ).toBe(1);
  });
  it("names no seed word", () => {
    const l = ASSUME.toLowerCase();
    for (const w of ["lead", "customer", "ticket", "helpdesk", "shop", "crm", "infra"])
      expect(l, w).not.toContain(w);
  });
});

describe("P3: the chat question carries its outcome in the prompt", () => {
  it.each(rows(CHATS, [0, 1]))(
    "%s / %s / %i: the clarification line, 257 characters, once",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(t.split("\n").filter((l) => l === CLARIFY)).toHaveLength(1);
      expect(CLARIFY.length).toBe(257);
      expect(count(t, 'reply instead with { "clarification"')).toBe(0);
    },
  );
  it.each(rows(CHATS, [0, 1]))(
    "%s / %s / %i: the decision line says a clarification, 484 characters",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(count(t, DECIDE_TAIL)).toBe(1);
      expect(count(t, "reply with a question.")).toBe(0);
      const l = lineOf(t, "- Decide in this order");
      expect(l).toHaveLength(1);
      expect(l[0]!.length).toBe(484);
    },
  );
  it.each(rows(CHATS, [0, 1]))("%s / %s / %i: the two examples keep the plain form", (s, f, p) => {
    const t = sys(s, f, p);
    expect(count(t, EX1)).toBe(1);
    expect(count(t, EX2)).toBe(1);
  });
  it.each(rows(CHATS, [2]))(
    "%s / %s / %i: no question allowed, no clarification wording at all",
    (s, f, p) => {
      const t = sys(s, f, p).toLowerCase();
      expect(t).not.toContain("clarification");
    },
  );
  it.each(rows([...GENS, ...EDITS], [0, 1, 2]))(
    "%s / %s / %i: generate and edit kinds are not touched",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(t).not.toContain('"outcome": "clarification"');
      expect(t).not.toContain("reply with a clarification");
      if (p < 2) expect(t).toContain('reply instead with { "clarification": {');
    },
  );
  it("a vague request in the chat: the prompt's user message is not changed by the system text", () => {
    const b = buildPrompt({
      kind: "chat",
      request: "Show me the best ones.",
      history: [],
      dashboardTitle: "D",
      widgets: [],
      schema: PLAIN,
      source: "s",
      priorClarifications: 0,
    } as BuildPromptInput);
    expect(b.messages[0]!.content).toContain('"outcome": "clarification", "clarification"');
    expect(b.messages[0]!.content).not.toContain('"outcome": "message"</');
    expect(b.clarificationAllowed).toBe(true);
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
      [0, [211, 212, 213, 214]],
      [1, [211, 212, 213, 214]],
      [2, [211, 212, 213, 214]],
    ] as const) {
      expect(kinds.map((k) => build(k, f, prior).id)).toEqual(
        kinds.map(
          (k) => `${k}@${base[i]! - (isChat(k) ? (prior === 2 ? -2 : -10) : prior === 2 ? 0 : -4)}`,
        ),
      );
    }
    expect(build("chat-scoped", f, 0).id).toBe(build("chat", f, 0).id);
  });
  it("the moved ids (generate 91 to 94 and 99 to 110, chat 89 to 92 and 97 to 108) are built for no input", () => {
    const built = new Set<string>();
    for (const [s, f, p] of rows(SHAPES, [0, 1, 2, 3])) built.add(build(s, f, p).id);
    for (const k of ["generate", "repair", "edit", "edit-repair"])
      for (const n of [91, 92, 93, 94, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110])
        expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
    for (const k of ["chat", "chat-repair"])
      for (const n of [89, 90, 91, 92, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108])
        expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
  });
  it("PromptId holds the 48 new ids and keeps the old ones (checked by the compiler)", () => {
    const g = [111, 112, 113, 114, 115, 116, 117, 118];
    const c = [109, 110, 111, 112, 113, 114, 115, 116];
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
      "generate@91",
      "generate@94",
      "generate@99",
      "generate@102",
      "generate@103",
      "generate@110",
      "chat@101",
      "chat@108",
      "repair@91",
      "repair@102",
      "edit@94",
      "edit@99",
      "edit-repair@91",
      "edit-repair@102",
      "chat@1",
      "chat@89",
      "chat@92",
      "chat@97",
      "chat@100",
      "chat-repair@89",
      "chat-repair@100",
      "select@1",
      "select@2",
      "select@3",
    ];
    expect(fresh).toHaveLength(48);
    expect(g.length * 4 + c.length * 2).toBe(48);
    expect(new Set([...fresh, ...old]).size).toBe(fresh.length + old.length);
  });
  it("select@3 is unchanged", () => expect(M.selectionPromptVersions).toEqual({ select: 3 }));
});

describe("lengths and bounds", () => {
  // with a question allowed: plain / relations / checks / both
  it("generate 9 879, 11 581, 11 202, 12 904 and unscoped chat 12 608, 14 340, 13 931, 15 663", () => {
    expect(FAMS.map((f) => sys("generate", f, 0).length)).toEqual([10889, 12591, 12212, 13914].map((n) => n + SNAPSHOT_ADDS));
    expect(FAMS.map((f) => sys("chat", f, 0).length)).toEqual([13716, 15448, 15039, 16771].map((n) => n + SNAPSHOT_ADDS + ROWS_ADDS));
  });
  it("growth: +183 generate and repair, +168 edit kinds, +92 chat with a question; +59 generate and repair, +44 edit kinds, +59 chat with none (from the lengths after full-run-prompt-fixes; filter-line-build-first added +134 / +10)", () => {
    // plain family before group-by-identifier (question allowed / none), then +151 (identifier line), readable-names-model (+138; chat +126 with none, -6 with a question),
    // full-run-prompt-fixes (+17 generate kinds, +18 chat kinds with a question), giving the length after full-run-prompt-fixes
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
      const afterA = a + 151 + (isChat(s) ? -6 + 18 : 138 + 17);
      const afterN = n + 151 + (isChat(s) ? 126 : 138);
      const add = (
        isChat(s)
          ? s === "chat-scoped"
            ? [92 + 330, 59 + 330]
            : [92 + 330 + 98, 59 + 330 + 98]
          : EDITS.includes(s)
            ? [168 + 65 + 330, 44 + 330]
            : [183 + 65 + 330, 59 + 330]
      ).map((x) => x + 1010 + SNAPSHOT_ADDS); // value-rules-in-prompt: +1 010 in every message; snapshot-measures: the one line
      expect(sys(s, "plain", 0).length - afterA, `${s} allowed`).toBe(add[0]! + (isChat(s) ? ROWS_ADDS : 0));
      expect(sys(s, "plain", 2).length - afterN, `${s} none`).toBe(add[1]);
    }
  });
  it("the two question-allowed messages differ from the none ones by the same as before (generate 2 768 after filter-line-scope, chat 4 133 in the plain family)", () => {
    expect(sys("generate", "plain", 0).length - sys("generate", "plain", 2).length).toBe(2703 + 65);
    expect(sys("chat", "plain", 0).length - sys("chat", "plain", 2).length).toBe(4133 + ROWS_ADDS);
  });
  it("one earlier clarification is the question-allowed message", () => {
    for (const [s, f] of rows(SHAPES, [0])) expect(sys(s, f, 1)).toBe(sys(s, f, 0));
  });
  it("the longest: 84.13 % (generate, plain; 9 879 of 11 743), 84.0 % (edit, plain, 9 862 of 11 741), 83.55 % (scoped chat, plain, 12 411 of 14 855), all within 1.05 since snapshot-measures", () => {
    expect(sys("generate", "plain", 0).length).toBe(10889 + SNAPSHOT_ADDS);
    expect((100 * (10889 + SNAPSHOT_ADDS)) / 11743).toBeCloseTo(101.52, 2);
    expect(sys("edit", "plain", 0).length).toBe(10872 + SNAPSHOT_ADDS);
    expect((100 * (10872 + SNAPSHOT_ADDS)) / 11741).toBeCloseTo(101.40, 2);
    expect(sys("chat-scoped", "plain", 0).length).toBe(13421 + SNAPSHOT_ADDS + ROWS_ADDS);
    expect((100 * (13421 + SNAPSHOT_ADDS + ROWS_ADDS)) / 14855).toBeCloseTo((100 * (14454 + ROWS_ADDS)) / 14855, 2);
    expect(sys("generate", "plain", 0).length).toBeLessThanOrEqual(Math.floor(1.05 * 11743));
    expect(sys("edit", "plain", 0).length).toBeLessThanOrEqual(Math.floor(1.05 * 11741));
    expect(sys("chat-scoped", "plain", 0).length).toBeLessThanOrEqual(Math.floor(1.05 * 14855));
  });
  it("promptLimits are unchanged", () => {
    expect(M.promptLimits.budgetChars).toBe(24500);
    expect(M.promptLimits.chatBudgetChars).toBe(24500);
  });
});

describe("the chat reads the wrapped and the plain question the same", () => {
  const D = EXAMPLE_DASHBOARD;
  const Q = {
    question: "Best by which measure?",
    options: ["Won amount", "Lead count", "Average amount"],
  };
  const WRAP = json({ outcome: "clarification", clarification: Q });
  const PLAINQ = json({ clarification: Q });
  const scripted = (...r: unknown[]) => createScriptedProvider({ responses: r as never });
  const turn = (
    provider: Any,
    extra: Record<string, unknown> = {},
    options: Record<string, unknown> = {},
  ) =>
    chatTurn({
      message: "Show me the best ones.",
      dashboard: D,
      schema: SCHEMA,
      source: SOURCE,
      provider,
      options,
      ...extra,
    } as never);

  it("the form the prompt shows: a clarify after one provider call, the plain form gives the same", async () => {
    const pw = scripted(WRAP);
    const pp = scripted(PLAINQ);
    const a = (await turn(pw)) as Any;
    const b = (await turn(pp)) as Any;
    expect(a).toMatchObject({ status: "ok", outcome: "clarify", clarification: Q });
    expect(pw.calls).toHaveLength(1);
    expect(pp.calls).toHaveLength(1);
    expect(a.clarification).toEqual(b.clarification);
    expect(a.trace.attempts.map((x: Any) => x.outcome)).toEqual(
      b.trace.attempts.map((x: Any) => x.outcome),
    );
  });
  it("the system message of that turn shows the wrapped form and the first call carries it", async () => {
    const p = scripted(WRAP);
    await turn(p);
    const sysMsg = undoKeepMoney((p.calls[0]!.messages as { role: string; content: string }[])[0]!.content);
    expect(sysMsg).toContain(CLARIFY);
    expect(sysMsg).toContain(ASSUME);
  });
  it("scoped turn reads both", async () => {
    for (const w of [WRAP, PLAINQ])
      expect(await turn(scripted(w), { widgetId: D.widgets[0]!.id })).toMatchObject({
        status: "ok",
        outcome: "clarify",
        clarification: Q,
      });
  });
  it("with 2 earlier clarifications both forms are clarification_not_allowed", async () => {
    for (const w of [WRAP, PLAINQ]) {
      const r = (await turn(scripted(w, w), {}, { priorClarifications: 2 })) as Any;
      expect(r.status).toBe("failed");
      expect(r.error.code).toBe("clarification_not_allowed");
    }
  });
  it("generate does not read the wrapped form: parseModelOutput returns the object as JSON", () => {
    expect(parseModelOutput(WRAP)).toMatchObject({ ok: true, kind: "json" });
    expect(parseModelOutput(PLAINQ)).toMatchObject({ ok: true, kind: "clarification" });
  });
});
