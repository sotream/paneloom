import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { fieldsOf, isPinned, sortOptions, sortValue, withDirection, withPins, withSort, withTitle } from "../src/canvas/settings-model.js";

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
  it("sort: later entries stay unless they name the same alias; props.sort follows only for a column", () => {
    const w = table({ query: { ...(table() as unknown as { query: object }).query, orderBy: [{ by: "total", dir: "desc" }, { by: "stage", dir: "asc" }] } });
    expect(sortValue(w)).toBe("total|desc");
    const a = withSort(w, "stage|desc") as unknown as { query: { orderBy: unknown[] }; props: { sort?: unknown } };
    expect(a.query.orderBy).toEqual([{ by: "stage", dir: "desc" }]); // the old second entry named the same alias, so it goes
    expect(a.props.sort).toEqual({ field: "stage", direction: "desc" });
    const none = withSort(w, "none") as unknown as { query: { orderBy: unknown[] }; props: { sort?: unknown } };
    expect(none.query.orderBy).toEqual([{ by: "stage", dir: "asc" }]);
    expect(none.props.sort).toBeUndefined();
  });
  it("sort options name a measure highest/lowest first and a dimension ascending/descending", () => {
    expect(sortOptions(table()).map((o) => o.label)).toEqual([
      "Not sorted",
      "Total vs average, highest first", "Total vs average, lowest first",
      "avg, highest first", "avg, lowest first",
      "Stage, descending", "Stage, ascending",
    ]);
  });
  it("an empty optional title removes the prop; a required one keeps the text", () => {
    expect((withTitle(table(), "") as unknown as { props: { title?: string } }).props.title).toBeUndefined();
    expect((withTitle(table(), "New") as unknown as { props: { title?: string } }).props.title).toBe("New");
  });
});
