import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { D, fakeApi } from "./helpers.js";
import { answerAll, renderCanvas, RUN, viewport } from "./canvas-helpers.js";
import { dataNotes, kpiNotes, leftOutNotes, missingNotes, nonPositiveNotes, partialBucketsNote, repeatsNotes } from "../src/canvas/data-notes.js";
import { afterTodayNote, partialNote } from "../src/messages.js";

const real = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = real;
  vi.restoreAllMocks();
});

const run = (id: string) => `/api/v1/dashboards/d1/widgets/${id}/run`;
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
type W = { id: string; component: string; props: Record<string, unknown>; query: { table: string; filters: unknown[]; dimensions: { alias: string; bucket?: string }[]; measures: unknown[] } };
const section = (name: string) => screen.getByRole("region", { name });
const between = (a: string, b: string) => ({ field: "created_at", op: "between", value: [a, b] });

/** The dashboard with the bar chart "Leads by stage" restricted to a period (so the empty state can offer "Change period"). */
function withPeriod(from = "2025-02-01", to = "2025-02-28"): Dashboard {
  const d = clone(D);
  (d.widgets[2] as unknown as W).query.filters = [between(from, to)];
  return d;
}
const emptyRun = (id: string, extra: object = {}) => ({ body: { ...RUN[id]!, rows: [], rowCount: 0, ...extra } });

function setup(o: { dashboard?: Dashboard; role?: "viewer" | "editor"; onAsk?: (widgetId: string, text: string) => void; answer?: (api: ReturnType<typeof fakeApi>) => void } = {}) {
  const api = fakeApi();
  answerAll(api);
  api.on("GET", "/api/v1/sources", { body: { sources: [{ id: "s1", key: "crm", name: "CRM", type: "postgres", createdAt: "x" }] } });
  o.answer?.(api);
  const r = renderCanvas(api, { dashboard: o.dashboard ?? D, ...(o.role && { role: o.role }), ...(o.onAsk && { onAsk: o.onAsk }) });
  return { api, ...r };
}

describe("the empty state", () => {
  it("names the condition, shows the data range and offers Change period", async () => {
    setup({
      dashboard: withPeriod(),
      answer: (a) => a.on("POST", run("leads-by-stage"), emptyRun("leads-by-stage", { dataBounds: { column: "created_at", min: "2026-01-24", max: "2026-03-30" } })),
    });
    const s = section("Leads by stage");
    expect(await within(s).findByText("This period is outside the data")).toBeTruthy();
    expect(within(s).getByText("Data covers 24 Jan – 30 Mar 2026.")).toBeTruthy();
    expect(within(s).queryByText(/^No leads/)).toBeNull();
    expect(within(s).getByRole("button", { name: "Change period" })).toBeTruthy();
    expect(within(s).queryByRole("button", { name: "Widen to last 90 days" })).toBeNull();
  });

  it("a period inside the data with nothing in it keeps the condition title and the month range", async () => {
    setup({
      dashboard: withPeriod("2026-02-01", "2026-02-28"),
      answer: (a) => a.on("POST", run("leads-by-stage"), emptyRun("leads-by-stage", { dataBounds: { column: "created_at", min: "2026-01-24", max: "2026-03-30" } })),
    });
    const s = section("Leads by stage");
    expect(await within(s).findByText("No leads from 1 to 28 Feb 2026")).toBeTruthy();
    expect(within(s).getByText("Data covers Jan–Mar 2026")).toBeTruthy();
  });

  it("when the model read an open period, the subline says how", async () => {
    const d = withPeriod();
    (d.widgets[2] as unknown as { periodReading: unknown }).periodReading = { said: "February", chose: "2025" };
    setup({
      dashboard: d,
      answer: (a) => a.on("POST", run("leads-by-stage"), emptyRun("leads-by-stage", { dataBounds: { column: "created_at", min: "2026-01-03", max: "2026-03-25" } })),
    });
    const s = section("Leads by stage");
    expect(await within(s).findByText("Data covers 3 Jan – 25 Mar 2026. AI read “February” as 2025.")).toBeTruthy();
  });

  it("outside the data after it, and with data across a year: the years on both dates", async () => {
    setup({
      dashboard: withPeriod("2027-02-01", "2027-02-28"),
      answer: (a) => a.on("POST", run("leads-by-stage"), emptyRun("leads-by-stage", { dataBounds: { column: "created_at", min: "2025-12-28", max: "2026-03-25" } })),
    });
    const s = section("Leads by stage");
    expect(await within(s).findByText("This period is outside the data")).toBeTruthy();
    expect(within(s).getByText("Data covers 28 Dec 2025 – 25 Mar 2026.")).toBeTruthy();
  });

  it("without data bounds there is no subline; without a period there is no action", async () => {
    setup({ answer: (a) => a.on("POST", run("leads-by-stage"), emptyRun("leads-by-stage")) });
    const s = section("Leads by stage");
    expect(await within(s).findByText(/^No leads/)).toBeTruthy();
    expect(within(s).queryByText(/^Data covers/)).toBeNull();
    expect(within(s).queryByRole("button", { name: "Change period" })).toBeNull();
  });

  it("Change period opens the Query tab with the Period row's Change button focused", async () => {
    const { user } = setup({
      dashboard: withPeriod(),
      answer: (a) => a.on("POST", run("leads-by-stage"), emptyRun("leads-by-stage", { dataBounds: { column: "created_at", min: "2026-01-24", max: "2026-03-30" } })),
    });
    await user.click(await within(section("Leads by stage")).findByRole("button", { name: "Change period" }));
    const panel = screen.getByRole("complementary", { name: "Leads by stage" });
    expect(within(panel).getByRole("tab", { name: "Query", selected: true })).toBeTruthy();
    const change = await within(panel).findByRole("button", { name: /^Change: Period: 1 – 28 Feb 2025, by Created at/ });
    await waitFor(() => expect(document.activeElement).toBe(change));
  });

  it("a viewer gets the Period row's text focused, since there is no Change", async () => {
    const { user } = setup({
      dashboard: withPeriod(),
      role: "viewer",
      answer: (a) => a.on("POST", run("leads-by-stage"), emptyRun("leads-by-stage")),
    });
    await user.click(await within(section("Leads by stage")).findByRole("button", { name: "Change period" }));
    const panel = screen.getByRole("complementary", { name: "Leads by stage" });
    const row = await within(panel).findByText("Period: 1 – 28 Feb 2025, by Created at");
    await waitFor(() => expect(document.activeElement).toBe(row.closest("li")));
    expect(within(panel).queryByRole("button", { name: /^Change/ })).toBeNull();
  });

  it("the Period row's Change puts the sentence in the Ask AI box", async () => {
    const asked: unknown[][] = [];
    const { user } = setup({ dashboard: withPeriod(), onAsk: (...a) => asked.push(a), answer: (a) => a.on("POST", run("leads-by-stage"), emptyRun("leads-by-stage")) });
    await user.click(await within(section("Leads by stage")).findByRole("button", { name: "Change period" }));
    const panel = screen.getByRole("complementary", { name: "Leads by stage" });
    await user.click(await within(panel).findByRole("button", { name: /^Change: Period:/ }));
    expect(asked).toEqual([["leads-by-stage", 'Change this: "Period: 1 – 28 Feb 2025, by Created at". Instead: ']]);
  });
});

describe("data notes (pure)", () => {
  const widget = (component: string, over: Partial<W> = {}): never => ({ id: "w", component, props: {}, query: { table: "support_tickets", filters: [], dimensions: [], measures: [] }, ...over }) as never;
  const result = (over: object): never => ({ columns: [], rows: [], rowCount: 1, truncated: false, durationMs: 1, sql: "", params: [], ...over }) as never;
  it("missing: grouped digits, the noun rows, the human name of the field with no stored label, only above 0, at most two", () => {
    const r = result({ missing: [{ field: "amount", missing: 1100, total: 1500 }, { field: "close_date", missing: 3, total: 1500 }, { field: "x", missing: 1, total: 2 }, { field: "ok", missing: 0, total: 5 }] });
    expect(missingNotes(widget("KpiCard"), r)).toEqual(["1,100 of 1,500 rows have no amount", "3 of 1,500 rows have no close date"]);
    expect(missingNotes(widget("KpiCard"), result({}))).toEqual([]);
  });
  it("missing: the stored label of the measure (a KPI title, a table column label), a KPI never uses its title, and MRR, $ on a line chart", () => {
    const r = result({ missing: [{ field: "mrr_usd", missing: 9, total: 3436 }] });
    const kpiOf = (title: string, field: string, alias: string) => ({ id: "w", component: "KpiCard", props: { title }, query: { table: "ariel_product_metrics", filters: [], dimensions: [], measures: [{ agg: "sum", field, alias }] } }) as never;
    const kpi = kpiOf("MRR, $", "mrr_usd", "mrr");
    expect(missingNotes(kpi, r)).toEqual(["9 of 3,436 rows have no MRR, $"]);
    expect(missingNotes(kpiOf("Monthly revenue", "mrr_usd", "mrr"), r)).toEqual(["9 of 3,436 rows have no MRR, $"]);
    expect(missingNotes(kpiOf("Leads", "amount", "total"), result({ missing: [{ field: "amount", missing: 9, total: 3436 }] }))).toEqual(["9 of 3,436 rows have no amount"]);
    const table = { id: "w", component: "DataTable", props: { columns: [{ field: "total", label: "Amount, $", type: "currency" }] }, query: { table: "orders", filters: [], dimensions: [], measures: [{ agg: "sum", field: "amount", alias: "total" }] } } as never;
    expect(missingNotes(table, result({ missing: [{ field: "amount", missing: 1100, total: 1500 }] }))).toEqual(["1,100 of 1,500 rows have no Amount, $"]);
    const line = { id: "w", component: "LineChart", props: {}, query: { table: "ariel_product_metrics", filters: [], dimensions: [], measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }] } } as never;
    expect(missingNotes(line, r)).toEqual(["9 of 3,436 rows have no MRR, $"]);
  });
  it("partial: both, first, last, none, only for a line chart", () => {
    expect(partialNote("week", { first: true, last: true })).toBe("First and last weeks are partial");
    expect(partialNote("week", { first: true, last: true }, { from: "12 Jan", until: "25 Mar" })).toBe("First and last weeks are partial · data 12 Jan – 25 Mar");
    expect(partialNote("month", { first: true, last: false }, { from: "14 Jan" })).toBe("First month is partial · data from 14 Jan");
    expect(partialNote("quarter", { first: false, last: true }, { until: "25 Mar" })).toBe("Last quarter is partial · data until 25 Mar");
    expect(partialNote("week", { first: false, last: true })).toBe("Last week is partial");
    expect(partialNote("month", { first: false, last: false })).toBeUndefined();
    const line = widget("LineChart", { query: { table: "t", filters: [], dimensions: [{ alias: "m", bucket: "month" }], measures: [] } });
    expect(partialBucketsNote(line, result({ partialBuckets: { first: true, last: true } }))).toBe("First and last months are partial");
    expect(partialBucketsNote(line, result({ partialBuckets: { first: false, last: true, until: "2026-03-25" } }))).toBe("Last month is partial · data until 25 Mar");
    expect(partialBucketsNote(line, result({ partialBuckets: { first: true, last: false, from: "2025-12-14" } }))).toBe("First month is partial · data from 14 Dec");
    expect(partialBucketsNote(widget("BarChart"), result({ partialBuckets: { first: true, last: true } }))).toBeUndefined();
  });
  it("a KPI card and a chart show every note", () => {
    const r = result({ missing: [{ field: "a", missing: 1, total: 2 }, { field: "b", missing: 1, total: 2 }] });
    expect(dataNotes(widget("KpiCard"), r)).toHaveLength(2);
    expect(dataNotes(widget("BarChart"), r)).toHaveLength(2);
  });
});

describe("data-quality notes (pure)", () => {
  const widget = (component: string): never => ({ id: "w", component, props: {}, query: { table: "tickets", filters: [], dimensions: [], measures: [] } }) as never;
  const result = (over: object): never => ({ columns: [], rows: [], rowCount: 1, truncated: false, durationMs: 1, sql: "", params: [], ...over }) as never;
  it("repeats: the column named like a person would, grouped digits", () => {
    expect(repeatsNotes(result({ repeats: [{ column: "ticket_no", rows: 400, distinct: 380 }, { column: "id", rows: 1500, distinct: 1400 }] }))).toEqual(["Ticket no repeats: 400 rows, 380 distinct", "Id repeats: 1,500 rows, 1,400 distinct"]);
    expect(repeatsNotes(result({}))).toEqual([]);
  });
  it("non-positive: avg says 0 or less, sum says negative, nothing at 0", () => {
    expect(nonPositiveNotes(widget("BarChart"), result({ nonPositive: { field: "resolution_minutes", count: 23, negativeOnly: false } }))).toEqual(["23 rows have resolution minutes of 0 or less"]);
    expect(nonPositiveNotes(widget("BarChart"), result({ nonPositive: { field: "amount", count: 1200, negativeOnly: true } }))).toEqual(["1,200 rows have a negative amount"]);
    expect(nonPositiveNotes(widget("BarChart"), result({ nonPositive: { field: "amount", count: 0, negativeOnly: true } }))).toEqual([]);
  });
  it("an avg: non-positive first, then missing, then repeats; a KPI shows every note", () => {
    const r = result({ missing: [{ field: "a", missing: 1, total: 2 }], repeats: [{ column: "ticket_no", rows: 4, distinct: 3 }], nonPositive: { field: "b", count: 2, negativeOnly: false } });
    expect(dataNotes(widget("BarChart"), r)).toEqual(["2 rows have b of 0 or less", "1 of 2 rows has no a"]);
    expect(dataNotes(widget("KpiCard"), r)).toEqual(["2 rows have b of 0 or less", "1 of 2 rows has no a"]);
  });
  it("at most two data-quality notes, in the order missing, repeats, non-positive for a sum; the partial note is separate", () => {
    const r = result({ missing: [{ field: "a", missing: 1, total: 2 }], repeats: [{ column: "ticket_no", rows: 4, distinct: 3 }], nonPositive: { field: "b", count: 2, negativeOnly: true } });
    expect(dataNotes(widget("BarChart"), r)).toEqual(["1 of 2 rows has no a", "Ticket no repeats: 4 rows, 3 distinct"]);
    expect(dataNotes(widget("KpiCard"), r)).toHaveLength(2);
    const line = { ...(widget("LineChart") as object), query: { table: "tickets", filters: [], dimensions: [{ alias: "m", bucket: "month" }], measures: [] } } as never;
    expect(dataNotes(line, result({ ...(r as object), partialBuckets: { first: true, last: false } }))).toHaveLength(3);
  });
  it("only a repeat and a non-positive count: both shown", () => {
    expect(dataNotes(widget("BarChart"), result({ repeats: [{ column: "ticket_no", rows: 4, distinct: 3 }], nonPositive: { field: "b", count: 2, negativeOnly: true } }))).toHaveLength(2);
  });
});

describe("left-out, singular and day notes (pure)", () => {
  const widget = { id: "w", component: "BarChart", props: {}, query: { table: "importer_sales_net_gross", filters: [], dimensions: [], measures: [] } } as never;
  const result = (over: object): never => ({ columns: [], rows: [], rowCount: 1, truncated: false, durationMs: 1, sql: "", params: [], ...over }) as never;
  it("left out: negative or 0 and less, one row, the column's name and never the table's", () => {
    expect(leftOutNotes(widget, result({ leftOut: [{ field: "amount", count: 54, zeroToo: false }, { field: "sales.amount_net", count: 1, zeroToo: true }] }))).toEqual(["54 rows with a negative amount excluded", "1 row with amount net of 0 or less excluded"]);
    expect(nonPositiveNotes(widget, result({ nonPositive: { field: "amount", count: 1, negativeOnly: true } }))).toEqual(["1 row has a negative amount"]);
  });
  it("left out comes first and counts towards the cap", () => {
    const r = result({ leftOut: [{ field: "a", count: 2, zeroToo: false }], missing: [{ field: "a", missing: 3, total: 9 }], nonPositive: { field: "a", count: 2, negativeOnly: false } });
    expect(dataNotes(widget, r)).toEqual(["2 rows with a negative a excluded", "2 rows have a of 0 or less"]);
  });
  it("sum_last gaps name the day or the number of days", () => {
    const note = (missing: number, days: string[]) => missingNotes(widget, result({ missing: [{ field: "mrr_usd", missing, total: 9, days }] }))[0];
    expect(note(2, ["2026-10-31"])).toBe("2 rows on 31 Oct have no MRR, $");
    expect(note(1, ["2026-10-31"])).toBe("1 row on 31 Oct has no MRR, $");
    expect(note(3, ["2026-09-30", "2026-10-31"])).toBe("3 rows on 2 days have no MRR, $");
  });
});

describe("data notes on the canvas", () => {
  it("the KPI note, a chart's DataNote and the partial-bucket note", async () => {
    setup({
      answer: (a) => {
        a.on("POST", run("leads-total"), { body: { ...RUN["leads-total"]!, missing: [{ field: "amount", missing: 110, total: 150 }] } });
        a.on("POST", run("leads-per-month"), { body: { ...RUN["leads-per-month"]!, partialBuckets: { first: true, last: true, from: "2026-01-14", until: "2026-06-20" } } });
        a.on("POST", run("leads-by-stage"), { body: { ...RUN["leads-by-stage"]!, missing: [{ field: "amount", missing: 110, total: 150 }] } });
      },
    });
    expect(await within(section("Leads")).findByText("110 of 150 rows have no amount")).toBeTruthy();
    expect(await within(section("Leads per month")).findByText("First and last months are partial · data 14 Jan – 20 Jun")).toBeTruthy();
    expect(await within(section("Leads by stage")).findByText("110 of 150 rows have no amount")).toBeTruthy();
  });
  it("no note when the result has none", async () => {
    setup();
    await within(section("Leads")).findByText("30");
    expect(screen.queryByText(/have no /)).toBeNull();
    expect(screen.queryByText(/is partial|are partial/)).toBeNull();
  });
});

it("the one-row after-today note says the singular of the table name", () => {
  const cases = { tickets: "ticket", categories: "category", addresses: "address", boxes: "box", batches: "batch", order_statuses: "order_status", buses: "bus", warehouses: "warehouse", houses: "house", caches: "cache" };
  for (const [table, one] of Object.entries(cases)) expect(afterTodayNote(1, table)).toBe(`1 ${one} is dated after today`);
});

describe("the notes of a KPI card, in order and without a limit", () => {
  const widget = (component: string): never => ({ id: "w", component, props: {}, query: { table: "tickets", filters: [], dimensions: [], measures: [] } }) as never;
  const result = (over: object): never => ({ columns: [], rows: [], rowCount: 1, truncated: false, durationMs: 1, sql: "", params: [], ...over }) as never;
  const base = {
    rows: [{ amount: 1 }], rowCount: 1,
    leftOut: [{ field: "a", count: 2 }],
    unusual: [{ kind: "after_today", column: "created_at", count: 3, leftOut: true }, { kind: "nines", column: "a", value: 99999, count: 4, agg: "avg" }],
    missing: [{ field: "a", missing: 1, total: 2 }],
    repeats: [{ column: "ticket_no", rows: 4, distinct: 3 }],
  };
  const texts = (r: object) => kpiNotes({ ...(widget("KpiCard") as object), query: { table: "tickets", dimensions: [{ field: "d", alias: "m", bucket: "month" }], measures: [], filters: [] } } as never, result(r), "why").map((n) => (typeof n === "string" ? n : n.text));

  it("rows left out, low confidence, partial, unusual, missing, repeats, then rows of 0 or less for a sum", () => {
    const r = { ...base, rows: [{ amount: 1 }], partialBuckets: { first: false, last: true }, nonPositive: { field: "a", count: 2, negativeOnly: true } };
    expect(texts(r)).toEqual([
      "2 rows with a negative a excluded",
      "3 tickets dated after today excluded",
      "why",
      "Partial month",
      "4 values of 99,999 raise the averages",
      "1 of 2 rows has no a",
      "Ticket no repeats: 4 rows, 3 distinct",
      "2 rows have a negative a",
    ]);
  });

  it("rows of 0 or less come before missing for an avg", () => {
    const t = texts({ ...base, nonPositive: { field: "a", count: 2, negativeOnly: false } });
    expect(t.indexOf("2 rows have a of 0 or less")).toBeLessThan(t.indexOf("1 of 2 rows has no a"));
  });
});
