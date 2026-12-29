import { describe, expect, it } from "vitest";
import * as model from "../src/index.js";
import { buildPrompt, type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { ASK_BASES, ASK_KINDS, BASIS_MIX, NO_ALL, REPLACED, SIGNAL_EXAMPLE, SIGNAL_NUMBER, TABLE_PHRASE, undoKeepMoney } from "./tester-keep-money-lines.js";

/*
 * Black-box tests of keep-money-and-mixed-bases (#1259; model-prompt and prompt-builder deltas of the change), written by the tester from the
 * spec text: negative money stays in, no filter without hasNegative, the two-bases question, the low confidence of a mix built anyway, no "all"
 * for a filtered query, the assumption naming the table taken; ids +8; bounds 112 % and 24 500.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const M = model as Any;
const widget = { id: "w1", component: "BarChart", props: { title: "x" }, query: { source: "s", table: "t", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10 }, layout: { col: 0, row: 0, w: 4, h: 3 }, confidence: 1 };
const rep = { previousOutput: "{}", issues: [] };
const INPUT: Record<string, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "x" },
  repair: { kind: "repair", request: "x", ...rep },
  edit: { kind: "edit", instruction: "x", widget, others: [] },
  "edit-repair": { kind: "edit-repair", instruction: "x", widget, others: [], ...rep },
  chat: { kind: "chat", request: "x", history: [], dashboardTitle: "D", widgets: [] },
  "chat-scoped": { kind: "chat", request: "x", history: [], widget, others: [] },
  "chat-repair": { kind: "chat-repair", request: "x", history: [], dashboardTitle: "D", widgets: [], ...rep },
};
const PLAIN = { namespace: "s", tables: [{ name: "t", columns: [{ name: "n", type: "number" }] }] } as Any as SchemaInput;
const REL = { ...PLAIN, tables: [...PLAIN.tables, { name: "u", columns: [{ name: "id", type: "number" }] }], relations: [{ name: "t_u", from: "t", to: "u" }] } as Any as SchemaInput;
const SIG = { ...PLAIN, tables: [{ ...PLAIN.tables[0]!, rows: 5 }] } as Any as SchemaInput;
const BOTHF = { ...REL, tables: [{ ...REL.tables[0]!, rows: 5 }, REL.tables[1]!] } as Any as SchemaInput;
const FAM: Record<string, SchemaInput> = { plain: PLAIN, relations: REL, checks: SIG, both: BOTHF };
const build = (shape: string, family: string, prior: number) =>
  buildPrompt({ ...INPUT[shape], schema: FAM[family]!, source: "s", priorClarifications: prior } as BuildPromptInput);
const sys = (s: string, f: string, p: number) => build(s, f, p).messages[0]!.content;
const count = (t: string, sub: string) => t.split(sub).length - 1;
const rows = Object.keys(INPUT).flatMap((s) => Object.keys(FAM).flatMap((f) => [0, 2].map((p) => [s, f, p] as const)));

describe("the wording", () => {
  it.each(rows)("%s / %s / %i: shared lines once, data checks and ask lines only where they belong", (s, f, p) => {
    const t = sys(s, f, p);
    const sig = f === "checks" || f === "both";
    const ask = p < 2 && !s.endsWith("repair");
    for (const x of [BASIS_MIX, NO_ALL, TABLE_PHRASE]) expect(count(t, x), x).toBe(1);
    for (const x of [SIGNAL_NUMBER, SIGNAL_EXAMPLE]) expect(count(t, x), x).toBe(sig ? 1 : 0);
    for (const x of [ASK_KINDS, ASK_BASES]) expect(count(t, x), x).toBe(ask ? 1 : 0);
    expect(t).not.toContain("left out as placeholders");
    expect(t).not.toContain("price, amount paid");
    for (const [now] of REPLACED) if (t.includes(now.trim())) expect(undoKeepMoney(t)).not.toContain(now.trim());
  });

  it("negative money stays in, unless asked; durations and counts are still excluded", () => {
    expect(SIGNAL_NUMBER).toContain("(a duration, age, quantity, count)");
    expect(SIGNAL_NUMBER).toContain("negative values are excluded as placeholders or errors");
    expect(SIGNAL_NUMBER).toMatch(/Negative money \(a return, a refund\) stays in .*assumption that negative values are included, unless the person asks to leave them out\./);
    expect(SIGNAL_EXAMPLE).toContain("Negative days late are excluded as placeholders.");
  });
  it("no hasNegative: no filter and no assumption", () => {
    expect(SIGNAL_NUMBER).toContain('A column that does not list "hasNegative" gets no filter against negative values and no assumption about them.');
  });
  it("two bases are asked about; a named basis is answered; a fixed-factor unit is not a case", () => {
    expect(ASK_BASES).toContain("tax included or not, more than one currency");
    expect(ASK_BASES).toContain("the options are the bases");
    expect(ASK_BASES).toContain("A request that names a basis is answered.");
    expect(ASK_KINDS).toContain("converts by a fixed factor (grams or kilograms, hours or minutes) is not such a column");
  });
  it("a mix built anyway is low confidence and its first assumption names it", () => {
    expect(BASIS_MIX).toMatch(/because no question is allowed or in a repair or an edit, has "confidence" below 0\.6 and its first assumption names the mix/);
  });
  it("no sentence says all when rows are filtered", () => {
    expect(NO_ALL).toMatch(/no title, assumption, question or "text" says it covers all of them .*: it says which rows are counted\./);
  });
  it("the assumption names the table taken", () => {
    expect(TABLE_PHRASE).toContain("by the full name of its table in words");
  });
  it("the added lines name no eval seed domain", () => {
    for (const w of ["invoice", "order", "billing", "helpdesk", "ticket", "vat", "shop", "crm"])
      expect(`${ASK_BASES}${BASIS_MIX}${NO_ALL}${TABLE_PHRASE}`.toLowerCase(), w).not.toContain(w);
  });
});

describe("ids and bounds", () => {
  const T: [string, number, number][] = [
    ["promptVersions", 211, 213], ["joinPromptVersions", 212, 214], ["signalPromptVersions", 213, 215], ["signalJoinPromptVersions", 214, 216],
    ["clarifyPromptVersions", 215, 217], ["clarifyJoinPromptVersions", 216, 218], ["clarifySignalPromptVersions", 217, 219], ["clarifySignalJoinPromptVersions", 218, 220],
  ];
  it.each(T)("%s: generate %i, chat %i", (n, g, c) => expect(M[n]).toEqual({ generate: g, repair: g, edit: g, "edit-repair": g, chat: c, "chat-repair": c }));
  it("the limit stays", () => {
    expect(M.promptLimits.budgetChars).toBe(24500);
  });
  // Lengths before prompt-diet (the "before" column of tester-prompt-diet.test.ts): allowed then none, for plain, relations, checks, both.
  const gen = [[11743, 13918, 13446, 15621], [8725, 10900, 10428, 12603]];
  const chatNone = [10520, 12758, 12223, 14461];
  const B: Record<string, number[][]> = {
    generate: gen,
    repair: [[10238, 12413, 11941, 14116], gen[1]!],
    edit: [[11741, 13916, 13444, 15619], [8732, 10907, 10435, 12610]],
    "edit-repair": [[10236, 12411, 11939, 14114], [8732, 10907, 10435, 12610]],
    chat: [[15136, 17374, 16839, 19077], chatNone],
    "chat-scoped": [[14855, 17093, 16558, 18796], [10239, 12477, 11942, 14180]],
    "chat-repair": [[13631, 15869, 15334, 17572], chatNone],
  };
  const bounds = Object.keys(B).flatMap((s) => Object.keys(FAM).flatMap((f, i) => [0, 2].map((p) => [s, f, p, B[s]![p === 0 ? 0 : 1]![i]!] as const)));
  it.each(bounds)("%s / %s / %i: at most 1.15 times %i", (s, f, p, before) => expect(sys(s, f, p).length).toBeLessThanOrEqual(1.15 * before));
});
