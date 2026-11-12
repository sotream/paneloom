import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { directionWord, fieldsOf, isPinned, sortDirection, sortOptions, sortText, sortValue, withDirection, withPins, withSortBy, withSortDirection, withTitle } from "../src/canvas/settings-model.js";

const table = (over: Record<string, unknown> = {}): Widget =>
  ({
    id: "t", component: "DataTable", layout: { col: 0, row: 0, w: 8, h: 4 }, confidence: 0.8,
    props: {
      title: "T",
      columns: [
        { field: "stage", label: "Stage", type: "text", priority: 1 },
        { field: "total", label: "Total vs average", type: "delta", priority: 1, previous: "avg" },
      ],
    },
    query: { source: "s", table: "x", measures: [{ agg: "count", alias: "total" }, { agg: "count", alias: "avg" }], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 10 },
    ...over,
  }) as unknown as Widget;

describe("settings model", () => {
  it("a table's direction row has the column's path, id and detail", () => {
    const f = fieldsOf(table()).find((x) => x.kind === "polarity")!;
    expect(f).toMatchObject({ id: "polarity:total", detail: "Total vs average", column: "total", paths: ["/props/columns/total/polarity"] });
  });
  it("withDirection writes one column's polarity only", () => {
    const f = fieldsOf(table()).find((x) => x.kind === "polarity")!;
    const next = withDirection(table(), f, "lower_is_better") as unknown as { props: { columns: { field: string; polarity?: string }[] } };
    expect(next.props.columns.map((c) => c.polarity)).toEqual([undefined, "lower_is_better"]);
  });
  it("pins: add, remove, the limit of 8, and pressed only when every path is pinned", () => {
    const sort = fieldsOf(table()).find((x) => x.kind === "sort")!;
    const w = table({ pinned: ["/query/orderBy"] });
    expect(isPinned(w, sort)).toBe(false);
    expect(withPins(w, sort, true)).toEqual(["/query/orderBy", "/props/sort"]);
    expect(withPins(table({ pinned: ["/query/orderBy", "/props/sort"] }), sort, false)).toEqual([]);
    const full = table({ pinned: ["/props/a", "/props/b", "/props/c", "/props/d", "/props/e", "/props/f", "/props/g"] });
    expect(withPins(full, sort, true)).toBeUndefined();
  });
  const withOrder = (orderBy: unknown[]) => table({ query: { ...(table() as unknown as { query: object }).query, orderBy } });
  const bar = (over: Record<string, unknown> = {}, orderBy: unknown[] = []): Widget =>
    ({
      id: "b", component: "BarChart", layout: { col: 0, row: 0, w: 6, h: 3 }, confidence: 0.8, props: { title: "B", ...over },
      query: { source: "s", table: "x", measures: [{ agg: "count", alias: "lead_count" }], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy, limit: 10 },
    }) as unknown as Widget;
  type Out = { query: { orderBy: unknown[] }; props: { categoryOrder?: string; sort?: unknown } };

  it("table: the first orderBy entry is replaced, a later entry for another alias stays, props.sort follows a column only", () => {
    const w = withOrder([{ by: "total", dir: "desc" }, { by: "stage", dir: "asc" }]);
    expect(sortValue(w)).toBe("total");
    expect(sortDirection(w)).toBe("desc");
    const a = withSortBy(w, "stage") as unknown as Out;
    expect(a.query.orderBy).toEqual([{ by: "stage", dir: "desc" }]); // the direction is kept; the old second entry named the same alias
    expect(a.props.sort).toEqual({ field: "stage", direction: "desc" });
    const flipped = withSortDirection(w, "asc") as unknown as Out;
    expect(flipped.query.orderBy).toEqual([{ by: "total", dir: "asc" }, { by: "stage", dir: "asc" }]);
    expect(flipped.props.sort).toEqual({ field: "total", direction: "asc" });
  });
  it("table: options are the aliases with column labels and no Natural order; with no sort the value is empty and there is no toggle", () => {
    expect(sortOptions(table()).map((o) => o.label)).toEqual(["Total vs average", "avg", "Stage"]);
    expect(sortValue(table())).toBe("");
    expect(sortDirection(table())).toBeNull();
    expect(withSortBy(table(), "total") as unknown as Out).toMatchObject({ query: { orderBy: [{ by: "total", dir: "desc" }] } }); // a measure starts descending
    expect(withSortBy(table(), "stage") as unknown as Out).toMatchObject({ query: { orderBy: [{ by: "stage", dir: "asc" }] } }); // a category ascending
  });
  it("bar: the measure descending is value_desc, the rest is natural, Natural order clears orderBy", () => {
    const w = bar();
    expect(sortOptions(w).map((o) => o.label)).toEqual(["lead count", "stage", "Natural order"]);
    const measureAsc = withSortDirection(w, "asc") as unknown as Out;
    expect(measureAsc.query.orderBy).toEqual([{ by: "lead_count", dir: "asc" }]);
    expect(measureAsc.props.categoryOrder).toBe("natural");
    const measureDesc = withSortBy(bar({ categoryOrder: "natural" }, [{ by: "lead_count", dir: "asc" }]), "lead_count", "desc") as unknown as Out;
    expect(measureDesc.props.categoryOrder).toBe("value_desc");
    const category = withSortBy(w, "stage") as unknown as Out;
    expect(category.query.orderBy).toEqual([{ by: "stage", dir: "asc" }]);
    expect(category.props.categoryOrder).toBe("natural");
    const natural = withSortBy(w, "natural") as unknown as Out;
    expect(natural.query.orderBy).toEqual([]);
    expect(natural.props.categoryOrder).toBe("natural");
  });
  it("bar: a stored dashboard reads back, value_desc as the measure descending, natural as orderBy[0] or Natural order", () => {
    expect([sortValue(bar()), sortDirection(bar())]).toEqual(["lead_count", "desc"]);
    expect([sortValue(bar({ categoryOrder: "value_desc" }, [{ by: "stage", dir: "asc" }])), sortDirection(bar({ categoryOrder: "value_desc" }, [{ by: "stage", dir: "asc" }]))]).toEqual(["lead_count", "desc"]);
    expect([sortValue(bar({ categoryOrder: "natural" })), sortDirection(bar({ categoryOrder: "natural" }))]).toEqual(["natural", null]);
    expect([sortValue(bar({ categoryOrder: "natural" }, [{ by: "stage", dir: "desc" }])), sortDirection(bar({ categoryOrder: "natural" }, [{ by: "stage", dir: "desc" }]))]).toEqual(["stage", "desc"]);
  });
  it("the words: a measure is highest or lowest first, a category descending or ascending; the history text", () => {
    expect(directionWord(bar(), "lead_count", "desc")).toBe("Highest first");
    expect(directionWord(bar(), "lead_count", "asc")).toBe("Lowest first");
    expect(directionWord(bar(), "stage", "desc")).toBe("Descending");
    expect(directionWord(bar(), "stage", "asc")).toBe("Ascending");
    expect(sortText(withSortDirection(bar(), "asc"))).toBe("lead count, lowest first");
    expect(sortText(withSortBy(bar(), "natural"))).toBe("Natural order");
  });
  it("an empty optional title removes the prop; a required one keeps the text", () => {
    expect((withTitle(table(), "") as unknown as { props: { title?: string } }).props.title).toBeUndefined();
    expect((withTitle(table(), "New") as unknown as { props: { title?: string } }).props.title).toBe("New");
  });
});
