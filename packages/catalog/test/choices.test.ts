import { describe, expect, it } from "vitest";
import { choiceGroups, choiceRows, currentSortText, sortLabel } from "../src/index.js";

const query = (over: Record<string, unknown> = {}) => ({ source: "s", table: "t", measures: [{ agg: "count", alias: "total" }, { agg: "count", alias: "avg" }], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 10, ...over });
const kpi = (over: Record<string, unknown> = {}) => ({ component: "KpiCard", props: { title: "Leads", polarity: "lower_is_better" }, query: query(), ...over }) as never;
const table = (over: Record<string, unknown> = {}) =>
  ({
    component: "DataTable",
    props: {
      title: "By stage",
      columns: [
        { field: "stage", label: "Stage", type: "text", priority: 1 },
        { field: "total", label: "Total vs average", type: "delta", priority: 1, previous: "avg" },
        { field: "rate", label: "Rate", type: "delta", priority: 1, previous: "avg", polarity: "higher_is_better" },
      ],
    },
    query: query(),
    ...over,
  }) as never;
const NEUTRAL = "Direction unclear: a rise is not marked as good or bad";

describe("choiceRows", () => {
  it("a KPI card: assumptions are the AI's, an unpinned direction is the AI's, a pinned title is yours", () => {
    expect(choiceRows(kpi({ assumptions: ["Counts leads."], props: { title: "Won leads" }, pinned: ["/props/title"] }))).toEqual([
      { kind: "assumption", text: "Counts leads.", who: "ai", index: 0 },
      { kind: "direction", field: "polarity", text: NEUTRAL, who: "ai" },
      { kind: "pinned", field: "title", text: "Title: Won leads", who: "you" },
    ]);
  });
  it("a pinned direction is the direction line, with source you, and not a second row", () => {
    const rows = choiceRows(kpi({ pinned: ["/props/polarity"] }));
    expect(rows).toEqual([{ kind: "direction", field: "polarity", text: "Lower is better", who: "you" }]);
  });
  it("a table: each delta column's line follows its own pin", () => {
    const rows = choiceRows(table({ pinned: ["/props/columns/total/polarity"] }));
    expect(rows).toEqual([
      { kind: "direction", field: "polarity:total", text: `Total vs average: ${NEUTRAL}`, who: "you" },
      { kind: "direction", field: "polarity:rate", text: "Rate: Higher is better", who: "ai" },
    ]);
  });
  it("a pin made by pressing the toggle on an unchanged AI value counts as yours", () => {
    expect(choiceRows(kpi({ props: { title: "Leads" }, pinned: ["/props/polarity", "/props/title"] })).map((r) => r.who)).toEqual(["you", "you"]);
  });
  it("sort: a bar chart shows its category order, a table its first orderBy, only when every path is pinned", () => {
    const bar = (pinned: string[], order?: string) => ({ component: "BarChart", props: { title: "B", ...(order ? { categoryOrder: order } : {}) }, query: query(), pinned }) as never;
    expect(choiceRows(bar(["/props/categoryOrder"], "natural"))).toEqual([]); // both paths must be pinned
    expect(choiceRows(bar(["/query/orderBy", "/props/categoryOrder"], "natural"))).toEqual([{ kind: "pinned", field: "sort", text: "Sort: Natural order", who: "you" }]);
    expect(choiceRows(bar(["/query/orderBy", "/props/categoryOrder"]))[0]!.text).toBe("Sort: Total, highest first"); // value_desc: the measure, what the chart draws
    const t = (pinned: string[], orderBy: unknown[]) => table({ pinned, query: query({ orderBy }) });
    expect(choiceRows(t(["/query/orderBy", "/props/sort"], [{ by: "total", dir: "desc" }])).filter((r) => r.kind === "pinned")).toEqual([{ kind: "pinned", field: "sort", text: "Sort: Total vs average, highest first", who: "you" }]);
    expect(choiceRows(t(["/query/orderBy"], [{ by: "total", dir: "desc" }])).filter((r) => r.kind === "pinned")).toEqual([]);
    expect(choiceRows(t(["/query/orderBy", "/props/sort"], [])).find((r) => r.kind === "pinned")!.text).toBe("Sort: Not sorted");
  });
  it("a Filter's title is its label", () => {
    const f = { component: "Filter", props: { label: "Stage", control: "select" }, query: query(), pinned: ["/props/label"] } as never;
    expect(choiceRows(f)).toEqual([{ kind: "pinned", field: "title", text: "Title: Stage", who: "you" }]);
  });
  it("a path Settings cannot set has no row, and a widget with nothing has no rows", () => {
    expect(choiceRows(kpi({ props: { title: "L", polarity: "neutral", unit: "k" }, pinned: ["/props/unit"] })).map((r) => r.kind)).toEqual(["direction"]);
    expect(choiceRows({ component: "LineChart", props: { title: "T" }, query: query() } as never)).toEqual([]);
  });
  it("the legacy direction sentence stays hidden", () => {
    expect(choiceRows(kpi({ assumptions: ["Direction unclear: a rise is not marked as good or bad."], props: { title: "L" } })).map((r) => r.kind)).toEqual(["direction"]);
  });
  it("sort wording: measures highest or lowest first, dimensions ascending or descending, column labels", () => {
    const t = table();
    expect(sortLabel(t, "total", "desc")).toBe("Total vs average, highest first");
    expect(sortLabel(t, "stage", "asc")).toBe("Stage, ascending");
    expect(currentSortText(t)).toBe("Not sorted");
  });
});

describe("choiceGroups", () => {
  const widget = (over: Record<string, unknown>) => ({ component: "KpiCard", props: { title: "Won leads", polarity: "lower_is_better" }, query: query(), ...over }) as never;
  it("splits the rows into what the user set (pinned) and what the AI decided, each in the order of choiceRows", () => {
    const g = choiceGroups(widget({ assumptions: ["Counts leads."], pinned: ["/props/polarity", "/props/title"] }));
    expect(g.user.map((r) => r.text)).toEqual(["Lower is better", "Title: Won leads"]);
    expect(g.ai.map((r) => r.text)).toEqual(["Counts leads."]);
  });
  it("one group, or none", () => {
    expect(choiceGroups(widget({}))).toEqual({ user: [], ai: [expect.objectContaining({ kind: "direction", who: "ai" })] });
    expect(choiceGroups({ component: "LineChart", props: { title: "T" }, query: query() } as never)).toEqual({ user: [], ai: [] });
  });
  it("never holds the period row", () => {
    const withPeriod = widget({ query: query({ filters: [{ field: "created_at", op: "between", value: ["2025-02-01", "2025-02-28"] }] }) });
    expect([...choiceGroups(withPeriod).user, ...choiceGroups(withPeriod).ai].some((r) => r.kind === "period")).toBe(false);
  });
});
