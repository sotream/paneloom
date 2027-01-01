import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildPrompt, buildSelectionPrompt, chatRoom, promptLimits, clarifyJoinPromptVersions, clarifyPromptVersions, clarifySignalJoinPromptVersions, clarifySignalPromptVersions, describeCatalog,
  joinPromptVersions, parseModelOutput, promptVersions, signalJoinPromptVersions, signalPromptVersions, type BuildPromptInput, type SchemaInput,
} from "../src/index.js";
import { ASK_LINES, BASIS_LINES, MERGED_LINES, SNAPSHOT_LINE, CHAT_CLARIFY_LINE, CHAT_SIZE_LINE, CHAT_ROWS_LINE, CHAT_FILTER_ONLY_LINE, CHAT_FORECAST_LINE, CHAT_MISSING, CLARIFY_LINE, FILTER_LINE, FILTER_ONLY_LINE, FORECAST_LINE, SIGNAL_LINES, TABLE_LINES, VIEW_LINE } from "./prompt-lines.js";

/** The question lines (with the size of a question in the clarification shape), and the view and DataTable lines, with their ids (prompt-diet texts). */
const widget = { id: "w1", component: "BarChart", props: {}, query: { source: "s", table: "t", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10 } };
const repair = { previousOutput: "{}", issues: [{ code: "x", path: "/", message: "m" }] };
const KINDS: Record<string, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "r" },
  repair: { kind: "repair", request: "r", ...repair },
  edit: { kind: "edit", instruction: "i", widget, others: [] },
  "edit-repair": { kind: "edit-repair", instruction: "i", widget, others: [], ...repair },
  chat: { kind: "chat", request: "r", history: [], dashboardTitle: "D", widgets: [widget] },
  "chat-repair": { kind: "chat-repair", request: "r", history: [], dashboardTitle: "D", widgets: [widget], ...repair },
};
const T = [{ name: "t", kind: "table", columns: [{ name: "a", type: "number" as const }] }, { name: "u", kind: "table", columns: [{ name: "id", type: "number" as const }] }];
const REL = [{ name: "t_u_fk", from: "t", to: "u" }];
const SIG = [{ ...T[0]!, rows: 5 }, T[1]!];
type Table = Record<string, number>;
const FAMILIES: [string, SchemaInput, Table, Table][] = [
  ["plain", { tables: T }, promptVersions, clarifyPromptVersions],
  ["relations", { tables: T, relations: REL }, joinPromptVersions, clarifyJoinPromptVersions],
  ["data checks", { tables: SIG }, signalPromptVersions, clarifySignalPromptVersions],
  ["both", { tables: SIG, relations: REL }, signalJoinPromptVersions, clarifySignalJoinPromptVersions],
];
const build = (kind: string, schema: SchemaInput, prior: number) => buildPrompt({ ...KINDS[kind]!, schema, source: "s", priorClarifications: prior } as BuildPromptInput);
const sys = (b: ReturnType<typeof build>): string => b.messages[0]!.content;
const count = (text: string, sub: string): number => text.split(sub).length - 1;
/** The line of `text` just before `line` (both whole lines). */
const lineBefore = (text: string, line: string): string => {
  const lines = text.split("\n");
  return lines[lines.indexOf(line) - 1]!;
};
const hash = (v: unknown): string => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);

describe("the version tables", () => {
  it("are those of prompt-builder", () => {
    expect(promptVersions).toEqual({ generate: 211, repair: 211, edit: 211, "edit-repair": 211, chat: 213, "chat-repair": 213 });
    expect(joinPromptVersions).toEqual({ generate: 212, repair: 212, edit: 212, "edit-repair": 212, chat: 214, "chat-repair": 214 });
    expect(signalPromptVersions).toEqual({ generate: 213, repair: 213, edit: 213, "edit-repair": 213, chat: 215, "chat-repair": 215 });
    expect(signalJoinPromptVersions).toEqual({ generate: 214, repair: 214, edit: 214, "edit-repair": 214, chat: 216, "chat-repair": 216 });
    expect(clarifyPromptVersions).toEqual({ generate: 215, repair: 215, edit: 215, "edit-repair": 215, chat: 221, "chat-repair": 221 });
    expect(clarifyJoinPromptVersions).toEqual({ generate: 216, repair: 216, edit: 216, "edit-repair": 216, chat: 222, "chat-repair": 222 });
    expect(clarifySignalPromptVersions).toEqual({ generate: 217, repair: 217, edit: 217, "edit-repair": 217, chat: 223, "chat-repair": 223 });
    expect(clarifySignalJoinPromptVersions).toEqual({ generate: 218, repair: 218, edit: 218, "edit-repair": 218, chat: 224, "chat-repair": 224 });
  });
  it("skip 11 to 14 (chat 9 to 12)", () => {
    for (const [, , a, b] of FAMILIES)
      for (const t of [a, b]) for (const [k, v] of Object.entries(t)) expect(k.startsWith("chat") ? [9, 10, 11, 12] : [11, 12, 13, 14], k).not.toContain(v);
  });
});

describe.each(FAMILIES)("%s", (_name, schema, noAsk, ask) => {
  it.each(Object.keys(KINDS))("%s: ids, every line once in its place", (kind) => {
    const chat = kind.startsWith("chat");
    const repair = kind.endsWith("repair");
    for (const prior of [0, 1, 2]) {
      const b = build(kind, schema, prior);
      const allowed = prior < 2;
      expect(b.id).toBe(`${kind}@${(allowed ? ask : noAsk)[kind]}`);
      expect(b.clarificationAllowed).toBe(allowed);
      const s = sys(b);
      // the shared lines, with and without a question
      expect(count(s, VIEW_LINE)).toBe(1);
      expect(lineBefore(s, VIEW_LINE).startsWith("- A query is {")).toBe(true);
      expect(s).toContain(TABLE_LINES.join("\n"));
      for (const l of TABLE_LINES) expect(count(s, l)).toBe(1);
      expect(lineBefore(s, TABLE_LINES[0]!)).toBe(FILTER_LINE);
      if (schema.tables[0]!.rows !== undefined) { expect(lineBefore(s, SIGNAL_LINES[0]!)).toBe(BASIS_LINES[1]); expect(lineBefore(s, BASIS_LINES[0]!)).toBe(SNAPSHOT_LINE); expect(lineBefore(s, SNAPSHOT_LINE)).toBe(MERGED_LINES[1]); expect(lineBefore(s, MERGED_LINES[0]!)).toBe(TABLE_LINES[3]); }
      // the question lines only where a question is allowed
      if (allowed) {
        expect(count(s, chat ? CHAT_CLARIFY_LINE : CLARIFY_LINE)).toBe(1);
        if (repair) for (const l of ASK_LINES) expect(s).not.toContain(l); // a repair fixes a given answer: no question lines
        else {
          for (const l of ASK_LINES) expect(count(s, l)).toBe(1);
          expect(s).toContain(ASK_LINES.join("\n"));
          expect(lineBefore(s, ASK_LINES[0]!)).toBe(chat ? CHAT_MISSING : CLARIFY_LINE);
        }
      } else {
        expect(s).not.toContain(CLARIFY_LINE);
        expect(s).not.toContain(CHAT_CLARIFY_LINE);
        for (const l of ASK_LINES) expect(s).not.toContain(l);
        expect(s.toLowerCase()).not.toContain("clarification");
      }
      // the filter-only line, right after the forecast line, only where a question is allowed
      const filter = chat ? CHAT_FILTER_ONLY_LINE : FILTER_ONLY_LINE;
      if (allowed) {
        expect(count(s, filter)).toBe(1);
        expect(lineBefore(s, filter)).toBe(chat ? CHAT_FORECAST_LINE : FORECAST_LINE);
      } else expect(s).not.toContain(filter);
    }
  });
});

describe("the lines", () => {
  it("name nothing of a seed", () => {
    const ask = ["metric", "host", "cpu", "memory", "disk", "lead", "customer", "lifetime", "stage", "infra", "crm", "helpdesk"];
    for (const l of ASK_LINES) for (const w of ask) expect(l.toLowerCase(), w).not.toContain(w);
    const shared = ["lead", "stage", "created_at", "amount", "recent", "carrier", "shipment", "rpt_", "web_orders", "crm", "erp", "enterprise", "shop"];
    for (const l of [VIEW_LINE, ...TABLE_LINES, CLARIFY_LINE, CHAT_CLARIFY_LINE]) for (const w of shared) expect(l.toLowerCase(), w).not.toContain(w);
    for (const l of [VIEW_LINE, ...TABLE_LINES]) expect(l.toLowerCase()).not.toContain("clarification");
  });

  it("the clarification shape gives the parser's limits", () => {
    expect(CLARIFY_LINE).toMatch(/"question": <at most 200 characters>, "options": \[<2 to 4 strings of at most 80 characters, each one choice in a few words that does not explain it>\]/);
    expect(CHAT_SIZE_LINE).toContain("at most 200 characters and each option at most 80");
    const c = (question: string, options: string[]) => parseModelOutput(JSON.stringify({ clarification: { question, options } }));
    expect(c("q".repeat(200), ["o".repeat(80), "p".repeat(80)])).toMatchObject({ ok: true, kind: "clarification" });
    expect(c("q".repeat(201), ["a", "b"])).toMatchObject({ ok: false, error: { code: "invalid_clarification" } });
    expect(c("q", ["o".repeat(81), "b"])).toMatchObject({ ok: false, error: { code: "invalid_clarification" } });
  });

  it("the selection prompt is select@3 (one line more), the catalog text is the one of widget-rows", () => {
    // select@3 (join-depth-and-names; select@2 recorded from main at a5dc93eb); the catalog text recorded from widget-rows (the rows layout line and sizes)
    const sel = buildSelectionPrompt({ request: "Leads per stage", schema: { tables: T, relations: REL }, source: "crm" });
    expect(sel.id).toBe("select@3");
    expect(hash(sel.messages)).toBe("279a5fae4aa76b6d");
    expect(hash(describeCatalog())).toBe("cfdee0062132df78");
  });

  it("a table cut by the longer text: omitted and said so, the family chosen from the tables that fit", () => {
    const wide = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `t${i}`, kind: "table", columns: Array.from({ length: 12 }, (_, c) => ({ name: `column_number_${c}_of_a_wide_table`, type: "text" as const })) }));
    // the largest schema that fits whole without a question, and with a question no longer does
    let n = 1;
    while (build("generate", { tables: wide(n + 1) }, 2).stats.tablesOmitted === 0) n++;
    const a = build("generate", { tables: wide(n) }, 2);
    const b = build("generate", { tables: wide(n) }, 0);
    expect(a.stats.tablesOmitted).toBe(0);
    expect(b.stats.tablesOmitted).toBeGreaterThan(0);
    expect(b.stats.truncated).toBe(true);
    expect(b.id).toBe("generate@215");
    expect(JSON.parse(b.messages[1]!.content.split("<schema>\n")[1]!.split("\n</schema>")[0]!).omittedTables).toBe(b.stats.tablesOmitted);
  });
});

describe("the line of answer-coverage", () => {
  const big: SchemaInput = { tables: Array.from({ length: 60 }, (_, i) => ({ name: `t${i}`, columns: Array.from({ length: 12 }, (_, k) => ({ name: `column_${k}`, type: "number" as const })) })) };
  const turn = (priorClarifications: number, schema = big) => buildPrompt({ kind: "chat", request: "x", history: [], dashboardTitle: "D", widgets: [], schema, source: "s", priorClarifications });
  it("adds its own length to the room of a chat prompt with a question allowed, and nothing to one without", () => {
    const extra = CHAT_ROWS_LINE.length + 1;
    expect(chatRoom.rowsLineChars).toBe(extra);
    const asked = turn(0);
    expect(asked.stats.chars).toBeGreaterThan(promptLimits.chatBudgetChars);
    expect(asked.stats.chars).toBeLessThanOrEqual(promptLimits.chatBudgetChars + extra);
    expect(turn(2).stats.chars).toBeLessThanOrEqual(promptLimits.chatBudgetChars);
    expect(turn(2).messages[0]!.content).not.toContain(CHAT_ROWS_LINE);
  });
  it("stands right after the line on the size of a question", () => {
    expect(turn(0).messages[0]!.content).toContain(`${CHAT_SIZE_LINE}\n${CHAT_ROWS_LINE}\n`);
  });
});
