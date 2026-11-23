import { describe, expect, it } from "vitest";
import { buildPrompt, fitStepTwo, stepTwoSchema, type SelectionRun } from "@paneloom/model";
import { evalCases, schemaForCase } from "../src/index.js";

/** prompt-rules-mixed-value-and-entities: step 2 never leaves out a chosen table of erp-spend-by-supplier-country, also when a repair has little room. */
describe("the step-2 fit on the erp seed", () => {
  const c = evalCases.find((x) => x.id === "erp-spend-by-supplier-country")!;
  const chosen = ["purchase_order_lines", "purchase_orders", "suppliers"];
  const schema = stepTwoSchema(schemaForCase(c, {}), chosen, [], c.prompt);
  const run = { type: "schema", schema, core: 3, selection: { via: "model", tables: schema.tables.map((t) => t.name), total: 45 }, trace: {}, model: "m", elapsedMs: 0, spentMs: 0 } as unknown as Extract<SelectionRun, { type: "schema" }>;
  const names = (s: { tables: { name: string }[] }, n: number) => s.tables.slice(0, n).map((t) => t.name);

  it("the generate prompt holds the three chosen tables whole", () => {
    const f = fitStepTwo(run, c.prompt, (s) => buildPrompt({ kind: "generate", request: c.prompt, schema: s, source: "erp" }));
    expect(f.schema).toBe(schema);
    expect(names(schema, f.prompt.stats.tablesIncluded).slice(0, 3)).toEqual(chosen);
  });

  it("a repair with a long previous answer cuts columns, not a chosen table", () => {
    // prompt-diet: the shorter system text leaves room, so the chosen tables are made wider (columns after their own, which the cut drops first)
    const pad = Array.from({ length: 30 }, (_, i) => ({ name: `padding_column_with_a_long_name_${i}`, type: "text" as const }));
    const wide = { ...schema, tables: schema.tables.map((t, i) => (i < 3 ? { ...t, columns: [...t.columns, ...pad] } : t)) };
    const wideRun = { ...run, schema: wide };
    const build = (s: typeof schema) => buildPrompt({ kind: "repair", request: c.prompt + "x".repeat(1900), schema: s, source: "erp", previousOutput: "p".repeat(6000), issues: [{ code: "x", path: "/", message: "m" }] });
    expect(build(wide).stats.tablesIncluded).toBeLessThan(3); // the plain fit leaves suppliers out
    const f = fitStepTwo(wideRun, c.prompt, build);
    expect(f.prompt.stats.tablesIncluded).toBe(3);
    expect(names(f.schema, 3)).toEqual(chosen);
    const block = f.prompt.messages[1]!.content;
    for (const col of ["line_total", "country"]) expect(block).toContain(`"name":"${col}"`);
  });
});
