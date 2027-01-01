import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { dataNotes } from "../src/canvas/data-notes.js";
import { summaryRows } from "../src/chat/model.js";
import type { RunResult } from "../src/types.js";

const vat = { field: "vat_included", op: "eq", value: false };
const widget = (component: string, filters: object[], unasked: number[], dimensions: object[] = []) =>
  ({ id: "w", component, props: { title: "T" }, layout: { col: 0, row: 0, w: 4, h: 4 }, unasked, query: { source: "s", table: "sales", measures: [{ agg: "sum", field: "amount", alias: "a" }], dimensions, filters, orderBy: [], limit: 1 } }) as unknown as Widget;
const result = (more: object) => ({ widgetId: "w", columns: [], rows: [{ a: 1 }], rowCount: 1, truncated: false, ...more }) as unknown as RunResult;
const NOTE = "948 of 3,044 rows are not counted · data until 31 Aug · only rows where vat included is false";

describe("the note for rows that are not counted", () => {
  const counted = { rows: 948, total: 3044 };
  const first = (notCounted: object, w = widget("BarChart", [vat], [0]), more: object = {}) => dataNotes(w, result({ notCounted, ...more }))[0];
  it("rows, dates and what stays", () => {
    expect(first({ ...counted, until: "2026-08-31" })).toBe(NOTE);
    expect(first(counted)).toBe("948 of 3,044 rows are not counted · only rows where vat included is false");
    expect(first({ rows: 1, total: 3044, from: "2026-03-02" })).toBe("1 of 3,044 rows is not counted · data from 2 Mar · only rows where vat included is false");
    expect(first({ ...counted, from: "2025-12-01", until: "2026-08-31" })).toContain(" · data 1 Dec 2025 – 31 Aug 2026 · ");
  });
  it("only the unasked conditions that were counted, joined with and", () => {
    const clean = { field: "amount", op: "gte", value: 0 };
    const period = { field: "issued_on", op: "between", value: ["2026-01-01", "2026-06-30"] };
    const w = widget("BarChart", [vat, clean, { field: "region", op: "eq", value: "North" }, { field: "stage", op: "eq", value: "won" }, period], [0, 1, 3, 4]);
    expect(first(counted, w)).toMatch(/only rows where vat included is false and stage is won and issued on is between 1 Jan 2026 and 30 Jun 2026$/);
    const replaced = { dashboardFilters: { applied: [{ filterId: "f", field: "issued_on", text: "Issued is from 1 Feb 2026" }], skipped: [] } };
    expect(first(counted, w, replaced)).toMatch(/only rows where vat included is false and stage is won$/);
  });
  it("stands first, outside the limit of two", () => {
    const more = { notCounted: counted, missing: [{ field: "amount", missing: 1, total: 2 }], repeats: [{ column: "no", rows: 4, distinct: 3 }] };
    for (const c of ["BarChart", "KpiCard"]) {
      const notes = dataNotes(widget(c, [vat], [0]), result(more));
      expect(notes).toHaveLength(3);
      expect(notes[0]).toMatch(/^948 of 3,044 rows are not counted/);
    }
  });
  it("leaves out a date that the partial note gives", () => {
    const month = [{ field: "issued_on", alias: "m", bucket: "month" }];
    const line = (partialBuckets: object, notCounted: object) => dataNotes(widget("LineChart", [vat], [0], month), result({ partialBuckets, notCounted })).slice(0, 2);
    const until = { ...counted, until: "2026-08-15" };
    expect(line({ first: false, last: true, from: "2026-01-01", until: "2026-08-15" }, until)).toEqual(["948 of 3,044 rows are not counted · only rows where vat included is false", "Last month is partial · data until 15 Aug"]);
    expect(line({ first: false, last: false }, until)[0]).toContain("data until 15 Aug");
    expect(line({ first: false, last: true, until: "2026-08-15" }, { ...until, from: "2026-02-03" })[0]).toContain(" · data from 3 Feb · ");
  });
  it("writes the year when the dates it knows are of two years, or the year is still to come", () => {
    const month = [{ field: "issued_on", alias: "m", bucket: "month" }];
    const partialBuckets = { first: true, last: false, from: "2025-02-06", until: "2025-12-02" };
    const line = dataNotes(widget("LineChart", [vat], [0], month), result({ partialBuckets, notCounted: { ...counted, from: "2025-02-06", until: "2026-03-03" } }));
    expect(line[0]).toContain(" · data until 3 Mar 2026 · ");
    expect(first({ ...counted, until: "2099-03-03" })).toContain(" · data until 3 Mar 2099 · ");
  });
  it("no fact, no note", () => {
    expect(dataNotes(widget("BarChart", [vat], [0]), result({}))).toEqual([]);
  });
});

it("the chat does not say that all dates are covered when the query filters rows", () => {
  const message = { detail: { changes: [{ id: "w", action: "added", title: "T" }] } } as never;
  const said = (filters: object[]) => summaryRows(message, { version: 2, title: "D", widgets: [{ ...widget("BarChart", filters, []), assumptions: ["No period is named, so all dates are covered.", "Net only."] }] } as never, new Set(["w"]))[0]!.assumption;
  expect(said([vat])).toBe("Net only.");
  expect(said([])).toBe("No period is named, so all dates are covered. Net only.");
});
