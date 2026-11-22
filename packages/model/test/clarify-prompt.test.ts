import { describe, expect, it } from "vitest";
import { buildPrompt, clarifyJoinPromptVersions, clarifyPromptVersions, clarifySignalJoinPromptVersions, clarifySignalPromptVersions, type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { ASK_LINES } from "./ask-lines.js";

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
const FAMILIES: [string, SchemaInput, Record<string, number>, Record<string, number>][] = [
  ["plain", { tables: T }, clarifyPromptVersions, { generate: 6, chat: 4 }],
  ["join", { tables: T, relations: REL }, clarifyJoinPromptVersions, { generate: 8, chat: 6 }],
  ["data checks", { tables: SIG }, clarifySignalPromptVersions, { generate: 9, chat: 7 }],
  ["both", { tables: SIG, relations: REL }, clarifySignalJoinPromptVersions, { generate: 10, chat: 8 }],
];
const build = (kind: string, schema: SchemaInput, prior: number) => buildPrompt({ ...KINDS[kind]!, schema, source: "s", priorClarifications: prior } as BuildPromptInput);
const sys = (b: ReturnType<typeof build>): string => b.messages[0]!.content;
const count = (text: string, sub: string): number => text.split(sub).length - 1;

describe("the question lines", () => {
  it("the tables", () => {
    expect(clarifyPromptVersions).toEqual({ generate: 11, repair: 11, edit: 11, "edit-repair": 11, chat: 9, "chat-repair": 9 });
    expect(clarifyJoinPromptVersions).toEqual({ generate: 12, repair: 12, edit: 12, "edit-repair": 12, chat: 10, "chat-repair": 10 });
    expect(clarifySignalPromptVersions).toEqual({ generate: 13, repair: 13, edit: 13, "edit-repair": 13, chat: 11, "chat-repair": 11 });
    expect(clarifySignalJoinPromptVersions).toEqual({ generate: 14, repair: 14, edit: 14, "edit-repair": 14, chat: 12, "chat-repair": 12 });
  });

  describe.each(FAMILIES)("%s", (_name, schema, table, old) => {
    it.each(Object.keys(KINDS))("%s: new id, the three lines once in the place named", (kind) => {
      const b = build(kind, schema, 0);
      const chat = kind.startsWith("chat");
      expect(b.id).toBe(`${kind}@${table[kind]}`);
      expect(b.clarificationAllowed).toBe(true);
      const s = sys(b);
      for (const l of ASK_LINES) expect(count(s, l)).toBe(1);
      expect(s).toContain(ASK_LINES.join("\n"));
      const at = s.indexOf(ASK_LINES[0]!);
      const before = s.slice(0, at);
      const anchor = chat ? "- Ask when the request names a column, a table or a measure that the schema does not have" : "otherwise do not ask.";
      const prev = before.slice(before.lastIndexOf("\n", before.length - 2) + 1);
      expect(prev).toContain(anchor);
      // the old id, text and ids with no question allowed
      const o = build(kind, schema, 2);
      expect(o.id).toBe(`${kind}@${old[chat ? "chat" : "generate"]}`);
      expect(o.clarificationAllowed).toBe(false);
      for (const l of ASK_LINES) expect(sys(o)).not.toContain(l);
    });
  });

  it("one earlier clarification still allows a question", () => {
    expect(build("generate", { tables: T }, 1).id).toBe("generate@11");
  });

  it("the lines are not in sharedRules: no lines, and the old text, where none is allowed", () => {
    for (const k of Object.keys(KINDS)) expect(sys(build(k, { tables: T }, 2))).not.toContain("Also ask when");
  });

  it("the lines name nothing of a seed", () => {
    const words = ["metric", "host", "cpu", "memory", "disk", "lead", "customer", "lifetime", "stage", "infra", "crm", "helpdesk"];
    for (const l of ASK_LINES) for (const w of words) expect(l.toLowerCase(), w).not.toContain(w);
  });

  it("a table is cut by the longer text", () => {
    const wide = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `t${i}`, kind: "table", columns: Array.from({ length: 12 }, (_, c) => ({ name: `column_number_${c}_of_a_wide_table`, type: "text" as const })) }));
    // find a table count that fits with 2 earlier clarifications but not with 0
    let found = false;
    for (let n = 30; n <= 50 && !found; n++) {
      const schema = { tables: wide(n) };
      const a = build("generate", schema, 2);
      const b = build("generate", schema, 0);
      if (b.stats.tablesOmitted > a.stats.tablesOmitted) {
        found = true;
        expect(b.stats.truncated).toBe(true);
        expect(JSON.parse(b.messages[1]!.content.split("<schema>\n")[1]!.split("\n</schema>")[0]!).omittedTables).toBe(b.stats.tablesOmitted);
      }
    }
    expect(found).toBe(true);
  });
});
