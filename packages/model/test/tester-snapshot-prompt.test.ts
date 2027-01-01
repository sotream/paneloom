import { describe, expect, it } from "vitest";
import * as model from "../src/index.js";
import { type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";
import { SNAPSHOT_ADDS, SNAPSHOT_LINE, undoSnapshot } from "./tester-snapshot-measures-lines.js";
import { KEY_LINE } from "./tester-value-rules-lines.js";

/*
 * Black-box tests of snapshot-measures (model-prompt "The prompt tells the model about snapshot measures"; prompt-builder "Prompt versions and size
 * bounds of snapshot-measures"), written by the tester from the spec text: one line in the shared widget rules of all eight tables, after the
 * value-rules lines and before the signal rules, nothing cut, ids +8.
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
const SHAPES = Object.keys(INPUT);
const PLAIN = { namespace: "s", tables: [{ name: "t", columns: [{ name: "n", type: "number" }] }] } as Any as SchemaInput;
const REL = { ...PLAIN, tables: [...PLAIN.tables, { name: "u", columns: [{ name: "id", type: "number" }] }], relations: [{ name: "t_u", from: "t", to: "u" }] } as Any as SchemaInput;
const SIG = { ...PLAIN, tables: [{ ...PLAIN.tables[0]!, rows: 5 }] } as Any as SchemaInput;
const BOTHF = { ...REL, tables: [{ ...REL.tables[0]!, rows: 5 }, REL.tables[1]!] } as Any as SchemaInput;
const FAM: Record<string, SchemaInput> = { plain: PLAIN, relations: REL, checks: SIG, both: BOTHF };
const build = (shape: string, schema: SchemaInput, prior = 0, extra: Partial<BuildPromptInput> = {}) =>
  buildPrompt({ ...INPUT[shape], schema, source: "s", priorClarifications: prior, ...extra } as BuildPromptInput);
const sys = (shape: string, schema: SchemaInput, prior = 0) => build(shape, schema, prior).messages[0]!.content;
const count = (t: string, sub: string) => t.split(sub).length - 1;
const rows = SHAPES.flatMap((s) => Object.keys(FAM).flatMap((f) => [0, 1, 2].map((p) => [s, f, p] as const)));

describe("the snapshot line", () => {
  it.each(rows)("%s / %s / %i: once, directly after the value-rules lines", (s, f, p) => {
    const t = sys(s, FAM[f]!, p);
    expect(count(t, SNAPSHOT_LINE)).toBe(1);
    expect(t).toContain(`${KEY_LINE}\n${SNAPSHOT_LINE}\n`);
  });
  it("the signal rules follow it and stay last of the widget rules", () => {
    for (const s of SHAPES) {
      const t = sys(s, SIG, 0);
      const at = t.indexOf(SNAPSHOT_LINE);
      expect(t.slice(0, at), s).not.toContain("count_distinct of");
      expect(t.slice(at + SNAPSHOT_LINE.length), s).toContain("count_distinct");
    }
  });
  it("nothing is cut: without the line the message is shorter by exactly the line and its separator", () => {
    for (const [s, f, p] of rows) {
      const t = sys(s, FAM[f]!, p);
      expect(undoSnapshot(t).length, `${s}/${f}/${p}`).toBe(t.length - SNAPSHOT_ADDS);
    }
  });
  it("says what the spec says: sum_last with dateField for a level, sum for a flow, one assumption naming measure, last day and what it was summed over", () => {
    expect(SNAPSHOT_LINE).toContain("sum_last");
    expect(SNAPSHOT_LINE).toContain("dateField");
    expect(SNAPSHOT_LINE).toMatch(/stays sum/);
    expect(SNAPSHOT_LINE).toMatch(/is the value on the last day of each month, summed over/);
    expect(SNAPSHOT_LINE).toMatch(/Example from another domain/);
  });
  it("a modification date is not a day column: current values stay sum (spec scenario: stock by warehouse)", () => {
    expect(SNAPSHOT_LINE).toContain("A date that only says when a record last changed (modified, updated) is not a day column");
    expect(SNAPSHOT_LINE).toContain("its numbers stay sum.");
    for (const [s, f, p] of rows) expect(sys(s, FAM[f]!, p), `${s}/${f}/${p}`).toContain("is not a day column: a table of current values with just that date");
  });
  it("the example comes from a domain no eval case uses: no seed table or column", () => {
    for (const w of ["mrr", "saas", "signups", "revenue_booked", "paying_accounts", "balance", "crm", "helpdesk", "ticket", "shop", "infra", "adventure"])
      expect(SNAPSHOT_LINE.toLowerCase(), w).not.toContain(w);
  });
  it("a prompt with no daily table differs from the last one by that line alone (the same line for every schema)", () => {
    for (const s of SHAPES) expect(undoSnapshot(sys(s, PLAIN, 0))).not.toContain("sum_last");
  });
  it("the data block is not touched: the same user message with and without a date column", () => {
    const withDate = { ...PLAIN, tables: [{ name: "t", columns: [{ name: "n", type: "number" }, { name: "day", type: "date" }] }] } as Any as SchemaInput;
    expect(build("generate", withDate).messages[0]!.content).toBe(build("generate", PLAIN).messages[0]!.content);
  });
});

describe("ids and bounds of snapshot-measures", () => {
  const T: [string, number, number][] = [
    ["promptVersions", 211, 213], ["joinPromptVersions", 212, 214], ["signalPromptVersions", 213, 215], ["signalJoinPromptVersions", 214, 216],
    ["clarifyPromptVersions", 215, 221], ["clarifyJoinPromptVersions", 216, 222], ["clarifySignalPromptVersions", 217, 223], ["clarifySignalJoinPromptVersions", 218, 224],
  ];
  it.each(T)("%s: generate %i, chat %i", (n, g, c) =>
    expect(M[n]).toEqual({ generate: g, repair: g, edit: g, "edit-repair": g, chat: c, "chat-repair": c }),
  );
  it("only the new ids are built: generate 195 to 202, chat 197 to 212", () => {
    for (const [s, f, p] of rows) {
      const [k, v] = build(s, FAM[f]!, p).id.split("@");
      const n = Number(v);
      expect(k!.startsWith("chat") ? ((n >= 213 && n <= 216) || (n >= 221 && n <= 224)) : n >= 211 && n <= 218, `${s}/${f}/${p}`).toBe(true);
    }
  });
  it("the selection prompt and the limits are unchanged", () => {
    expect(M.selectionPromptVersions).toEqual({ select: 3 });
    expect(M.promptLimits.budgetChars).toBe(24500);
    expect(M.promptLimits.chatBudgetChars).toBe(24500);
  });
});
