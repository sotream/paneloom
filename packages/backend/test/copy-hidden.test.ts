import { describe, expect, it } from "vitest";
import type { Schema } from "@paneloom/data";
import { buildForAiParts, schemaLines } from "../src/copy.js";

const col = (name: string, type: "text" | "number", nativeType: string, extra: object = {}) => ({ name, type, nativeType, nullable: true, ...extra });

// a MySQL-typed schema, with and without the `redacted` flag introspection sets
const schema: Schema = {
  namespace: "shop",
  truncated: false,
  tables: [{ name: "users", kind: "table", columns: [col("id", "number", "int"), col("stage", "text", "varchar"), col("password_hash", "text", "varchar(64)"), col("nick", "text", "varchar(32)"), col("ssn_x", "text", "varchar(9)", { redacted: true })] }],
};

describe("schema lines leave out every hidden column", () => {
  it("default pattern, Settings list (bare, table.column, *.column) and the redacted flag", () => {
    for (const redact of [["nick"], ["users.nick"], ["*.nick"]]) {
      const lines = schemaLines(schema, redact);
      expect(lines).toEqual(["table users", "  id: number", "  stage: text"]);
    }
  });
  it("no hidden column in forAi or any part", () => {
    const { forAi, parts } = buildForAiParts({
      widget: { id: "w", component: "KpiCard", props: { title: "Users" }, query: { source: "shop", table: "users", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } },
      sql: "SELECT 1", sourceName: "Shop", schema, redactColumns: ["nick"], requests: [],
    });
    for (const text of [forAi, JSON.stringify(parts)]) for (const name of ["password_hash", "nick", "ssn_x"]) expect(text).not.toContain(name);
    expect(parts.schema).toContain("stage: text");
  });
});
