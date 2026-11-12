import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { D, fakeApi } from "./helpers.js";
import { answerAll, renderCanvas, RUN, viewport } from "./canvas-helpers.js";
import { dataNotes, missingNotes, partialBucketsNote } from "../src/canvas/data-notes.js";
import { partialNote } from "../src/messages.js";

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
function withPeriod(): Dashboard {
  const d = clone(D);
  (d.widgets[2] as unknown as W).query.filters = [between("2025-02-01", "2025-02-28")];
  return d;
}
const emptyRun = (id: string, extra: object = {}) => ({ body: { ...RUN[id]!, rows: [], rowCount: 0, ...extra } });

function setup(o: { dashboard?: Dashboard; role?: "viewer" | "editor"; answer?: (api: ReturnType<typeof fakeApi>) => void } = {}) {
  const api = fakeApi();
  answerAll(api);
  api.on("GET", "/api/v1/sources", { body: { sources: [{ id: "s1", key: "crm", name: "CRM", type: "postgres", createdAt: "x" }] } });
  o.answer?.(api);
  const r = renderCanvas(api, { dashboard: o.dashboard ?? D, ...(o.role && { role: o.role }) });
  return { api, ...r };
}

describe("the empty state", () => {
  it("names the condition, shows the data range and offers Change period", async () => {
    setup({
      dashboard: withPeriod(),
      answer: (a) => a.on("POST", run("leads-by-stage"), emptyRun("leads-by-stage", { dataBounds: { column: "created_at", min: "2026-01-24", max: "2026-03-30" } })),
    });
    const s = section("Leads by stage");
    expect(await within(s).findByText("No leads from 1 to 28 Feb 2025")).toBeTruthy();
    expect(within(s).getByText("Data covers Jan–Mar 2026")).toBeTruthy();
    expect(within(s).getByRole("button", { name: "Change period" })).toBeTruthy();
    expect(within(s).queryByRole("button", { name: "Widen to last 90 days" })).toBeNull();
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
    const change = await within(panel).findByRole("button", { name: /^Change: Period: created_at from 2025-02-01 to 2025-02-28/ });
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
    const row = await within(panel).findByText("Period: created_at from 2025-02-01 to 2025-02-28");
    await waitFor(() => expect(document.activeElement).toBe(row.closest("li")));
    expect(within(panel).queryByRole("button", { name: /^Change/ })).toBeNull();
  });

  it("the Period row's Change opens the AI field prefilled", async () => {
    const { user } = setup({ dashboard: withPeriod(), answer: (a) => a.on("POST", run("leads-by-stage"), emptyRun("leads-by-stage")) });
    await user.click(await within(section("Leads by stage")).findByRole("button", { name: "Change period" }));
    const panel = screen.getByRole("complementary", { name: "Leads by stage" });
    await user.click(await within(panel).findByRole("button", { name: /^Change: Period:/ }));
    expect((screen.getByLabelText("What should change?") as HTMLTextAreaElement).value).toBe('Change this: "Period: created_at from 2025-02-01 to 2025-02-28". Instead: ');
  });
});

describe("data notes (pure)", () => {
  const widget = (component: string, over: Partial<W> = {}): never => ({ id: "w", component, props: {}, query: { table: "support_tickets", filters: [], dimensions: [], measures: [] }, ...over }) as never;
  const result = (over: object): never => ({ columns: [], rows: [], rowCount: 1, truncated: false, durationMs: 1, sql: "", params: [], ...over }) as never;
  it("missing: grouped digits, the table as the noun, the field without underscores, only above 0, at most two", () => {
    const r = result({ missing: [{ field: "amount", missing: 1100, total: 1500 }, { field: "close_date", missing: 3, total: 1500 }, { field: "x", missing: 1, total: 2 }, { field: "ok", missing: 0, total: 5 }] });
    expect(missingNotes(widget("KpiCard"), r)).toEqual(["1,100 of 1,500 support tickets have no amount", "3 of 1,500 support tickets have no close date"]);
    expect(missingNotes(widget("KpiCard"), result({}))).toEqual([]);
  });
  it("partial: both, first, last, none, only for a line chart", () => {
    expect(partialNote("week", { first: true, last: true })).toBe("The first and last weeks may be partial");
    expect(partialNote("month", { first: true, last: false })).toBe("The first month may be partial");
    expect(partialNote("quarter", { first: false, last: true })).toBe("The last quarter may be partial");
    expect(partialNote("month", { first: false, last: false })).toBeUndefined();
    const line = widget("LineChart", { query: { table: "t", filters: [], dimensions: [{ alias: "m", bucket: "month" }], measures: [] } });
    expect(partialBucketsNote(line, result({ partialBuckets: { first: true, last: true } }))).toBe("The first and last months may be partial");
    expect(partialBucketsNote(widget("BarChart"), result({ partialBuckets: { first: true, last: true } }))).toBeUndefined();
  });
  it("a KPI card shows one note; a chart shows them all", () => {
    const r = result({ missing: [{ field: "a", missing: 1, total: 2 }, { field: "b", missing: 1, total: 2 }] });
    expect(dataNotes(widget("KpiCard"), r)).toHaveLength(1);
    expect(dataNotes(widget("BarChart"), r)).toHaveLength(2);
  });
});

describe("data notes on the canvas", () => {
  it("the KPI note, a chart's DataNote and the partial-bucket note", async () => {
    setup({
      answer: (a) => {
        a.on("POST", run("leads-total"), { body: { ...RUN["leads-total"]!, missing: [{ field: "amount", missing: 110, total: 150 }] } });
        a.on("POST", run("leads-per-month"), { body: { ...RUN["leads-per-month"]!, partialBuckets: { first: true, last: true } } });
        a.on("POST", run("leads-by-stage"), { body: { ...RUN["leads-by-stage"]!, missing: [{ field: "amount", missing: 110, total: 150 }] } });
      },
    });
    expect(await within(section("Leads")).findByText("110 of 150 leads have no amount")).toBeTruthy();
    expect(await within(section("Leads per month")).findByText("The first and last months may be partial")).toBeTruthy();
    expect(await within(section("Leads by stage")).findByText("110 of 150 leads have no amount")).toBeTruthy();
  });
  it("no note when the result has none", async () => {
    setup();
    await within(section("Leads")).findByText("30");
    expect(screen.queryByText(/have no /)).toBeNull();
    expect(screen.queryByText(/may be partial/)).toBeNull();
  });
});
