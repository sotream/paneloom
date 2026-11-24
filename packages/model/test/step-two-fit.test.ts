import { describe, expect, it } from "vitest";
import { buildPrompt, createScriptedProvider, fitStepTwo, generateDashboard, type ChatRequest, type SchemaInput, type SelectionRun } from "../src/index.js";

/** prompt-rules-mixed-value-and-entities: step 2 never leaves out a pinned or chosen table while cutting columns would let it in. */
const wide = (name: string, n: number): SchemaInput["tables"][number] => ({
  name, kind: "table",
  columns: [{ name: "id", type: "number" }, { name: `${name}_region_id`, type: "number" }, ...Array.from({ length: n }, (_, c) => ({ name: `a_rather_long_column_name_number_${c}`, type: "text" as const, values: ["alpha value", "beta value", "gamma value"] }))],
});
const REQUEST = "Revenue by region";
const build = (schema: SchemaInput) => buildPrompt({ kind: "generate", request: REQUEST, schema, source: "s" });
const run = (tables: SchemaInput["tables"], core: number): Extract<SelectionRun, { type: "schema" }> =>
  ({ type: "schema", schema: { tables }, core, selection: { via: "model", tables: tables.map((t) => t.name), total: 99 }, trace: {} as never, model: "m", elapsedMs: 0, spentMs: 0 });
const names = (s: SchemaInput, n: number) => s.tables.slice(0, n).map((t) => t.name);

describe("fitStepTwo", () => {
  it("a schema that fits is used as it is", () => {
    const r = run([wide("orders", 5), wide("customers", 5)], 2);
    const f = fitStepTwo(r, REQUEST, build);
    expect(f.schema).toBe(r.schema);
    expect(f.prompt).toEqual(build(r.schema));
  });

  it("chosen tables that do not fit lose columns, not their place; key and matching columns stay; neighbours go first", () => {
    const chosen = [wide("orders", 60), wide("customers", 60), wide("regions", 60)];
    chosen[2]!.columns.push({ name: "revenue", type: "number" });
    const r = run([...chosen, wide("neighbour_a", 20), wide("neighbour_b", 20)], 3);
    expect(build(r.schema).stats.tablesIncluded).toBeLessThan(3); // the plain fit would leave a chosen table out
    const f = fitStepTwo(r, REQUEST, build);
    expect(f.prompt.stats.tablesIncluded).toBe(3);
    expect(names(f.schema, 3)).toEqual(["orders", "customers", "regions"]);
    expect(f.prompt.stats.truncated).toBe(true);
    const block = JSON.parse(f.prompt.messages[1]!.content.split("<schema>\n")[1]!.split("\n</schema>")[0]!) as { tables: { name: string; columns: { name: string }[] }[] };
    expect(block.tables.map((t) => t.name)).toEqual(["orders", "customers", "regions"]);
    for (const t of block.tables) {
      const cols = t.columns.map((c) => c.name);
      expect(cols).toContain("id");
      expect(cols).toContain(`${t.name}_region_id`);
      expect(cols.length).toBeLessThan(62);
    }
    expect(block.tables[2]!.columns.map((c) => c.name)).toContain("revenue"); // matches the request
    // the neighbours keep their columns: they are left out as tables, never cut
    expect(f.schema.tables.slice(3)).toEqual(r.schema.tables.slice(3));
  });

  it("the fewest columns are dropped: one more column would not fit", () => {
    const r = run([wide("orders", 60), wide("customers", 60), wide("regions", 60)], 3);
    const f = fitStepTwo(r, REQUEST, build);
    const kept = f.schema.tables[0]!.columns.length - 2; // without the two key columns
    const more = { ...r.schema, tables: r.schema.tables.map((t) => ({ ...t, columns: t.columns.slice(0, kept + 3) })) };
    expect(build(more).stats.tablesIncluded).toBeLessThan(3);
  });
});

describe("fitStepTwo, size and hidden columns", () => {
  it("200 tables of 150 columns with 12 chosen: a binary search, at most 9 builds", () => {
    const tables = Array.from({ length: 200 }, (_, i) => wide(`t${i}`, 148));
    let builds = 0;
    const f = fitStepTwo(run(tables, 12), REQUEST, (s) => (builds++, build(s)));
    expect(builds).toBeLessThanOrEqual(9);
    expect(f.prompt.stats.tablesIncluded).toBe(12);
  });

  it("hidden columns take no place: a table with 30 hidden columns gives the prompt of the same table without them", () => {
    const base = [wide("orders", 60), wide("customers", 60), wide("regions", 60)];
    const hidden = base.map((t) => ({ ...t, columns: t.columns.flatMap((c, i) => (i % 2 === 0 && i < 60 ? [c, { name: `secret_${i}`, type: "text" as const, redacted: true }] : [c])) }));
    expect(hidden[0]!.columns.filter((c) => c.redacted).length).toBe(30);
    const a = fitStepTwo(run(base, 3), REQUEST, build);
    const b = fitStepTwo(run(hidden, 3), REQUEST, build);
    expect(a.prompt.stats.tablesIncluded).toBe(3);
    expect(b.prompt.messages).toEqual(a.prompt.messages);
    expect(JSON.stringify(b.prompt.messages)).not.toContain("secret_");
  });
});

describe("in a flow", () => {
  it("the selection's chosen tables all reach step 2 of generateDashboard", async () => {
    const fillers = Array.from({ length: 40 }, (_, i) => wide(`filler_${i}`, 10));
    const schema: SchemaInput = { tables: [...fillers, wide("orders", 60), wide("customers", 60), wide("regions", 60)] };
    const p = createScriptedProvider({ responses: [JSON.stringify({ tables: ["orders", "customers", "regions"] }), JSON.stringify({ clarification: { question: "Which?", options: ["a", "b"] } })] });
    const r = await generateDashboard({ request: REQUEST, schema, source: "s", provider: p });
    expect(r.selection?.tables.slice(0, 3)).toEqual(["orders", "customers", "regions"]);
    const step2 = (p.calls as ChatRequest[])[1]!.messages[1]!.content;
    for (const t of ["orders", "customers", "regions"]) expect(step2).toContain(`"name":"${t}"`);
  });
});
