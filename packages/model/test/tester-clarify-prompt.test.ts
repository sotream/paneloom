import { describe, expect, it } from "vitest";
import {
  buildPrompt, clarifyJoinPromptVersions, clarifyPromptVersions, clarifySignalJoinPromptVersions, clarifySignalPromptVersions,
  type BuildPromptInput, type SchemaInput,
} from "../src/index.js";

// Black-box, from openspec change prompt-rules-mixed-value-and-entities (model-prompt, prompt-builder).
// The lines are copied word for word from the spec.
const L1 = "- Also ask when a widget would add up, average or rank a number column that holds different kinds of quantity, told apart by another column whose values name what each row measures, and the request names none of those kinds. The question asks which kind; the options are kinds from that column's values. Never add or average different kinds together and never pick one yourself. A request that names a kind is answered, and counting rows is not affected. A column that only gives the unit of one quantity (grams or kilograms) is not such a column: answer, and show the unit.";
const L2 = "- Also ask when the request is per or about a kind of thing that no table of the schema records and no column identifies. Never let the rows of another table, the rows with one status, or a name column stand in for that thing. The question says what the data does not hold; the options are what it can show instead. A thing the schema has under another name, or a column that plainly means it, is answered.";
const L3 = "- Example from another domain: in a weather table where \"figure\" holds temperature, rainfall or wind speed, told apart by \"kind\", \"average figure per station\" is a question \"Which figure?\" with the options \"Temperature\", \"Rainfall\" and \"Wind speed\", while \"average rainfall per station\" is answered. In a clinic with only an appointments table and no patient column, \"cost per patient\" is a question that says there is no patient in the data and offers cost per doctor or per month; finished appointments are not patients.";
const LINES = [L1, L2, L3];
const FIRST_ENDS = "otherwise do not ask.";
const CHAT_ANCHOR = "- Ask when the request names a column, a table or a measure that the schema does not have";

const tbl = (name: string, extra: Record<string, unknown> = {}, col: Record<string, unknown> = {}): SchemaInput["tables"][number] =>
  ({ name, kind: "table", ...extra, columns: [{ name: "id", type: "number", ...col }, { name: "label", type: "text" }] }) as never;
const PLAIN: SchemaInput = { namespace: "s", tables: [tbl("a"), tbl("b")] };
const REL: SchemaInput = { ...PLAIN, relations: [{ name: "a_b_fk", from: "a", to: "b" }] };
const SIG: SchemaInput = { namespace: "s", tables: [tbl("a", { rows: 400 }, { unique: true }), tbl("b")] };
const BOTH: SchemaInput = { ...SIG, relations: [{ name: "a_b_fk", from: "a", to: "b" }] };

const widget = { id: "w1", component: "BarChart", props: { title: "T" }, query: { source: "s", table: "a", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10 } };
const repair = { previousOutput: '{"x":1}', issues: [{ code: "unknown_column", path: "/widgets/0/query/measures/0/field", message: "No such column." }] };
const KINDS: Record<string, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "Count a" },
  repair: { kind: "repair", request: "Count a", ...repair },
  edit: { kind: "edit", instruction: "Rename it", widget, others: [] },
  "edit-repair": { kind: "edit-repair", instruction: "Rename it", widget, others: [], ...repair },
  chat: { kind: "chat", request: "Add a chart", history: [], dashboardTitle: "D", widgets: [widget] },
  "chat-repair": { kind: "chat-repair", request: "Add a chart", history: [], dashboardTitle: "D", widgets: [widget], ...repair },
};
const build = (kind: string, schema: SchemaInput, prior: number) =>
  buildPrompt({ ...KINDS[kind]!, schema, source: "s", priorClarifications: prior } as BuildPromptInput);
const sys = (b: ReturnType<typeof buildPrompt>): string => b.messages[0]!.content;
const count = (t: string, s: string): number => t.split(s).length - 1;

const FAMILIES = [
  { name: "plain", schema: PLAIN, table: clarifyPromptVersions, v: [11, 9], old: [6, 4] },
  { name: "join", schema: REL, table: clarifyJoinPromptVersions, v: [12, 10], old: [8, 6] },
  { name: "signal", schema: SIG, table: clarifySignalPromptVersions, v: [13, 11], old: [9, 7] },
  { name: "signal+join", schema: BOTH, table: clarifySignalJoinPromptVersions, v: [14, 12], old: [10, 8] },
] as const;
const isChat = (k: string): boolean => k.startsWith("chat");
const idOf = (k: string, n: [number, number]): string => `${k}@${isChat(k) ? n[1] : n[0]}`;

describe("version tables", () => {
  it("are exported with the ids of the spec", () => {
    expect(clarifyPromptVersions).toEqual({ generate: 11, repair: 11, edit: 11, "edit-repair": 11, chat: 9, "chat-repair": 9 });
    expect(clarifyJoinPromptVersions).toEqual({ generate: 12, repair: 12, edit: 12, "edit-repair": 12, chat: 10, "chat-repair": 10 });
    expect(clarifySignalPromptVersions).toEqual({ generate: 13, repair: 13, edit: 13, "edit-repair": 13, chat: 11, "chat-repair": 11 });
    expect(clarifySignalJoinPromptVersions).toEqual({ generate: 14, repair: 14, edit: 14, "edit-repair": 14, chat: 12, "chat-repair": 12 });
  });
});

describe.each(FAMILIES)("$name family", (f) => {
  describe.each(Object.keys(KINDS))("%s", (k) => {
    it.each([0, 1])("prior %i: id from the clarify table, question allowed", (p) => {
      const b = build(k, f.schema, p);
      expect(b.id).toBe(idOf(k, f.v as never));
      expect(b.id).toBe(`${k}@${f.table[k as keyof typeof f.table]}`);
      expect(b.clarificationAllowed).toBe(true);
    });
    it.each([0, 1])("prior %i: the three lines once, in the place named", (p) => {
      const text = sys(build(k, f.schema, p));
      for (const l of LINES) expect(count(text, l)).toBe(1);
      const lines = text.split("\n");
      const at = lines.indexOf(L1);
      expect(at).toBeGreaterThan(0);
      expect(lines.slice(at, at + 3)).toEqual(LINES);
      const before = lines[at - 1]!;
      if (isChat(k)) expect(before.startsWith(CHAT_ANCHOR)).toBe(true);
      else {
        expect(before.endsWith(FIRST_ENDS)).toBe(true);
        // directly after the FIRST clarification line: no earlier line ends so
        expect(lines.findIndex((x) => x.endsWith(FIRST_ENDS))).toBe(at - 1);
      }
    });
    it("lines are not in the user or other messages", () => {
      const b = build(k, f.schema, 0);
      for (const m of b.messages.slice(1)) for (const l of LINES) expect(m.content).not.toContain(l);
    });
    it("2 earlier clarifications: no lines, old id, no question", () => {
      const b = build(k, f.schema, 2);
      const all = b.messages.map((m) => m.content).join("\n");
      for (const l of LINES) expect(all).not.toContain(l);
      expect(all).not.toContain("in a weather table where");
      expect(b.id).toBe(idOf(k, f.old as never));
      expect(b.clarificationAllowed).toBe(false);
    });
    it("only the system message differs from the old text apart from the lines", () => {
      const a = build(k, f.schema, 0);
      const b = build(k, f.schema, 1);
      expect(sys(a)).toBe(sys(b));
      expect(a.messages.slice(1)).toEqual(b.messages.slice(1));
      expect(a.stats).toEqual(b.stats);
    });
  });
});

describe("the family follows the schema, then the table", () => {
  it("data checks only on a hidden (redacted) column choose the plain clarify table", () => {
    const s: SchemaInput = { namespace: "s", tables: [{ name: "a", kind: "table", columns: [{ name: "id", type: "number" }, { name: "e", type: "text", redacted: true, duplicates: 5 }] }] as never };
    expect(build("generate", s, 0).id).toBe("generate@11");
    expect(build("generate", s, 2).id).toBe("generate@6");
  });
  it("a relation to a cut table leaves the plain family", () => {
    const tables = Array.from({ length: 51 }, (_, i) => tbl(`t${i}`));
    const s: SchemaInput = { tables, relations: [{ name: "t0_t50_fk", from: "t0", to: "t50" }] };
    expect(build("generate", s, 0).id).toBe("generate@11");
    expect(build("chat", s, 0).id).toBe("chat@9");
  });
});

describe("no seed word in the lines", () => {
  it.each(["metric", "host", "cpu", "memory", "disk", "lead", "customer", "lifetime", "stage", "infra", "crm", "helpdesk"])("%s", (w) => {
    for (const l of LINES) expect(l.toLowerCase()).not.toContain(w);
    const text = sys(build("generate", PLAIN, 0));
    const lines = text.split("\n");
    const at = lines.indexOf(L1);
    for (const l of lines.slice(at, at + 3)) expect(l.toLowerCase()).not.toContain(w);
  });
  it("the lines are not in the shared rules: the same text is absent when no question is allowed", () => {
    for (const k of Object.keys(KINDS)) expect(sys(build(k, PLAIN, 2))).not.toContain(L1);
  });
  it("the lines do not say how to filter a named kind", () => {
    for (const l of LINES) expect(l).not.toMatch(/filter/i);
  });
});

describe("a table cut by the longer text", () => {
  const big = (cols: number): SchemaInput["tables"][number] => ({
    name: "big", kind: "table",
    columns: Array.from({ length: cols }, (_, i) => ({ name: `column_with_a_long_name_${i}`, type: "text" as const, values: Array.from({ length: 20 }, (_, v) => `value number ${v} of ${i}`) })),
  }) as never;
  it("the last table is omitted and the cut is reported, id still from the clarify table", () => {
    let found = -1;
    for (let c = 1; c <= 400 && found < 0; c++) {
      if (build("generate", { tables: [tbl("small"), big(c)] }, 0).stats.tablesOmitted > 0) found = c;
    }
    expect(found).toBeGreaterThan(1);
    const cut = build("generate", { tables: [tbl("small"), big(found)] }, 0);
    expect(cut.stats.truncated).toBe(true);
    expect(cut.id).toBe("generate@11");
    const user = cut.messages[1]!.content;
    expect(user).toContain("omittedTables");
    expect(user).toMatch(/"omittedTables":\s*(\d+|\[)/);
    const fits = build("generate", { tables: [tbl("small"), big(found - 1)] }, 0);
    expect(fits.stats.tablesOmitted).toBe(0);
  });
});
