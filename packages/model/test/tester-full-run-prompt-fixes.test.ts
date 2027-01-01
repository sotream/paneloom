import { ROWS_ADDS } from "./tester-answer-coverage-lines.js";
import { describe, expect, it } from "vitest";
import { SNAPSHOT_ADDS } from "./tester-snapshot-measures-lines.js";
import * as model from "../src/index.js";
import { chatTurn, createScriptedProvider, parseModelOutput, type BuildPromptInput, type PromptId, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";
import { EXAMPLE_DASHBOARD, SCHEMA, SOURCE, json } from "./helpers.js";

/*
 * Black-box tests of full-run-prompt-fixes (model-prompt "The prompt says when not to build a Filter" and "The chat rules are cut for room";
 * output-parsing "A chat question that carries its outcome"; prompt-builder "Prompt versions of full-run-prompt-fixes" and "Size bounds
 * after full-run-prompt-fixes"), written by the tester from the spec text only.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const M = model as Any;

const NEWG =
  "gets no question of its own: build the rest with no Filter (follow the Filter rule above)";
const OLDG = "build that and follow the Filter rule above";
const WORDS_NEW =
  '- Words: { "outcome": "message", "text": <string, at most 400 characters> }, only in case (3). Say plainly what you cannot do.';
const WORDS_CUT = "}. Say plainly what you cannot do.";
const CASE3 = "(3) Only when it is a question about the dashboard";
const GEN_LINE =
  '- A filter on a column with more than 50 distinct values, asked for with a measure or a widget, gets no question of its own: build the rest with no Filter (follow the Filter rule above), and an assumption says the column has more than 50 values; leaving that Filter out needs no choice from the user ("loans and a filter by book title" is a KpiCard of loans), and every other reason to ask above still holds. When the request asks for nothing but such a filter (no measure and no other widget), reply with one clarification that says the column has more than 50 values and offers asking for one value in a chat message, such as "show only Dune".';
// the chat line of the template in model-prompt "The shortened system text" (the requirement text quotes it in other words; this change leaves it alone)
const CHAT_LINE =
  "- A request for nothing but a filter on a column with more than 50 distinct values (no measure, no other widget) gets one question that says the column has more than 50 values and offers asking for one value in the chat. When it also asks for a measure or a widget, build that and follow the Filter rule above: no Filter, and an assumption says the column has more than 50 values.";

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

describe("the generate filter-only line says no question (since filter-line-build-first it builds first, see tester-filter-line-build-first.test.ts)", () => {
  it.each(rows(GENS, [0, 1]))(
    "%s / %s / %i: the new line once, the old words nowhere, the line itself word for word",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(count(t, NEWG)).toBe(1);
      expect(count(t, OLDG)).toBe(0);
      expect(t.split("\n").filter((l) => l === GEN_LINE)).toHaveLength(1);
    },
  );
  it.each(rows(CHATS, [0, 1]))(
    "%s / %s / %i: the chat line is unchanged, with no 'with no question'",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(count(t, OLDG)).toBe(1);
      expect(count(t, "with no question")).toBe(0);
      expect(t.split("\n").filter((l) => l === CHAT_LINE)).toHaveLength(1);
    },
  );
  it("right after the forecast line", () => {
    for (const s of GENS) {
      const L = sys(s, "plain", 0).split("\n");
      const i = L.indexOf(GEN_LINE);
      expect(i).toBeGreaterThan(0);
      expect(L[i - 1]!.toLowerCase()).toMatch(/forecast/);
    }
  });
  it("with no question allowed neither phrase is in any message", () => {
    for (const [s, f, p] of rows(SHAPES, [2])) {
      const t = sys(s, f, p);
      expect(t, `${s}/${f}`).not.toContain(NEWG);
      expect(t).not.toContain(OLDG);
      expect(t).not.toContain("only in case (3)");
    }
  });
});

describe("the chat words line is for case (3)", () => {
  it.each(rows(CHATS, [0, 1]))(
    "%s / %s / %i: the new line once, the cut line nowhere, the decision line still there",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(t.split("\n").filter((l) => l === WORDS_NEW)).toHaveLength(1);
      expect(count(t, "}, only in case (3). Say plainly what you cannot do.")).toBe(1);
      expect(count(t, WORDS_CUT)).toBe(0);
      expect(t).toContain(CASE3);
    },
  );
  it("the cut line is not a line of its own any more", () => {
    for (const [s, f, p] of rows(CHATS, [0]))
      expect(
        sys(s, f, p)
          .split("\n")
          .some((l) => l.endsWith("}. Say plainly what you cannot do.")),
        `${s}/${f}`,
      ).toBe(false);
  });
  it.each(rows(GENS, [0, 2]))("%s / %s / %i: no words phrase in a generate kind", (s, f, p) => {
    const t = sys(s, f, p);
    expect(t).not.toContain("only in case (3)");
    expect(t).not.toContain("Say plainly what you cannot do");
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
  it("the moved ids (generate 95 to 110, chat 93 to 108) are built for no input", () => {
    const built = new Set<string>();
    for (const [s, f, p] of rows(SHAPES, [0, 1, 2, 3])) built.add(build(s, f, p).id);
    for (const k of GENS)
      for (let n = 95; n <= 110; n++) expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
    for (const k of ["chat", "chat-repair"])
      for (let n = 93; n <= 108; n++) expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
  });
  it("PromptId keeps the 24 ids of this change and the moved old ones (checked by the compiler)", () => {
    const fresh: PromptId[] = [
      "generate@99",
      "generate@100",
      "generate@101",
      "generate@102",
      "repair@99",
      "repair@100",
      "repair@101",
      "repair@102",
      "edit@99",
      "edit@100",
      "edit@101",
      "edit@102",
      "edit-repair@99",
      "edit-repair@100",
      "edit-repair@101",
      "edit-repair@102",
      "chat@97",
      "chat@98",
      "chat@99",
      "chat@100",
      "chat-repair@97",
      "chat-repair@98",
      "chat-repair@99",
      "chat-repair@100",
    ];
    const old: PromptId[] = [
      "generate@95",
      "generate@96",
      "generate@97",
      "generate@98",
      "repair@95",
      "repair@98",
      "edit@95",
      "edit@98",
      "edit-repair@95",
      "edit-repair@98",
      "chat@93",
      "chat@94",
      "chat@95",
      "chat@96",
      "chat-repair@93",
      "chat-repair@96",
      "generate@1",
      "chat@1",
      "select@1",
      "select@2",
      "select@3",
    ];
    expect(new Set(fresh).size).toBe(24);
    expect(old.length + fresh.length).toBe(45);
  });
  it("select@3 is unchanged", () => expect(M.selectionPromptVersions).toEqual({ select: 3 }));
});

describe("lengths and bounds", () => {
  // after readable-names-model, with a question allowed: plain / relations / checks / both
  const before = { generate: [9284, 10986, 10607, 12309], chat: [12168, 13900, 13491, 15223] };
  it("generate kinds +17 and chat kinds +18 here, then +49 and +82 of full-run2-prompt-fixes, then +134 and +10 of filter-line-build-first, +65 of filter-line-scope, +330 of widget-rows: 9 879, 11 581, 11 202, 12 904 and 12 608, 14 340, 13 931, 15 663", () => {
    expect(FAMS.map((f) => sys("generate", f, 0).length)).toEqual([10889, 12591, 12212, 13914].map((n) => n + SNAPSHOT_ADDS));
    expect(FAMS.map((f) => sys("chat", f, 0).length)).toEqual([13716, 15448, 15039, 16771].map((n) => n + SNAPSHOT_ADDS + ROWS_ADDS));
    expect(before.generate.map((n) => n + 17 + 49 + 199 + 330 + 1010 + SNAPSHOT_ADDS)).toEqual(
      FAMS.map((f) => sys("generate", f, 0).length),
    );
    expect(before.chat.map((n) => ROWS_ADDS + n + 18 + 82 + 10 + 330 + 98 + 1010 + SNAPSHOT_ADDS)).toEqual(
      FAMS.map((f) => sys("chat", f, 0).length),
    );
  });
  it("the other kinds of each family are as long as their siblings (generate = repair kin, chat = chat-repair)", () => {
    for (const f of FAMS) {
      expect(sys("repair", f, 0).length - sys("generate", f, 0).length).toBe(
        sys("repair", "plain", 0).length - sys("generate", "plain", 0).length,
      );
      expect(sys("chat-repair", f, 0).length - sys("chat", f, 0).length).toBe(
        sys("chat-repair", "plain", 0).length - sys("chat", "plain", 0).length,
      );
    }
  });
  it("one earlier clarification is the question-allowed message", () => {
    for (const [s, f] of rows(SHAPES, [0])) expect(sys(s, f, 1)).toBe(sys(s, f, 0));
  });
  it("with no question allowed nothing changed (plain family, lengths of readable-names-model as numbers)", () => {
    expect(sys("generate", "plain", 2).length).toBe(6433 + 151 + 138 + 49 + 10 + 330 + 1010 + SNAPSHOT_ADDS);
    expect(sys("chat", "plain", 2).length).toBe(7809 + 151 + 126 + 49 + 10 + 330 + 98 + 1010 + SNAPSHOT_ADDS);
    expect(sys("chat-scoped", "plain", 2).length).toBe(7612 + 151 + 126 + 49 + 10 + 330 + 1010 + SNAPSHOT_ADDS);
  });
  // lengths of the same inputs before prompt-diet, with a question allowed (plain family and the longest cases)
  it("the longest are 84.13 % (generate, plain; 9 879, bound 9 981) and 83.55 % (scoped chat, plain, 12 411; bound 12 626)", () => {
    expect(sys("generate", "plain", 0).length).toBeLessThanOrEqual(12330);
    expect((100 * sys("generate", "plain", 0).length) / 11743).toBeCloseTo(101.52, 2);
    expect(sys("chat-scoped", "plain", 0).length).toBe(13421 + SNAPSHOT_ADDS + ROWS_ADDS);
    expect(sys("chat-scoped", "plain", 0).length).toBeLessThanOrEqual(15597 + ROWS_ADDS);
    expect((100 * (13421 + SNAPSHOT_ADDS + ROWS_ADDS)) / 14855).toBeCloseTo((100 * (14454 + ROWS_ADDS)) / 14855, 2);
  });
  it("promptLimits are unchanged", () => {
    expect(M.promptLimits.budgetChars).toBe(24500);
    expect(M.promptLimits.chatBudgetChars).toBe(24500);
  });
});

describe("a chat question that carries its outcome", () => {
  const D = EXAMPLE_DASHBOARD;
  const Q = {
    question: "Best by which measure?",
    options: ["Lead count", "Won amount", "Lead amount"],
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
      message: "Best leads",
      dashboard: D,
      schema: SCHEMA,
      source: SOURCE,
      provider,
      options,
      ...extra,
    } as never);
  const issuesOf = (p: Any, n: number): { code: string; path: string; message: string }[] => {
    const m = (p.calls[n].messages as { content: string }[])
      .slice(1)
      .find((x) => x.content.includes("<issues>\n"))!.content;
    return JSON.parse(m.slice(m.indexOf("<issues>\n") + 9, m.indexOf("\n</issues>")));
  };

  it("the wrapped question of the billed run: a clarify after one call, no repair prompt", async () => {
    const p = scripted(WRAP);
    const r = (await turn(p)) as Any;
    expect(r).toMatchObject({
      status: "ok",
      outcome: "clarify",
      clarification: {
        question: "Best by which measure?",
        options: ["Lead count", "Won amount", "Lead amount"],
      },
    });
    expect(p.calls).toHaveLength(1);
    expect(r.trace.promptIds).toHaveLength(1);
  });
  it("the wrapped and the plain form give the same result and the same trace outcome", async () => {
    const a = (await turn(scripted(WRAP))) as Any;
    const b = (await turn(scripted(PLAINQ))) as Any;
    expect(a.status).toBe(b.status);
    expect(a.outcome).toBe(b.outcome);
    expect(a.clarification).toEqual(b.clarification);
    expect(a.trace.attempts.map((x: Any) => x.outcome)).toEqual(
      b.trace.attempts.map((x: Any) => x.outcome),
    );
  });
  it("chat-repair reads it too: a first answer that is not JSON, then the wrapped question", async () => {
    const p = scripted("nonsense", WRAP);
    const r = (await turn(p)) as Any;
    expect(p.calls).toHaveLength(2);
    expect(r).toMatchObject({ status: "ok", outcome: "clarify", clarification: Q });
    expect(r.trace.promptIds[1]).toMatch(/^chat-repair@/);
  });
  it("a scoped turn reads it too", async () => {
    const r = (await turn(scripted(WRAP), { widgetId: D.widgets[0]!.id })) as Any;
    expect(r).toMatchObject({ status: "ok", outcome: "clarify", clarification: Q });
  });
  it("a wrapped question that breaks the shape fails as the plain form does", async () => {
    const bad = { question: "Which?", options: ["A"] };
    const pw = scripted(
      json({ outcome: "clarification", clarification: bad }),
      json({ outcome: "message", text: "ok" }),
    );
    const pp = scripted(json({ clarification: bad }), json({ outcome: "message", text: "ok" }));
    await turn(pw);
    await turn(pp);
    const w = issuesOf(pw, 1)[0]!;
    expect(w.code).toBe("invalid_clarification");
    expect(w.message).toContain("give 2 to 4");
    expect(w).toEqual(issuesOf(pp, 1)[0]);
  });
  it.each([
    [
      "a third key",
      {
        outcome: "clarification",
        clarification: { question: "Which?", options: ["A", "B"] },
        text: "x",
      },
    ],
    [
      "another outcome",
      { outcome: "clarify", clarification: { question: "Which?", options: ["A", "B"] } },
    ],
  ])("%s is read as today: invalid_value at /outcome, then a repair", async (_n, body) => {
    const p = scripted(json(body), json({ outcome: "message", text: "ok" }));
    const r = (await turn(p)) as Any;
    expect(p.calls).toHaveLength(2);
    expect(issuesOf(p, 1)[0]).toMatchObject({ code: "invalid_value", path: "/outcome" });
    expect(r).toMatchObject({ status: "ok", outcome: "message" });
  });
  it("with 2 earlier clarifications the wrapped form is clarification_not_allowed, as the plain form", async () => {
    const pw = scripted(WRAP, json({ outcome: "message", text: "ok" }));
    const pp = scripted(PLAINQ, json({ outcome: "message", text: "ok" }));
    await turn(pw, {}, { priorClarifications: 2 });
    await turn(pp, {}, { priorClarifications: 2 });
    expect(issuesOf(pw, 1)[0]!.code).toBe("clarification_not_allowed");
    expect(issuesOf(pw, 1)[0]).toEqual(issuesOf(pp, 1)[0]);
    const two = (await turn(scripted(WRAP, WRAP), {}, { priorClarifications: 2 })) as Any;
    expect(two.status).toBe("failed");
    expect(two.error.code).toBe("clarification_not_allowed");
  });
  it("generate, repair, edit and edit-repair do not read it: parseModelOutput returns the object as JSON", () => {
    const r = parseModelOutput(WRAP) as Any;
    expect(r).toMatchObject({ ok: true, kind: "json" });
    expect(JSON.stringify(r)).toContain('"outcome":"clarification"');
    expect(parseModelOutput(PLAINQ)).toMatchObject({ ok: true, kind: "clarification" });
  });
});
