import { describe, expect, it } from "vitest";
import { withPromptRules, type Schema } from "../src/index.js";

const col = (name: string, extra = {}) => ({ name, type: "text" as const, nativeType: "text", nullable: true, ...extra });
const schema: Schema = {
  namespace: "public",
  truncated: false,
  tables: [{ name: "t", kind: "table", columns: [col("status", { values: ["Open", "open", "Closed"] }), col("brand", { distinct: 40 }), col("city", { values: ["Kyiv"] }), col("secret_col", { redacted: true }), col("n", { type: "number" })] }],
  valueRules: [],
};
const rule = (column: string, name: string, values: string[]) => ({ table: "t", column, name, values });

describe("withPromptRules", () => {
  const out = withPromptRules(schema, [rule("status", "Open", ["Open", "open"]), rule("brand", "Acme", ["acme", "ACME"]), rule("city", "Kyiv", ["kyiv"]), rule("secret_col", "X", ["x"]), rule("n", "Y", ["y"])]);
  const by = (n: string) => out.tables[0]!.columns.find((c) => c.name === n)!;
  it("names only where values go with them", () => {
    expect(by("status").merged).toEqual(["Open"]);
    expect(by("brand").merged).toBe(true);
    expect(by("city").merged).toBe(true);
  });
  it("nothing for a hidden or an inactive column, and no spelling anywhere", () => {
    expect(by("secret_col").merged).toBeUndefined();
    expect(by("n").merged).toBeUndefined();
    expect("valueRules" in out).toBe(false);
    expect(JSON.stringify(out)).not.toMatch(/acme|ACME|kyiv"/);
  });
  it("a long name leaves a mark; no rule leaves the schema as it was", () => {
    const l = withPromptRules(schema, [rule("status", "Open", ["a"]), rule("status", "x".repeat(65), ["b"])]);
    expect(l.tables[0]!.columns[0]!.merged).toEqual(["Open"]);
    expect(l.tables[0]!.columns[0]!.mergedMore).toBe(true);
    const { valueRules: _v, ...same } = schema; void _v;
    expect(withPromptRules(schema, [])).toEqual(same);
  });
});
