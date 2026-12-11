import { describe, expect, it } from "vitest";
import { buildPrompt, type BuildPromptInput, type SchemaInput } from "../src/index.js";

// value-variants, "Variants never reach the model": a schema that carries `variants` builds the same prompt, byte for byte, as one without.
const clean: SchemaInput = { tables: [{ name: "orders", kind: "table", rows: 30, columns: [{ name: "id", type: "number", unique: true }, { name: "city", type: "text", distinct: 6 }] }] };
const dirty = {
  tables: [{ name: "orders", kind: "table", rows: 30, columns: [{ name: "id", type: "number", unique: true }, { name: "city", type: "text", distinct: 6, variants: { groups: [{ name: "Kyiv", rows: 11, values: [{ value: "Kyiv", rows: 5 }, { value: "kyiv", rows: 3 }, { value: "KYIV", rows: 2 }, { value: "Kyiv ", rows: 1 }] }] } }] }],
} as unknown as SchemaInput;
const widget = { id: "w1", component: "BarChart", props: {}, query: { source: "s", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10 } };
const repair = { previousOutput: "{}", issues: [{ code: "x", path: "/", message: "m" }] };
const KINDS: Record<string, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "r" },
  repair: { kind: "repair", request: "r", ...repair },
  edit: { kind: "edit", instruction: "i", widget, others: [] },
  "edit-repair": { kind: "edit-repair", instruction: "i", widget, others: [], ...repair },
  chat: { kind: "chat", request: "r", history: [], dashboardTitle: "D", widgets: [widget] },
  "chat-repair": { kind: "chat-repair", request: "r", history: [], dashboardTitle: "D", widgets: [widget], ...repair },
};

describe("variants never reach the prompt", () => {
  for (const kind of Object.keys(KINDS)) {
    it(`${kind}: the text is byte-identical and holds no variant`, () => {
      const a = JSON.stringify(buildPrompt({ ...KINDS[kind]!, schema: dirty, source: "s" } as BuildPromptInput));
      const b = JSON.stringify(buildPrompt({ ...KINDS[kind]!, schema: clean, source: "s" } as BuildPromptInput));
      expect(a).toBe(b);
      expect(a).not.toMatch(/kyiv|variants/i);
    });
  }
});
