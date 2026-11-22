import { describe, expect, it } from "vitest";
import { buildPrompt } from "@paneloom/model";
import { schemaForCase, seedSchemas, tierOf } from "../src/index.js";

// The real tier offline: everything here reads seeds/adventureworks.schema.json, with no database and no download.
const schema = seedSchemas.adventureworks;

describe("the AdventureWorks static schema", () => {
  it("holds 68 tables, 19 views and 2 materialized views, and offers 88 relations", () => {
    const kinds = Object.fromEntries(["table", "view", "materialized_view"].map((k) => [k, schema.tables.filter((t) => t.kind === k).length]));
    expect(kinds).toEqual({ table: 68, view: 19, materialized_view: 2 });
    expect(schema.tables).toHaveLength(89);
    expect(schema.relations).toHaveLength(88);
    expect(tierOf("adventureworks")).toBe("real");
  });
  it("does not fit the generate prompt, so selection runs", () => {
    const p = buildPrompt({ kind: "generate", request: "How many sales orders do we have?", schema: schemaForCase({ dataset: "adventureworks" }), source: "adventureworks" });
    expect(p.stats.tablesOmitted).toBeGreaterThan(0); // 72 of 89 when measured
  });
});

