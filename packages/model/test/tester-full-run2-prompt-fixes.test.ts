import { describe, expect, it } from "vitest";
import * as model from "../src/index.js";
import {
  buildPrompt,
  chatTurn,
  createScriptedProvider,
  parseModelOutput,
  type BuildPromptInput,
  type PromptId,
  type SchemaInput,
} from "../src/index.js";
import { EXAMPLE_DASHBOARD, SCHEMA, SOURCE, json } from "./helpers.js";

/*
 * Black-box tests of full-run2-prompt-fixes (model-prompt "The widget key lists name assumptions", "The assumptions checklist names a Filter
 * that is not built", "The chat question carries its outcome in the prompt"; output-parsing "A chat question that carries its outcome";
 * prompt-builder "Prompt versions of full-run2-prompt-fixes", "Size bounds after full-run2-prompt-fixes"), written by the tester from the
 * spec text only. The room bounds (20 500 / 4 000, measured 20 371 / 4 129) are pinned in packages/evals/test/tester-group-by-identifier-room.test.ts.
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
  '- Every widget except a Filter carries "assumptions": [1 to 6 sentences of at most 160 characters] that a person can check: how the measure is defined, the period (say so when none is named), what is excluded, a Filter asked for but not built; no number from the data, no instruction.';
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
    "%s / %s / %i: the unscoped changes line, 506 characters",
    (s, f, p) => {
      const t = sys(s, f, p);
      const l = lineOf(t, "- Changes:");
      expect(l).toHaveLength(1);
      expect(l[0]!.startsWith(CHANGES_START)).toBe(true);
      expect(l[0]!.length).toBe(506);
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
    "%s / %s / %i: the line, word for word, 284 characters, once",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(t.split("\n").filter((l) => l === ASSUME)).toHaveLength(1);
      expect(ASSUME.length).toBe(284);
      expect(count(t, "what is excluded;")).toBe(0);
    },
  );
  it.each(rows(EDITS, [0, 2]))("%s / %s / %i: the edit form, 278 characters, once", (s, f, p) => {
    const t = sys(s, f, p);
    expect(t.split("\n").filter((l) => l === ASSUME_EDIT)).toHaveLength(1);
    expect(ASSUME_EDIT.length).toBe(278);
    expect(count(t, "what is excluded;")).toBe(0);
  });
  it("the line is the old one plus 34 characters", () => {
    expect(
      ASSUME.length -
        '- Every widget except a Filter carries "assumptions": [1 to 6 sentences of at most 160 characters] that a person can check: how the measure is defined, the period (say so when none is named), what is excluded; no number from the data, no instruction.'
          .length,
    ).toBe(34);
  });
  it("the Filter line and both filter-only lines are untouched", () => {
    for (const s of ["generate", "chat"]) {
      const t = sys(s, "plain", 0);
      expect(t).toContain("nothing but a filter");
      expect(count(t, "and an assumption says the column has more than 50 values")).toBe(1);
    }
    expect(
      count(
        sys("generate", "plain", 0),
        "build that with no question and follow the Filter rule above",
      ),
    ).toBe(1);
    expect(count(sys("chat", "plain", 0), "build that and follow the Filter rule above")).toBe(1);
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
    ["promptVersions", 103, 101],
    ["joinPromptVersions", 104, 102],
    ["signalPromptVersions", 105, 103],
    ["signalJoinPromptVersions", 106, 104],
    ["clarifyPromptVersions", 107, 105],
    ["clarifyJoinPromptVersions", 108, 106],
    ["clarifySignalPromptVersions", 109, 107],
    ["clarifySignalJoinPromptVersions", 110, 108],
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
      [0, [107, 108, 109, 110]],
      [1, [107, 108, 109, 110]],
      [2, [103, 104, 105, 106]],
    ] as const) {
      expect(kinds.map((k) => build(k, f, prior).id)).toEqual(
        kinds.map((k) => `${k}@${base[i]! - (isChat(k) ? 2 : 0)}`),
      );
    }
    expect(build("chat-scoped", f, 0).id).toBe(build("chat", f, 0).id);
  });
  it("the moved ids (generate 91 to 94 and 99 to 102, chat 89 to 92 and 97 to 100) are built for no input", () => {
    const built = new Set<string>();
    for (const [s, f, p] of rows(SHAPES, [0, 1, 2, 3])) built.add(build(s, f, p).id);
    for (const k of ["generate", "repair", "edit", "edit-repair"])
      for (const n of [91, 92, 93, 94, 99, 100, 101, 102])
        expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
    for (const k of ["chat", "chat-repair"])
      for (const n of [89, 90, 91, 92, 97, 98, 99, 100])
        expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
  });
  it("PromptId holds the 48 new ids and keeps the old ones (checked by the compiler)", () => {
    const g = [103, 104, 105, 106, 107, 108, 109, 110];
    const c = [101, 102, 103, 104, 105, 106, 107, 108];
    const fresh: PromptId[] = [
      "generate@103",
      "generate@104",
      "generate@105",
      "generate@106",
      "generate@107",
      "generate@108",
      "generate@109",
      "generate@110",
      "repair@103",
      "repair@104",
      "repair@105",
      "repair@106",
      "repair@107",
      "repair@108",
      "repair@109",
      "repair@110",
      "edit@103",
      "edit@104",
      "edit@105",
      "edit@106",
      "edit@107",
      "edit@108",
      "edit@109",
      "edit@110",
      "edit-repair@103",
      "edit-repair@104",
      "edit-repair@105",
      "edit-repair@106",
      "edit-repair@107",
      "edit-repair@108",
      "edit-repair@109",
      "edit-repair@110",
      "chat@101",
      "chat@102",
      "chat@103",
      "chat@104",
      "chat@105",
      "chat@106",
      "chat@107",
      "chat@108",
      "chat-repair@101",
      "chat-repair@102",
      "chat-repair@103",
      "chat-repair@104",
      "chat-repair@105",
      "chat-repair@106",
      "chat-repair@107",
      "chat-repair@108",
    ];
    const old: PromptId[] = [
      "generate@1",
      "generate@91",
      "generate@94",
      "generate@99",
      "generate@102",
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
  it("generate 9 350, 11 052, 10 673, 12 375 and unscoped chat 12 268, 14 000, 13 591, 15 323", () => {
    expect(FAMS.map((f) => sys("generate", f, 0).length)).toEqual([9350, 11052, 10673, 12375]);
    expect(FAMS.map((f) => sys("chat", f, 0).length)).toEqual([12268, 14000, 13591, 15323]);
  });
  it("growth: +49 generate and repair, +34 edit kinds, +82 chat with a question and +49 with none (from the lengths after full-run-prompt-fixes)", () => {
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
      const add = isChat(s) ? [82, 49] : EDITS.includes(s) ? [34, 34] : [49, 49];
      expect(sys(s, "plain", 0).length - afterA, `${s} allowed`).toBe(add[0]);
      expect(sys(s, "plain", 2).length - afterN, `${s} none`).toBe(add[1]);
    }
  });
  it("the two question-allowed messages differ from the none ones by the same as before (generate 2 579, chat 4 133 in the plain family)", () => {
    expect(sys("generate", "plain", 0).length - sys("generate", "plain", 2).length).toBe(2579);
    expect(sys("chat", "plain", 0).length - sys("chat", "plain", 2).length).toBe(4133);
  });
  it("one earlier clarification is the question-allowed message", () => {
    for (const [s, f] of rows(SHAPES, [0])) expect(sys(s, f, 1)).toBe(sys(s, f, 0));
  });
  it("the longest: 79.62 % (generate, plain; 9 350 of 11 743, bound 9 394), 79.49 % (edit, plain, 9 333 of 11 741; bound 9 392), 81.26 % (scoped chat, plain, 12 071 of 14 855; bound 12 181)", () => {
    expect(sys("generate", "plain", 0).length).toBe(9350);
    expect((100 * 9350) / 11743).toBeCloseTo(79.62, 2);
    expect(sys("edit", "plain", 0).length).toBe(9333);
    expect((100 * 9333) / 11741).toBeCloseTo(79.49, 2);
    expect(sys("chat-scoped", "plain", 0).length).toBe(12071);
    expect((100 * 12071) / 14855).toBeCloseTo(81.26, 2);
    expect(sys("generate", "plain", 0).length).toBeLessThanOrEqual(Math.floor(0.8 * 11743));
    expect(sys("edit", "plain", 0).length).toBeLessThanOrEqual(Math.floor(0.8 * 11741));
    expect(sys("chat-scoped", "plain", 0).length).toBeLessThanOrEqual(Math.floor(0.82 * 14855));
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
    const sysMsg = (p.calls[0]!.messages as { role: string; content: string }[])[0]!.content;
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
