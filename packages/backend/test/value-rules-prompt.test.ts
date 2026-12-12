import { describe, expect, it } from "vitest";
import { buildPrompt, type BuildPromptInput } from "@paneloom/model";
import type { Schema } from "@paneloom/data";
import { withPromptRulesOf } from "../src/api/value-rules.js";
import type { ApiDeps } from "../src/api/context.js";

// value-rules-in-prompt 2.1: the rules put on the schema of a prompt; no spelling and, outside a column with values, no name reaches a message.
const col = (name: string, extra = {}) => ({ name, type: "text" as const, nativeType: "text", nullable: true, ...extra });
const schema: Schema = {
  namespace: "public", truncated: false,
  tables: [{ name: "tickets", kind: "table", columns: [col("status", { values: ["Open", "open", "OPEN ", "Closed"] }), col("brand", { distinct: 40 }), col("city", { distinct: 6 }), col("token", { redacted: true })] }],
};
const rec = (column: string, name: string, values: string[], kind = "merge") => ({ id: column + name, kind, table_name: "tickets", column_name: column, name, values });
const deps = (rows: unknown[]) => ({ pool: { query: async () => ({ rows }) } }) as unknown as ApiDeps;
const widget = { id: "w1", component: "BarChart", props: {}, query: { source: "s", table: "tickets", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10 } };
const KINDS: Record<string, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "r" },
  edit: { kind: "edit", instruction: "i", widget, others: [] },
  chat: { kind: "chat", request: "r", history: [], dashboardTitle: "D", widgets: [widget] },
};
const rows = [rec("status", "Open", ["Open", "open", "OPEN "]), rec("brand", "Acme", ["acme", "ACME", "Acme "]), rec("city", "Kyiv", ["Kyiv", "kyiv"]), rec("token", "Hid", ["a", "b"]), rec("missing", "Gone", ["g"]), rec("status", "Kept", ["x"], "kept")];

describe("the prompt schema with value rules", () => {
  it("names for a column with values, true elsewhere, nothing for a hidden, missing or kept one", async () => {
    const s = await withPromptRulesOf(deps(rows), { id: "src" }, schema);
    const by = (n: string) => s.tables[0]!.columns.find((c) => c.name === n)!;
    expect(by("status").merged).toEqual(["Open"]);
    expect(by("brand").merged).toBe(true);
    expect(by("city").merged).toBe(true);
    expect(by("token").merged).toBeUndefined();
    expect(s.valueRules).toBeUndefined();
  });
  it.each(Object.keys(KINDS))("%s: no spelling, no city name, no brand name, nothing of the hidden column in any message", async (kind) => {
    const s = await withPromptRulesOf(deps(rows), { id: "src" }, schema);
    const msgs = buildPrompt({ ...KINDS[kind]!, schema: s, source: "s" } as BuildPromptInput).messages.map((m) => m.content).join("\n");
    expect(msgs).toContain('"merged":["Open"]');
    for (const w of ["Acme", "ACME", "acme", "Kyiv", "kyiv", "Hid", "Gone", "Kept"]) expect(msgs, w).not.toContain(w);
  });
  it("no rule: the same schema text as before", async () => {
    const s = await withPromptRulesOf(deps([]), { id: "src" }, schema);
    const a = buildPrompt({ ...KINDS["generate"]!, schema: s, source: "s" } as BuildPromptInput);
    const b = buildPrompt({ ...KINDS["generate"]!, schema, source: "s" } as BuildPromptInput);
    expect(a.messages).toEqual(b.messages);
  });
});
