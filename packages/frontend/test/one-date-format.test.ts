import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { allRowsSource, dataTableSource } from "../src/canvas/data-widgets.js";
// the rows of a table, made as the canvas makes them one by one
const materialize = (s: ReturnType<typeof allRowsSource>) => ({ ...s, rows: Array.from({ length: s.rows.length }, (_, i) => s.rows.row(i)) });
const tableOf = (w: Parameters<typeof dataTableSource>[0], r: Parameters<typeof dataTableSource>[1]) => materialize(dataTableSource(w, r).view(null));
import { periodText } from "../src/canvas/period.js";
import { categoryText, formatCell } from "../src/charts/format.js";
import { alertSummary, clock, dateTime, secretText, shortTime } from "../src/job-texts.js";
import { fullTime, relativeTime } from "../src/messages.js";
import type { RunResult } from "../src/types.js";

// `one-date-format`: the places that write a date call the one formatter
type Tbl = Extract<Widget, { component: "DataTable" }>;
const table = (type: "date" | "text", bucket?: string): Tbl =>
  ({
    id: "t",
    component: "DataTable",
    props: { columns: [{ field: "at", label: "At", type, priority: 1 }] },
    query: { source: "s", table: "t", measures: [], dimensions: bucket ? [{ field: "at", alias: "at", bucket }] : [{ field: "at", alias: "at" }], filters: [], orderBy: [], limit: 50 },
    layout: { col: 0, row: 0, w: 6, h: 3 },
  }) as unknown as Tbl;
const run = (values: unknown[]): RunResult =>
  ({ columns: [{ alias: "at", kind: "dimension", type: "timestamp" }], rows: values.map((at) => ({ at })), rowCount: values.length, truncated: false, durationMs: 1, sql: "x", params: [] }) as unknown as RunResult;
const cells = (w: Tbl, values: unknown[]) => tableOf(w, run(values)).rows.map((r) => r["at"]);

describe("dates in a table cell", () => {
  it("a plain date, a bucket and a category", () => {
    expect(formatCell("2026-02-01")).toBe("1 Feb 2026");
    expect(formatCell("2026-02-01", "month")).toBe("Feb 2026");
    expect(formatCell("2026-01-01", "quarter")).toBe("Q1 2026");
    expect(formatCell("2026-01-01", "year")).toBe("2026");
    expect(formatCell("2026-02-01T14:00:00Z", "hour")).toBe("1 Feb 2026, 14:00");
    expect(categoryText("2026-02-01", undefined, "day")).toBe("1 Feb 2026");
    expect(formatCell("hello")).toBe("hello");
  });

  it("a raw timestamp is UTC with the full value in the tooltip", () => {
    expect(cells(table("date"), ["2026-02-01T14:30:05.000Z", "2026-02-01T20:00:00.000Z"])).toEqual([
      { text: "1 Feb 2026, 14:30", tooltip: "1 Feb 2026, 14:30:05 UTC" },
      { text: "1 Feb 2026, 20:00", tooltip: "1 Feb 2026, 20:00:00 UTC" },
    ]);
  });

  it("a column that is all at midnight shows the day alone, one other value brings the times back", () => {
    expect(cells(table("date"), ["2026-02-01T00:00:00.000Z", "2026-02-02T00:00:00.000Z"]).map((c) => (c as { text: string }).text)).toEqual(["1 Feb 2026", "2 Feb 2026"]);
    expect(cells(table("date"), ["2026-02-01T00:00:00.000Z", "2026-02-02T14:30:00.000Z"]).map((c) => (c as { text: string }).text)).toEqual(["1 Feb 2026, 00:00", "2 Feb 2026, 14:30"]);
  });

  it("a bucketed column and a plain date have no tooltip of their own", () => {
    expect(cells(table("date", "month"), ["2026-02-01T00:00:00.000Z"])).toEqual(["Feb 2026"]);
    expect(cells(table("date"), ["2026-02-01"])).toEqual(["1 Feb 2026"]);
  });
});

describe("dates of things in the app", () => {
  const now = Date.parse("2026-12-06T10:00:00Z");
  it("the relative time falls back to a day, the year when it is not this one", () => {
    expect(relativeTime(Date.parse("2026-11-12T12:00:00"), new Date(2026, 11, 6, 10).getTime())).toBe("12 Nov");
    expect(relativeTime(Date.parse("2025-11-12T12:00:00"), new Date(2026, 11, 6, 10).getTime())).toBe("12 Nov 2025");
  });
  it("a tooltip is a day and a time in 24 hours, never the browser's", () => {
    expect(fullTime(new Date(2026, 11, 4, 14, 30).getTime())).toBe("4 Dec 2026, 14:30");
    expect(fullTime("not a date")).toBe("");
  });
  it("shortTime, the Next cell and the webhook secret", () => {
    expect(shortTime(new Date(2026, 10, 12, 9, 12).toISOString(), new Date(2026, 11, 6, 10).getTime())).toBe("12 Nov");
    expect(dateTime("2026-12-07T08:30:00Z", now, "UTC")).toBe("7 Dec, 08:30");
    expect(dateTime("2026-12-06T08:30:00Z", now, "UTC")).toBe("Today, 08:30");
    expect(dateTime("2025-11-17T08:30:00Z", now, "UTC")).toBe("17 Nov 2025, 08:30");
    const w = (over: object) => ({ id: "w", name: "n", host: "h", port: 443, usedBy: null, createdAt: "2026-11-03T10:00:00Z", ...over }) as never;
    expect(secretText(w({}), now)).toBe("Created 3 Nov");
    expect(secretText(w({ secretRotatedAt: "2025-11-12T10:00:00Z" }), now)).toBe("Rotated 12 Nov 2025");
  });
});

describe("the period of a widget", () => {
  const kpi = (filters: object[]): Widget =>
    ({ id: "k", component: "KpiCard", props: { title: "T", format: "number" }, query: { source: "s", table: "t", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters, orderBy: [], limit: 1 }, layout: { col: 0, row: 0, w: 3, h: 2 } }) as unknown as Widget;
  it("is the range without its column, or No date limit", () => {
    expect(periodText(kpi([{ field: "created_at", op: "between", value: ["2026-02-01", "2026-03-31"] }]))).toBe("1 Feb – 31 Mar 2026");
    expect(periodText(kpi([]))).toBe("No date limit");
  });
});

describe("a time of an alert's run history", () => {
  const now = Date.parse("2027-01-13T10:00:00Z");
  const alert = (stateSince: string) => ({ stateSince, state: "triggered", enabled: true, lastValue: 4.4, schedule: { everyMinutes: 15 }, recipients: [], webhookIds: [], widget: null, condition: { operator: "gt", threshold: 3 } }) as never;
  it("is the time for today, the day for an earlier day, with the year when not this one", () => {
    expect(alertSummary(alert("2027-01-13T07:12:00Z"), "L", new Map(), "Europe/Kyiv", now).since).toBe("since 09:12 · last value 4.4");
    expect(alertSummary(alert("2027-01-10T07:12:00Z"), "L", new Map(), "Europe/Kyiv", now).since).toMatch(/^since 10 Jan · /);
    expect(alertSummary(alert("2026-11-12T07:12:00Z"), "L", new Map(), "Europe/Kyiv", now).since).toMatch(/^since 12 Nov 2026 · /);
  });
  it("never prints NaN for an invalid date", () => {
    expect(shortTime("garbage", now, "UTC")).toBe("");
    expect(clock("garbage")).toBe("");
    expect(alertSummary(alert("garbage"), "L", new Map(), "UTC", now).since).not.toMatch(/NaN/);
    expect(alertSummary(alert("garbage"), "L", new Map(), "UTC", now).since).toBe("last value 4.4");
  });
});
