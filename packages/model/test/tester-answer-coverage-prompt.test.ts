// Black-box test of answer-coverage model-prompt "The chat prompt asks for the filter of each option", from the delta spec only.
import { describe, expect, it } from "vitest";
import { buildPrompt, type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { ROWS_LINE } from "./tester-answer-coverage-lines.js";

const schema: SchemaInput = { tables: [{ name: "bills", columns: [{ name: "id", type: "number" }] }] };
const widget = {
  id: "w1", component: "BarChart", props: { title: "T" },
  query: { source: "s", table: "bills", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10 },
};
const build = (kind: string, priorClarifications: number) =>
  buildPrompt({
    kind, schema, source: "s", priorClarifications, request: "Total?", history: [], dashboardTitle: "D", widget,
    instruction: "Rename it", widgets: [widget], others: [{ id: "w2", component: "KpiCard", layout: { col: 0, row: 4, w: 3, h: 2 } }],
    previousOutput: "{}", issues: [{ code: "invalid_value", path: "/widgets", message: "x" }],
  } as unknown as BuildPromptInput);

describe("the rows line", () => {
  it.each(["generate", "repair", "edit", "edit-repair", "chat", "chat-repair"])("%s: once in chat and chat-repair while a question is allowed, else absent", (kind) => {
    for (const prior of [0, 1, 2]) {
      const lines = build(kind, prior).messages[0]!.content.split("\n");
      const at = lines.flatMap((l, i) => (l === ROWS_LINE ? [i] : []));
      expect(at.length, `${kind}/${prior}`).toBe(kind.startsWith("chat") && prior < 2 ? 1 : 0);
      if (at.length) expect(lines[at[0]! - 1]).toMatch(/^- A question is at most 200 characters and each option at most 80/);
    }
  });
});
