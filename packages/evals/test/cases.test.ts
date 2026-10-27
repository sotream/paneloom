import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkTypes, evalCases, seedSchemas } from "../src/index.js";
import { read } from "./helpers.js";

describe("seeds", () => {
  it("the files", () => {
    for (const f of ["crm.sql", "infra.sql"]) {
      const text = read(`seeds/${f}`);
      expect(text.endsWith("\n")).toBe(true);
      expect(text.endsWith("\n\n")).toBe(false);
      expect(text).not.toMatch(/random\(|now\(/i);
    }
    const spec = new URL("../../../openspec/changes/add-model-layer/specs/eval-harness/spec.md", import.meta.url);
    if (existsSync(spec)) {
      const blocks = [...readFileSync(spec, "utf8").matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1]);
      expect(read("seeds/crm.sql")).toBe(blocks[0]!.trimEnd() + "\n");
      expect(read("seeds/infra.sql")).toBe(blocks[1]!.trimEnd() + "\n");
    }
  });
});

describe("static schemas", () => {
  it("shapes", () => {
    const crm = seedSchemas.crm.tables[0]!;
    expect(seedSchemas.crm.namespace).toBe("crm");
    expect(crm.name).toBe("leads");
    expect(crm.columns.map((c) => [c.name, c.type, c.nullable])).toEqual([
      ["id", "number", false], ["name", "text", false], ["email", "text", true], ["source", "text", false], ["stage", "text", false],
      ["owner", "text", true], ["amount", "number", true], ["created_at", "timestamp", false], ["closed_at", "timestamp", true],
    ]);
    const infra = seedSchemas.infra.tables[0]!;
    expect(infra.name).toBe("metrics");
    expect(infra.columns.map((c) => c.name)).toEqual(["id", "cluster", "host", "metric", "value", "ts"]);
    expect(infra.columns.find((c) => c.name === "value")).toMatchObject({ nativeType: "double precision", nullable: true });
    for (const c of [...crm.columns, ...infra.columns]) expect(c).not.toHaveProperty("samples");
  });
});

describe("cases", () => {
  const ids = ["crm-total-leads", "crm-funnel-by-stage", "crm-leads-per-month", "crm-won-amount", "crm-leads-by-source", "crm-recent-leads", "crm-ambiguous", "infra-avg-cpu-by-host", "infra-cpu-over-time", "infra-max-memory", "infra-readings-per-cluster", "infra-disk-table", "infra-filter-by-cluster"];
  const types = [
    ["status", "has_component", "uses_table", "uses_aggregation", "no_error_widgets", "result_scalar"],
    ["status", "has_component", "uses_column", "uses_aggregation", "result_values"],
    ["status", "has_component", "uses_bucket", "uses_aggregation", "result_values"],
    ["status", "has_component", "uses_aggregation", "filter_on", "result_scalar"],
    ["status", "has_component", "uses_column", "uses_aggregation", "result_values"],
    ["status", "has_component", "uses_column", "uses_column", "uses_column", "ordered_by", "limit_at_most"],
    ["status", "clarification"],
    ["status", "has_component", "uses_column", "uses_aggregation", "filter_on", "result_values"],
    ["status", "has_component", "uses_bucket", "uses_aggregation", "filter_on"],
    ["status", "has_component", "uses_aggregation", "filter_on", "result_scalar"],
    ["status", "has_component", "uses_column", "uses_aggregation", "result_values"],
    ["status", "has_component", "uses_column", "uses_aggregation", "filter_on", "result_values"],
    ["status", "has_component", "has_component", "has_filter_widget_on", "filter_on"],
  ];
  it("the table", () => {
    expect(evalCases.map((c) => c.id)).toEqual(ids);
    expect(evalCases.map((c) => c.dataset)).toEqual(ids.map((i) => (i.startsWith("crm") ? "crm" : "infra")));
    expect(evalCases.map((c) => c.checks.map((k) => k.type))).toEqual(types);
    expect(evalCases.find((c) => c.id === "crm-total-leads")!.prompt).toBe("How many leads do we have?");
    expect(evalCases.find((c) => c.id === "crm-ambiguous")!.prompt).toBe("Show me the best ones.");
    expect(readdirSync(new URL("../cases", import.meta.url)).sort()).toEqual(ids.map((i) => `${i}.json`).sort());
  });
  it("files are valid", () => {
    const seen = new Set<string>();
    for (const c of evalCases) {
      expect(c.id).toMatch(/^[a-z][a-z0-9-]{0,63}$/);
      expect(seen.has(c.id)).toBe(false);
      seen.add(c.id);
      expect(["crm", "infra"]).toContain(c.dataset);
      for (const k of c.checks) expect(checkTypes as readonly string[]).toContain(k.type);
    }
  });
  it("scripted files exist and are valid answers", async () => {
    const { validateDashboard } = await import("@paneloom/catalog");
    for (const c of evalCases) {
      const file = JSON.parse(read(`scripted/${c.id}.json`)) as { responses: string[] };
      expect(file.responses.length).toBeGreaterThan(0);
      const parsed = JSON.parse(file.responses[0]!) as Record<string, unknown>;
      if (c.id === "crm-ambiguous") {
        expect(Object.keys(parsed)).toEqual(["clarification"]);
        continue;
      }
      const s = seedSchemas[c.dataset].tables[0]!;
      const schema = { sources: { [c.dataset]: { tables: [{ name: s.name, columns: s.columns.map((x) => ({ name: x.name, type: x.type })) }] } } };
      const r = validateDashboard(parsed, { schema });
      expect(r.ok, c.id + JSON.stringify(r.ok ? [] : r.errors)).toBe(true);
    }
  });
});
