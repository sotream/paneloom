import { describe, expect, it } from "vitest";
import { buildPrompt, createScriptedProvider, generateDashboard, type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { EXAMPLE_DASHBOARD, REQUEST, SCHEMA, SOURCE, clone, json } from "./helpers.js";

// value-rules-in-prompt: the data block carries merged names only where the same prompt carries the column's values.
const schemaOf = (columns: SchemaInput["tables"][0]["columns"]): SchemaInput => ({ tables: [{ name: "tickets", kind: "table", columns }] });
const widget = { id: "w1", component: "BarChart", props: {}, query: { source: "s", table: "tickets", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10 } };
const KINDS: Record<string, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "r" },
  edit: { kind: "edit", instruction: "i", widget, others: [] },
  chat: { kind: "chat", request: "r", history: [], dashboardTitle: "D", widgets: [widget] },
};
const all = (schema: SchemaInput, kind: string): string => JSON.stringify(buildPrompt({ ...KINDS[kind]!, schema, source: "s" } as BuildPromptInput).messages.map((m) => m.content));
const userOf = (schema: SchemaInput): string => buildPrompt({ ...KINDS["generate"]!, schema, source: "s" } as BuildPromptInput).messages[1]!.content;

describe("the data block", () => {
  it("lists merged after values", () => {
    const u = userOf(schemaOf([{ name: "status", type: "text", values: ["Open", "open", "Closed"], merged: ["Open"] }]));
    expect(u).toContain('"values":["Open","open","Closed"],"merged":["Open"]');
  });
  it("a name goes only with values: a column without them gets true, and no spelling or name is in any message", () => {
    const s = schemaOf([{ name: "brand", type: "text", distinct: 40, merged: ["Acme"] }, { name: "city", type: "text", merged: true }]);
    for (const k of Object.keys(KINDS)) {
      const t = all(s, k);
      expect(t).not.toContain("Acme");
      expect(t).toContain('\\"merged\\":true');
    }
    expect(userOf(s)).not.toContain('"merged":["');
  });
  it("mergedMore follows a list", () => {
    expect(userOf(schemaOf([{ name: "status", type: "text", values: ["a"], merged: ["A"], mergedMore: true }]))).toContain('"merged":["A"],"mergedMore":true');
  });
  it("a hidden column is not in the block and its merged is in no message", () => {
    const t = all(schemaOf([{ name: "id", type: "number" }, { name: "secret", type: "text", redacted: true, values: ["x"], merged: ["Hidden"] }]), "generate");
    expect(t).not.toMatch(/Hidden|secret/);
  });
  it("no rule, no change", () => {
    const a = schemaOf([{ name: "status", type: "text", values: ["Open"] }]);
    const b = schemaOf([{ name: "status", type: "text", values: ["Open"], merged: undefined as never }]);
    expect(userOf(a)).toBe(userOf(b));
    expect(userOf(a)).not.toContain("merged");
  });
  it.each([[[1]], [Array.from({ length: 21 }, (_, i) => `n${i}`)], [["x".repeat(65)]], ["Open"], [false]])("bad input %#", (merged) => {
    expect(() => buildPrompt({ ...KINDS["generate"]!, schema: schemaOf([{ name: "status", type: "text", values: ["a"], merged: merged as never }]), source: "s" } as BuildPromptInput)).toThrow(/merged/);
  });
});

// 1.3: an answer with `spellings` is accepted, and a bad entry is repaired with an issue that names its path

describe("spellings in a model answer", () => {
  const withEntry = (entry: unknown) => {
    const d = clone(EXAMPLE_DASHBOARD);
    Object.assign(d.widgets[0]!, { assumptions: ["Counts leads.", "Stage names are used as stored."], spellings: [entry] });
    return d;
  };
  const run = (provider: ReturnType<typeof createScriptedProvider>) => generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider } as never);
  it("a valid entry passes", async () => {
    const r = await run(createScriptedProvider({ responses: [json(withEntry({ assumption: 1, column: "stage" }))] }));
    expect(r.status).toBe("ok");
  });
  it("an index out of range is named in the repair prompt", async () => {
    const p = createScriptedProvider({ responses: [json(withEntry({ assumption: 5, column: "stage" })), json(withEntry({ assumption: 1, column: "stage" }))] });
    const r = await run(p);
    expect(r.status).toBe("ok");
    expect(p.calls).toHaveLength(2);
    expect(p.calls[1]!.messages.map((m) => m.content).join("\n")).toContain("/widgets/0/spellings/0/assumption");
  });
});
