import { describe, expect, it } from "vitest";
import { describeQuery, queryDetails, type QuerySpec } from "../src/index.js";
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

describe("queryDetails", () => {
  it("splits the lines of describeQuery by key", () => {
    const query = q({
      measures: [{ agg: "sum", field: "mrr", alias: "total" }, { agg: "count", alias: "n" }],
      dimensions: [{ field: "created_at", alias: "month", bucket: "month" }, { field: "country", alias: "country" }],
      filters: [
        { op: "between", field: "created_at", value: ["2026-01-01", "2026-11-30"] },
        { op: "eq", field: "status", value: "active" },
        { op: "is_not_null", field: "region" },
      ],
      orderBy: [{ by: "total", dir: "desc" }],
      limit: 10,
    });
    expect(queryDetails(query)).toEqual({
      period: "period: created_at from 2026-01-01 to 2026-11-30",
      filters: ["status is active", "region is not empty"],
      aggregation: "sum of mrr as total; count of rows as n",
      grouping: "by month of created_at as month; by country as country",
      sort: "highest total first",
      limit: "first 10 rows",
      joins: null,
    });
  });
  it("no filters, no period", () => {
    const d = queryDetails(q({ measures: [{ agg: "count", alias: "n" }] }));
    expect(d.filters).toEqual([]);
    expect(d.period).toBeNull();
    expect(d.grouping).toBeNull();
    expect(d.sort).toBeNull();
  });
  it("two periods are both named, and a period is not repeated in filters", () => {
    const d = queryDetails(q({ filters: [{ op: "between", field: "a", value: ["2026-01-01", "2026-02-01"] }, { op: "between", field: "b", value: ["2026-03-01", "2026-04-01"] }] }));
    expect(d.period).toBe("period: a from 2026-01-01 to 2026-02-01; period: b from 2026-03-01 to 2026-04-01");
    expect(d.filters).toEqual([]);
  });
  it("every line of describeQuery is in the details, in order", () => {
    const query = q({ measures: [{ agg: "avg", field: "a", alias: "v" }], dimensions: [{ field: "c", alias: "c" }], filters: [{ op: "gt", field: "a", value: 1 }], orderBy: [{ by: "v", dir: "asc" }, { by: "c", dir: "desc" }], limit: 1 });
    const d = queryDetails(query);
    const joined = [d.aggregation, d.grouping, d.period, ...d.filters, d.sort, d.limit].filter((x): x is string => x !== null).join("; ");
    expect(joined).toBe(describeQuery(query).slice(1).filter((l) => l !== "nothing is filtered").join("; "));
  });
});

describe("Filters in the query details", () => {
  it("hold only the widget's own query filters; a dashboard-level filter is not part of the spec and never appears", () => {
    const q = { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [{ field: "stage", op: "eq", value: "won" }], orderBy: [], limit: 1 } as QuerySpec;
    expect(queryDetails(q).filters).toEqual(["stage is won"]);
    expect(queryDetails({ ...q, filters: [] }).filters).toEqual([]);
  });
});

describe("the period text on a timestamp column", () => {
  it("still reads from the start to the end the model wrote (the half-open range is only in the SQL)", () => {
    const q = { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [{ field: "created_at", op: "between", value: ["2025-02-01", "2025-02-28"] }], orderBy: [], limit: 1 } as QuerySpec;
    expect(describeQuery(q)).toContain("period: created_at from 2025-02-01 to 2025-02-28");
    expect(queryDetails(q).period).toBe("period: created_at from 2025-02-01 to 2025-02-28");
  });
});
