import { readFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { catalog, componentNames, dashboardSchema, issueCodes, layoutRules } from "../src/index.js";
import { generatedFiles } from "../src/generate.js";
import { EXAMPLE, clone, mutate, read, withWidgets } from "./helpers.js";

const root = new URL("../", import.meta.url);
const dashboardSchemaFile = read("schema/dashboard.v1.schema.json") as Record<string, unknown>;
const catalogFile = read("schema/catalog.v1.json") as { version: number; layout: unknown; components: { name: string; usage: string; variants: string[]; size: unknown; data: unknown }[] };

describe("generated files", () => {
  it("exist and parse with the stated header", () => {
    expect(dashboardSchemaFile).toMatchObject({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      $id: "urn:paneloom:schema:dashboard:1",
      title: "Paneloom dashboard description, version 1",
    });
    expect(catalogFile.version).toBe(1);
    expect((catalogFile.layout as { columns: number }).columns).toBe(12);
    expect(catalogFile.components.map((c) => c.name)).toEqual([...componentNames]);
  });
  it("are reproducible and in step with the committed files", () => {
    expect(generatedFiles()).toEqual(generatedFiles());
    for (const [rel, content] of generatedFiles())
      expect(readFileSync(new URL(rel, root), "utf8"), `${rel} is stale: run pnpm --filter @paneloom/catalog build:schemas`).toBe(content);
  });
  it("the schema description points to validateDashboard for the non-structural rules", () => {
    expect(typeof dashboardSchemaFile["description"]).toBe("string");
    expect(dashboardSchemaFile["description"]).toMatch(/validateDashboard/);
  });
  it("are UTF-8 with 2-space indentation and a trailing newline", () => {
    for (const rel of ["schema/dashboard.v1.schema.json", "schema/catalog.v1.json"]) {
      const text = readFileSync(new URL(rel, root), "utf8");
      expect(text.endsWith("\n"), rel).toBe(true);
      expect(text.startsWith("\uFEFF"), rel).toBe(false);
      expect(text.split("\n").filter((l) => /^\t/.test(l) || ((/^ +/.exec(l)?.[0].length ?? 0) % 2) === 1).slice(0, 3), rel).toEqual([]);
      expect(text, rel).toMatch(/^\{\n {2}"/);
    }
  });
  it("the package build regenerates the schema files", () => {
    const scripts = (read("package.json") as { scripts: Record<string, string> }).scripts;
    expect(scripts["build"]).toContain("build:schemas");
    expect(scripts["build:schemas"]).toContain("tsc -p tsconfig.build.json");
    expect(scripts["build:schemas"]).toContain("schema-cli.js");
  });
  it("catalog file matches the code", () => {
    expect(catalogFile.layout).toEqual(JSON.parse(JSON.stringify(layoutRules)));
    for (const c of catalogFile.components) {
      const e = catalog[c.name as keyof typeof catalog];
      expect({ usage: c.usage, variants: c.variants, size: c.size, data: c.data }).toEqual(JSON.parse(JSON.stringify({ usage: e.usage, variants: e.variants, size: e.size, data: e.data })));
    }
  });
});

describe("JSON Schema agreement", () => {
  const logs: unknown[] = [];
  const ajv = new Ajv2020({ strict: true, logger: { log: (m: unknown) => logs.push(m), warn: (m: unknown) => logs.push(m), error: (m: unknown) => logs.push(m) } });
  const validate = ajv.compile(dashboardSchemaFile);

  it("compiles strictly without warnings and has no external references", () => {
    expect(logs).toEqual([]);
    const refs = JSON.stringify(dashboardSchemaFile).match(/"\$ref":"[^"]*"/g) ?? [];
    for (const r of refs) expect(r).toMatch(/"\$ref":"#/);
    expect(JSON.stringify(dashboardSchemaFile).match(/"\$id"/g)).toHaveLength(1);
  });

  const valid = [EXAMPLE, ...["crm-overview", "empty", "all-components"].map((n) => read(`fixtures/v1/${n}.json`))];
  const invalid: [string, unknown][] = [
    ["unknown key", mutate(["/widgets/0/colour", "red"])],
    ["unknown component", mutate(["/widgets/0/component", "Gauge"])],
    ["bad enum", mutate(["/widgets/0/props/format", "euro"])],
    ["missing prop", mutate(["/widgets/0/props/title", undefined])],
    ["measure without field", mutate(["/widgets/0/query/measures/0", { agg: "sum", alias: "x" }])],
    ["between with three values", mutate(["/widgets/2/query/filters", [{ field: "a", op: "between", value: [1, 2, 3] }]])],
    ["control character", mutate(["/title", "A\nB"])],
    ["col out of range", mutate(["/widgets/0/layout/col", 12])],
    ["confidence out of range", mutate(["/widgets/0/confidence", 2])],
    ["25 widgets", { ...clone(EXAMPLE), widgets: Array.from({ length: 25 }, (_, i) => ({ ...clone(EXAMPLE.widgets[0]!), id: `w${i}` })) }],
    ["null filter value", mutate(["/widgets/2/query/filters", [{ field: "a", op: "eq", value: null }]])],
    ["is_null with value", mutate(["/widgets/2/query/filters", [{ field: "a", op: "is_null", value: 1 }]])],
    ["wrong version", mutate(["/version", 2])],
  ];
  it.each(valid.map((d, i) => [i, d] as const))("valid document %s", (_i, doc) => {
    expect(validate(doc)).toBe(true);
    expect(dashboardSchema.safeParse(doc).success).toBe(true);
  });
  it.each(invalid)("invalid: %s, same verdict as zod", (_name, doc) => {
    expect(validate(doc)).toBe(false);
    expect(dashboardSchema.safeParse(doc).success).toBe(false);
  });
  it("semantic rules are not in the JSON Schema", () => {
    const overlap = mutate(["/widgets/2/layout", { col: 0, row: 3, w: 6, h: 3 }]);
    expect(validate(overlap)).toBe(true);
  });
  it("a document with an extra widget stays valid", () => {
    expect(validate(withWidgets())).toBe(true);
  });
});

describe("documentation", () => {
  const doc = readFileSync(new URL("../../../docs/catalog.md", import.meta.url), "utf8");
  it("lists every code and component", () => {
    for (const c of [...issueCodes, ...componentNames]) expect(doc, c).toContain(c);
  });
  it("documents regeneration and versioning", () => {
    expect(doc).toContain("pnpm --filter @paneloom/catalog build:schemas");
    expect(doc).toMatch(/^#+ Versioning/m);
    for (const w of ["version", "migrateDashboard", "fixtures"]) expect(doc).toContain(w);
  });
});
