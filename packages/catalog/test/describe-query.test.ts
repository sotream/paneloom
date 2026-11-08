import { describe, expect, it } from "vitest";
import { describeQuery, type QuerySpec } from "../src/index.js";
import { OPS } from "../src/schema.js";
import { clone } from "./helpers.js";

const base: QuerySpec = { source: "crm", table: "deals", measures: [], dimensions: [], filters: [], orderBy: [], limit: 100 };
const q = (p: Partial<QuerySpec>): QuerySpec => ({ ...base, ...p });

describe("describeQuery", () => {
  it("a grouped sum, highest first", () => {
    const lines = describeQuery(
      q({ measures: [{ agg: "sum", field: "mrr", alias: "total" }], dimensions: [{ field: "country", alias: "country" }], orderBy: [{ by: "total", dir: "desc" }], limit: 10 }),
    );
    expect(lines).toEqual(["from deals of crm", "sum of mrr as total", "by country as country", "nothing is filtered", "highest total first", "first 10 rows"]);
  });
  it("every measure kind", () => {
    const lines = describeQuery(
      q({
        measures: [
          { agg: "count", alias: "n" },
          { agg: "count", field: "id", alias: "ids" },
          { agg: "count_distinct", field: "id", alias: "d" },
          { agg: "sum", field: "a", alias: "s" },
          { agg: "avg", field: "a", alias: "v" },
          { agg: "min", field: "a", alias: "lo" },
          { agg: "max", field: "a", alias: "hi" },
        ],
      }),
    );
    expect(lines.slice(1, 8)).toEqual([
      "count of rows as n", "count of id as ids", "number of distinct of id as d", "sum of a as s", "average of a as v", "smallest of a as lo", "largest of a as hi",
    ]);
  });
  it("a bucket dimension and a sort on a dimension", () => {
    const lines = describeQuery(q({ dimensions: [{ field: "created_at", alias: "month", bucket: "month" }], orderBy: [{ by: "month", dir: "asc" }], limit: 1 }));
    expect(lines).toContain("by month of created_at as month");
    expect(lines).toContain("sorted by month, ascending");
    expect(lines).toContain("first 1 row");
    expect(describeQuery(q({ dimensions: [{ field: "c", alias: "c" }], orderBy: [{ by: "c", dir: "desc" }] }))).toContain("sorted by c, descending");
    expect(describeQuery(q({ measures: [{ agg: "count", alias: "n" }], orderBy: [{ by: "n", dir: "asc" }] }))).toContain("lowest n first");
  });
  it("a period from a between on dates", () => {
    const lines = describeQuery(q({ filters: [{ field: "month", op: "between", value: ["2026-01-01", "2026-11-30"] }] }));
    expect(lines).toContain("period: month from 2026-01-01 to 2026-11-30");
    expect(lines).toContain("month between 2026-01-01 and 2026-11-30");
    expect(lines).not.toContain("nothing is filtered");
  });
  it("a period from a between on a bucketed field", () => {
    const lines = describeQuery(q({ dimensions: [{ field: "t", alias: "m", bucket: "month" }], filters: [{ field: "t", op: "between", value: [1, 2] }] }));
    expect(lines).toContain("period: t from 1 to 2");
  });
  it("a number between is not a period", () => {
    expect(describeQuery(q({ filters: [{ field: "n", op: "between", value: [1, 5] }] })).some((l) => l.startsWith("period"))).toBe(false);
  });
  it("no filters", () => {
    expect(describeQuery(q({ measures: [{ agg: "count", alias: "n" }] }))).toContain("nothing is filtered");
  });
  it("an empty query", () => {
    expect(describeQuery(base)).toEqual(["from deals of crm", "nothing is filtered", "first 100 rows"]);
  });
  it("every operator reads in words, never as a token", () => {
    const value = (op: string) => (["in", "not_in", "between"].includes(op) ? ["a", "b"] : "a");
    for (const op of OPS) {
      const f = ["is_null", "is_not_null"].includes(op) ? { field: "x", op } : { field: "x", op, value: value(op) };
      const line = describeQuery(q({ filters: [f as never] })).find((l) => l.startsWith("x "));
      expect(line, op).toBeTruthy();
      expect(line, op).not.toMatch(/_|\b(eq|neq|gte?|lte?)\b/);
    }
    expect(describeQuery(q({ filters: [{ field: "x", op: "in", value: ["a", "b"] }, { field: "y", op: "is_null" }] }))).toEqual([
      "from deals of crm", "x is one of a, b", "y is empty", "first 100 rows",
    ]);
  });
  it("does not change its input", () => {
    const input = q({ measures: [{ agg: "sum", field: "a", alias: "s" }], filters: [{ field: "d", op: "between", value: ["2026-01-01", "2026-02-01"] }] });
    const copy = clone(input);
    describeQuery(input);
    expect(input).toEqual(copy);
  });
});
