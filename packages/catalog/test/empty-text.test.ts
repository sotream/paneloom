import { describe, expect, it } from "vitest";
import { choiceRows, dataCoversText, dataSpanText, periodOutsideData, emptyTitle, humanField, periodOf, shortDateRange, shortDateSpan, tableNoun, type QuerySpec } from "../src/index.js";

const q = (over: Partial<QuerySpec> = {}): QuerySpec => ({ source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 10, ...over }) as QuerySpec;
const between = (a: string, b: string, field = "created_at") => ({ field, op: "between", value: [a, b] }) as never;

describe("emptyTitle", () => {
  it("names the table and the period", () => {
    expect(emptyTitle(q({ filters: [between("2025-02-01", "2025-02-28")] }))).toBe("No leads from 1 to 28 Feb 2025");
  });
  it("a period alone across months, years, and a single day", () => {
    expect(emptyTitle(q({ filters: [between("2025-01-01", "2025-02-28")] }))).toBe("No leads from 1 Jan to 28 Feb 2025");
    expect(emptyTitle(q({ filters: [between("2025-01-01", "2026-02-28")] }))).toBe("No leads from 1 Jan 2025 to 28 Feb 2026");
    expect(emptyTitle(q({ filters: [between("2025-02-28", "2025-02-28")] }))).toBe("No leads on 28 Feb 2025");
  });
  it("no period and no filter is just the noun, with underscores as spaces", () => {
    expect(emptyTitle(q())).toBe("No leads");
    expect(emptyTitle(q({ table: "support_tickets" }))).toBe("No support tickets");
  });
  it("other conditions, at most two, then and more", () => {
    const f = (field: string, value: string) => ({ field, op: "eq", value }) as never;
    expect(emptyTitle(q({ filters: [f("stage", "won")] }))).toBe("No leads where stage is won");
    expect(emptyTitle(q({ filters: [between("2025-01-01", "2025-02-28"), f("stage", "won"), f("owner", "ann")] }))).toBe("No leads from 1 Jan to 28 Feb 2025 where stage is won and owner is ann");
    expect(emptyTitle(q({ filters: [f("a", "1"), f("b", "2"), f("c", "3")] }))).toBe("No leads where a is 1 and b is 2 and more");
  });
  it("a bucketed field's between is the period even with text bounds", () => {
    const query = q({ dimensions: [{ field: "created_at", alias: "m", bucket: "month" }] as never, filters: [between("2025-02-01T00:00:00Z", "2025-02-28T00:00:00Z")] });
    expect(periodOf(query)).toEqual({ field: "created_at", from: "2025-02-01T00:00:00Z", to: "2025-02-28T00:00:00Z" });
    expect(emptyTitle(query)).toBe("No leads from 1 to 28 Feb 2025");
  });
  it("tableNoun and shortDateRange", () => {
    expect(tableNoun("a_b_c")).toBe("a b c");
    expect(shortDateRange("x", "y")).toBe("from x to y");
  });
});

describe("periodOutsideData and dataSpanText", () => {
  it("wholly before or after the data is outside; any overlap, an edge day or an unreadable date is not", () => {
    const p = { from: "2025-02-01", to: "2025-02-28" };
    expect(periodOutsideData(p, "2026-01-03", "2026-03-25")).toBe(true);
    expect(periodOutsideData({ from: "2027-01-01", to: "2027-01-31" }, "2026-01-03", "2026-03-25")).toBe(true);
    expect(periodOutsideData({ from: "2026-03-25", to: "2026-04-30" }, "2026-01-03", "2026-03-25T10:00:00Z")).toBe(false);
    expect(periodOutsideData({ from: "2026-02-01", to: "2026-02-28" }, "2026-01-03", "2026-03-25")).toBe(false);
    expect(periodOutsideData({ from: "x", to: "y" }, "2026-01-03", "2026-03-25")).toBe(false);
  });
  it("the span at day granularity: the year once when shared, on both otherwise", () => {
    expect(dataSpanText("2026-01-03", "2026-03-25")).toBe("3 Jan – 25 Mar 2026");
    expect(dataSpanText("2025-12-28", "2026-03-25T00:00:00Z")).toBe("28 Dec 2025 – 25 Mar 2026");
    expect(dataSpanText("x", "2026-03-25")).toBeUndefined();
  });
});

describe("dataCoversText", () => {
  it("month granularity: same year, same month, different years", () => {
    expect(dataCoversText("2026-01-04", "2026-03-30")).toBe("Jan–Mar 2026");
    expect(dataCoversText("2026-01-04T10:00:00Z", "2026-01-30T10:00:00Z")).toBe("Jan 2026");
    expect(dataCoversText("2025-12-31", "2026-03-01")).toBe("Dec 2025–Mar 2026");
  });
  it("undefined when a bound is not a date", () => {
    expect(dataCoversText("a", "2026-03-01")).toBeUndefined();
  });
});

describe("the Period row of choiceRows", () => {
  const kpi = (query: QuerySpec) => ({ component: "KpiCard", props: { title: "T", polarity: "neutral" }, query }) as never;
  it("is added only on request, after the direction lines, with the source AI", () => {
    const query = q({ filters: [between("2025-02-01", "2025-02-28")] });
    expect(choiceRows(kpi(query)).map((r) => r.kind)).toEqual(["direction"]);
    expect(choiceRows(kpi(query), { period: true }).map((r) => [r.kind, r.field, r.text, r.who])).toEqual([
      ["direction", "polarity", "Direction unclear: a rise is not marked as good or bad", "ai"],
      ["period", "period", "Period: 1 – 28 Feb 2025, by Created at", "ai"],
    ]);
  });
  it("is absent when the query has no period", () => {
    expect(choiceRows(kpi(q()), { period: true }).map((r) => r.kind)).toEqual(["direction"]);
  });
});

describe("humanField and shortDateSpan", () => {
  it("a field name as a person reads it, and the span without its word", () => {
    expect(humanField("created_at")).toBe("Created at");
    expect(humanField("stage")).toBe("Stage");
    expect(shortDateSpan("2025-02-01", "2025-02-28")).toBe("1 to 28 Feb 2025");
    expect(shortDateSpan("2025-02-28", "2025-02-28")).toBe("28 Feb 2025");
    expect(shortDateSpan("2025-01-01", "2026-02-28")).toBe("1 Jan 2025 to 28 Feb 2026");
    expect(shortDateRange("2025-02-28", "2025-02-28")).toBe("on 28 Feb 2025");
  });
});
