import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildPrompt, buildSelectionPrompt, clarifyJoinPromptVersions, clarifyPromptVersions, clarifySignalJoinPromptVersions, clarifySignalPromptVersions, describeCatalog,
  joinPromptVersions, parseModelOutput, promptVersions, signalJoinPromptVersions, signalPromptVersions, type BuildPromptInput, type SchemaInput,
} from "../src/index.js";
import { ASK_LINES, CHAT_FILTER_LINE, CHAT_FILTER_LINE_OLD, FILTER_LINE, FILTER_LINE_OLD, SIZE_LINE, TABLE_LINES, VIEW_LINE, withoutChange } from "./change-lines.js";

/** prompt-rules-mixed-value-and-entities: the question lines, the size line, and the view and DataTable lines, with their ids. */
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
const FAMILIES: [string, SchemaInput, Table, Table, { generate: number; chat: number }][] = [
  ["plain", { tables: T }, promptVersions, clarifyPromptVersions, { generate: 6, chat: 4 }],
  ["relations", { tables: T, relations: REL }, joinPromptVersions, clarifyJoinPromptVersions, { generate: 8, chat: 6 }],
  ["data checks", { tables: SIG }, signalPromptVersions, clarifySignalPromptVersions, { generate: 9, chat: 7 }],
  ["both", { tables: SIG, relations: REL }, signalJoinPromptVersions, clarifySignalJoinPromptVersions, { generate: 10, chat: 8 }],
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
    expect(promptVersions).toEqual({ generate: 15, repair: 15, edit: 15, "edit-repair": 15, chat: 13, "chat-repair": 13 });
    expect(joinPromptVersions).toEqual({ generate: 16, repair: 16, edit: 16, "edit-repair": 16, chat: 14, "chat-repair": 14 });
    expect(signalPromptVersions).toEqual({ generate: 17, repair: 17, edit: 17, "edit-repair": 17, chat: 15, "chat-repair": 15 });
    expect(signalJoinPromptVersions).toEqual({ generate: 18, repair: 18, edit: 18, "edit-repair": 18, chat: 16, "chat-repair": 16 });
    expect(clarifyPromptVersions).toEqual({ generate: 23, repair: 23, edit: 23, "edit-repair": 23, chat: 21, "chat-repair": 21 });
    expect(clarifyJoinPromptVersions).toEqual({ generate: 24, repair: 24, edit: 24, "edit-repair": 24, chat: 22, "chat-repair": 22 });
    expect(clarifySignalPromptVersions).toEqual({ generate: 25, repair: 25, edit: 25, "edit-repair": 25, chat: 23, "chat-repair": 23 });
    expect(clarifySignalJoinPromptVersions).toEqual({ generate: 26, repair: 26, edit: 26, "edit-repair": 26, chat: 24, "chat-repair": 24 });
  });
  it("skip 11 to 14 (chat 9 to 12)", () => {
    for (const [, , a, b] of FAMILIES)
      for (const t of [a, b]) for (const [k, v] of Object.entries(t)) expect(k.startsWith("chat") ? [9, 10, 11, 12] : [11, 12, 13, 14], k).not.toContain(v);
  });
});

describe.each(FAMILIES)("%s", (_name, schema, noAsk, ask, old) => {
  it.each(Object.keys(KINDS))("%s: ids, every line once in its place, the old text with the lines removed", (kind) => {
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
      expect(lineBefore(s, VIEW_LINE)).toBe("- Every array of a query is required, also when empty.");
      expect(s).toContain(TABLE_LINES.join("\n"));
      for (const l of TABLE_LINES) expect(count(s, l)).toBe(1);
      expect(lineBefore(s, TABLE_LINES[0]!).startsWith('- A Filter with "control"')).toBe(true);
      if (schema.tables[0]!.rows !== undefined) expect(s.indexOf(TABLE_LINES[2]!)).toBeLessThan(s.indexOf('- A table may list "rows"'));
      // the question lines only where a question is allowed
      if (allowed) {
        expect(count(s, SIZE_LINE)).toBe(1);
        expect(lineBefore(s, SIZE_LINE).startsWith(chat ? "- If the request cannot be done without a choice from the person" : "- If the answer cannot be given without a choice from the user")).toBe(true);
        if (repair) for (const l of ASK_LINES) expect(s).not.toContain(l); // a repair fixes a given answer: no question lines
        else {
          for (const l of ASK_LINES) expect(count(s, l)).toBe(1);
          expect(s).toContain(ASK_LINES.join("\n"));
          if (!chat) expect(lineBefore(s, ASK_LINES[0]!)).toBe(SIZE_LINE);
          else expect(lineBefore(s, ASK_LINES[0]!).startsWith("- Ask when the request names a column, a table or a measure that the schema does not have")).toBe(true);
        }
      } else {
        expect(s).not.toContain(SIZE_LINE);
        for (const l of ASK_LINES) expect(s).not.toContain(l);
        expect(s.toLowerCase()).not.toContain("clarification");
      }
      // filter-rule-and-case-fixes: the filter-only line, in the place of the old one (after the forecast line), only where a question is allowed
      const filter = chat ? CHAT_FILTER_LINE : FILTER_LINE;
      expect(s).not.toContain(chat ? CHAT_FILTER_LINE_OLD : FILTER_LINE_OLD);
      if (allowed) {
        expect(count(s, filter)).toBe(1);
        expect(lineBefore(s, filter).startsWith("- When the request asks to forecast, predict or project values")).toBe(true);
      } else expect(s).not.toContain(filter);
      // with the lines removed: the id of the family before this change and no line of it left
      const w = withoutChange(b);
      expect(w.id).toBe(`${kind}@${old[chat ? "chat" : "generate"]}`);
      for (const l of [SIZE_LINE, ...ASK_LINES, VIEW_LINE, ...TABLE_LINES]) expect(sys(w)).not.toContain(l);
    }
  });
});

describe("the lines", () => {
  it("name nothing of a seed", () => {
    const ask = ["metric", "host", "cpu", "memory", "disk", "lead", "customer", "lifetime", "stage", "infra", "crm", "helpdesk"];
    for (const l of ASK_LINES) for (const w of ask) expect(l.toLowerCase(), w).not.toContain(w);
    const shared = ["lead", "stage", "created_at", "amount", "recent", "carrier", "shipment", "rpt_", "web_orders", "crm", "erp", "enterprise", "shop"];
    for (const l of [VIEW_LINE, ...TABLE_LINES, SIZE_LINE]) for (const w of shared) expect(l.toLowerCase(), w).not.toContain(w);
    for (const l of [VIEW_LINE, ...TABLE_LINES]) expect(l.toLowerCase()).not.toContain("clarification");
  });

  it("the size line gives the parser's limits", () => {
    expect(SIZE_LINE).toContain("at most 200 characters and each option at most 80");
    const c = (question: string, options: string[]) => parseModelOutput(JSON.stringify({ clarification: { question, options } }));
    expect(c("q".repeat(200), ["o".repeat(80), "p".repeat(80)])).toMatchObject({ ok: true, kind: "clarification" });
    expect(c("q".repeat(201), ["a", "b"])).toMatchObject({ ok: false, error: { code: "invalid_clarification" } });
    expect(c("q", ["o".repeat(81), "b"])).toMatchObject({ ok: false, error: { code: "invalid_clarification" } });
  });

  it("the selection prompt and the catalog text are unchanged", () => {
    // recorded from main at a5dc93eb (select@2 of selection-answer-fixes; this change does not touch the selection prompt or @paneloom/catalog)
    const sel = buildSelectionPrompt({ request: "Leads per stage", schema: { tables: T, relations: REL }, source: "crm" });
    expect(sel.id).toBe("select@2");
    expect(hash(sel.messages)).toBe("f9fdb6a43fec015e");
    expect(hash(describeCatalog())).toBe("c32823ab2ed9077a");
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
    expect(b.id).toBe("generate@23");
    expect(JSON.parse(b.messages[1]!.content.split("<schema>\n")[1]!.split("\n</schema>")[0]!).omittedTables).toBe(b.stats.tablesOmitted);
  });
});
