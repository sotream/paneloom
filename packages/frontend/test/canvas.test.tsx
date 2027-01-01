import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { dates } from "@paneloom/design-system";
import { D, fakeApi, never } from "./helpers.js";
import { answerAll, ok, renderCanvas, RUN, STAGES, viewport } from "./canvas-helpers.js";

const section = (name: string) => screen.getByRole("region", { name });
/** In the table view the header toggle, named "Show as chart", is the one way back: the note under the table has no button. */
const chartAction = (s: HTMLElement) => within(s).getByRole("button", { name: "Show as chart" });
const run = (id: string) => `/api/v1/dashboards/d1/widgets/${id}/run`;
const realMedia = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = realMedia;
  vi.useRealTimers();
});

const withWidgets = (widgets: Dashboard["widgets"]): Dashboard => ({ ...D, widgets });
/** The dashboard with the KPI "Leads" `rows` high: a widget 2 rows high or less shows no error code. */
const leadsAt = (rows: number): Dashboard => ({ ...D, widgets: D.widgets.map((w) => (w.id === "leads-total" ? { ...w, layout: { ...w.layout, h: rows } } : w)) });
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe("grid placement", () => {
  it("wide", async () => {
    const api = fakeApi();
    answerAll(api);
    renderCanvas(api);
    // the fixture's first row is not in row form (2 and 4 rows high): the default sizes, 3 to 9 and 4 rows; the second row 6 to 6 and 5 rows
    const s = section("Leads per month");
    expect([section("Leads").style.flexGrow, s.style.flexGrow, section("Leads by stage").style.flexGrow, section("Recent leads").style.flexGrow]).toEqual(["3", "9", "6", "6"]);
    expect([section("Leads").style.height, s.style.height, section("Recent leads").style.height]).toEqual(["calc(var(--layout-row-unit) * 4 + var(--layout-gutter) * 3)", "calc(var(--layout-row-unit) * 4 + var(--layout-gutter) * 3)", "calc(var(--layout-row-unit) * 5 + var(--layout-gutter) * 4)"]);
    const order = screen.getAllByRole("region").map((r) => r.getAttribute("aria-label") ?? r.querySelector("h2")?.textContent);
    expect(order).toEqual(["Leads", "Leads per month", "Leads by stage", "Recent leads"]);
    await within(section("Leads")).findByText("30");
  });

  it("tablet and phone", async () => {
    const api = fakeApi();
    answerAll(api);
    viewport(800);
    const a = renderCanvas(api);
    // at 800 px the KPI card would be 196 px in proportion: the first row is drawn at equal widths (392 each), 4 rows; the second row one line
    const breaks = (c: HTMLElement) => [...c.querySelectorAll(".canvas-grid > :not(.canvas-gutter--w)")].map((e) => (e.classList.contains("widget") ? e.getAttribute("aria-label") : "|"));
    expect(breaks(a.container)).toEqual(["Leads", "Leads per month", "|", "Leads by stage", "Recent leads", "|"]);
    expect(section("Leads").style.flexGrow).toBe(section("Leads per month").style.flexGrow);
    expect(section("Leads").style.height).toBe("calc(var(--layout-row-unit) * 4 + var(--layout-gutter) * 3)");
    expect(section("Leads per month").style.height).toBe("calc(var(--layout-row-unit) * 4 + var(--layout-gutter) * 3)");
    a.unmount();
    viewport(400);
    const b = renderCanvas(api);
    expect(breaks(b.container)).toEqual(["Leads", "|", "Leads per month", "|", "Leads by stage", "|", "Recent leads"]);
    expect(section("Leads per month").style.height).toBe("calc(var(--layout-row-unit) * 4 + var(--layout-gutter) * 3)");
    const heads = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(heads).toEqual(["Leads", "Leads per month", "Leads by stage", "Recent leads"]);
  });

  it("orders the DOM by row then column, whatever the array order", () => {
    const api = fakeApi();
    answerAll(api);
    renderCanvas(api, { dashboard: withWidgets([...D.widgets].reverse()) });
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Leads", "Leads per month", "Leads by stage", "Recent leads"]);
  });
});

describe("progressive loading", () => {
  it("each widget fills in alone", async () => {
    const api = fakeApi();
    api.on("POST", run("leads-total"), () => ok("leads-total"));
    for (const id of ["leads-per-month", "leads-by-stage", "recent-leads"]) api.on("POST", run(id), never);
    renderCanvas(api);
    expect(await within(section("Leads")).findByText("30")).toBeTruthy();
    expect(screen.getAllByText("Running query")).toHaveLength(3);
    expect(section("Leads").querySelector("[aria-busy]")).toBeNull();
    expect(section("Leads by stage").querySelector('[aria-busy="true"]')).toBeTruthy();
  });

  it("runs at most 4 at a time, in order", async () => {
    const widgets = Array.from({ length: 6 }, (_, i) => ({ ...clone(D.widgets[0]!), id: `w${i}`, layout: { col: 0, row: i, w: 3, h: 1 } })) as Dashboard["widgets"];
    const api = fakeApi();
    const release: (() => void)[] = [];
    let pending = 0;
    let peak = 0;
    for (const w of widgets)
      api.on("POST", run(w.id), () => {
        pending++;
        peak = Math.max(peak, pending);
        return new Promise((resolve) => release.push(() => { pending--; resolve(ok("leads-total")); }));
      });
    renderCanvas(api, { dashboard: withWidgets(widgets) });
    await waitFor(() => expect(api.calls).toHaveLength(4));
    expect(api.calls.map((c) => c.path.split("/")[6])).toEqual(["w0", "w1", "w2", "w3"]);
    await act(async () => release[0]?.());
    await waitFor(() => expect(api.calls).toHaveLength(5));
    await act(async () => release[1]?.());
    await waitFor(() => expect(api.calls).toHaveLength(6));
    expect(peak).toBe(4);
  });

  it("empty and truncated", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", run("leads-by-stage"), { body: { ...RUN["leads-by-stage"]!, rows: [], rowCount: 0 } });
    api.on("POST", run("recent-leads"), { body: { ...RUN["recent-leads"]!, truncated: true } });
    renderCanvas(api);
    // an empty run is the shell's own state, titled by what was asked
    expect(await within(section("Leads by stage")).findByText(/^No leads/)).toBeTruthy();
    expect(within(section("Leads by stage")).queryByText("No data for this widget.")).toBeNull();
    expect(await within(section("Recent leads")).findByText("Showing the first 25 rows. The source has more.")).toBeTruthy();
  });

  it("error and retry stay inside the widget", async () => {
    const api = fakeApi();
    answerAll(api);
    let n = 0;
    api.on("POST", run("leads-total"), () => (n++ ? ok("leads-total") : { status: 504, body: { error: "query_timeout" } }));
    const { user } = renderCanvas(api, { dashboard: leadsAt(4) });
    const s = section("Leads");
    const alert = await within(s).findByRole("alert");
    expect(alert.textContent).toContain("The query took too long.");
    expect(alert.textContent).toContain("E_QUERY_TIMEOUT");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    await user.click(within(s).getByRole("button", { name: "Retry" }));
    expect(await within(s).findByText("30")).toBeTruthy();
    expect(within(s).queryByRole("alert")).toBeNull();
  });

  it("a refusal as too heavy shows the sentence of its numbers, with Ask AI to fix instead of Retry, and no raw text", async () => {
    const api = fakeApi();
    answerAll(api);
    let n = 0;
    api.on("POST", run("leads-total"), () => (n++ ? ok("leads-total") : { status: 422, body: { error: "query_too_expensive", message: "RAW-SERVER-TEXT", reason: "rows", estimated: 12000000, limit: 5000000, plan: "Seq Scan on leads" } }));
    const asked: unknown[][] = [];
    const { user } = renderCanvas(api, { dashboard: leadsAt(4), onAsk: (...a) => asked.push(a) });
    const s = section("Leads");
    const alert = await within(s).findByRole("alert");
    expect(alert.textContent).toContain("E_QUERY_TOO_EXPENSIVE");
    expect(alert.textContent).toContain("This query is expected to sort or group about 12 million rows. The limit is 5 million. Narrow the period or add a filter.");
    expect(alert.textContent).not.toMatch(/RAW-SERVER-TEXT|Seq Scan|QUERY_MAX/);
    expect(within(s).queryByRole("button", { name: "Retry" })).toBeNull();
    await user.click(within(s).getByRole("button", { name: "Ask AI to fix" }));
    expect(asked).toEqual([["leads-total", "This query is too heavy. Use a shorter period.", true]]);
    expect(screen.queryByRole("complementary", { name: "Leads" })).toBeNull();
    expect(n).toBe(1);
  });

  it("a widget 2 rows high or less shows no error code, a taller one does", async () => {
    const api = fakeApi();
    answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
    api.on("POST", run("leads-total"), { status: 504, body: { error: "query_timeout" } });
    renderCanvas(api, { dashboard: leadsAt(2) });
    const alert = await within(section("Leads")).findByRole("alert");
    expect(alert.textContent).toContain("The query took too long.");
    expect(alert.textContent).not.toContain("E_QUERY_TIMEOUT");
    expect(within(section("Leads")).getByRole("button", { name: "Retry" })).toBeTruthy();
    cleanup();
    renderCanvas(api, { dashboard: leadsAt(3) });
    expect((await within(section("Leads")).findByRole("alert")).textContent).toContain("E_QUERY_TIMEOUT");
  });

  it("a refusal on cost has no numbers, still no Retry", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", run("leads-total"), { status: 422, body: { error: "query_too_expensive", reason: "cost", estimated: 1200000, limit: 1000000 } });
    renderCanvas(api);
    const s = section("Leads");
    const alert = await within(s).findByRole("alert");
    expect(alert.textContent).toContain("This query is expected to be very heavy for the data source. Narrow the period or add a filter.");
    expect(alert.textContent).not.toMatch(/estimated|limit|1\.2/);
    expect(within(s).queryByRole("button", { name: "Retry" })).toBeNull();
    expect(within(s).getByRole("button", { name: "Ask AI to fix" })).toBeTruthy();
  });

  it("a viewer sees the refusal as text only: no Retry, no Ask AI to fix, no footer button", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", run("leads-total"), { status: 422, body: { error: "query_too_expensive", reason: "rows", estimated: 12000000, limit: 5000000 } });
    renderCanvas(api, { role: "viewer" });
    const s = section("Leads");
    expect((await within(s).findByRole("alert")).textContent).toContain("about 12 million rows");
    expect(within(s).queryByRole("button", { name: "Retry" })).toBeNull();
    expect(within(s).queryByRole("button", { name: "Ask AI to fix" })).toBeNull();
  });

  it("a missing column says so: the title, the text, Ask AI to fix in place of Retry, no code line", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", run("leads-total"), { status: 422, body: { error: "query_rejected", problem: "column_missing", column: "delivery_days" } });
    const asked: unknown[][] = [];
    const scoped: unknown[] = [];
    const { user } = renderCanvas(api, { onAsk: (...a) => asked.push(a), onScope: (id) => scoped.push(id) });
    const s = section("Leads");
    const alert = await within(s).findByRole("alert");
    expect(alert.textContent).toContain("This column is missing");
    expect(alert.textContent).toContain("The source has no “delivery_days” column.");
    expect(alert.textContent).not.toMatch(/E_QUERY_REJECTED|Query failed|can't be run/);
    expect(within(s).queryByRole("button", { name: "Retry" })).toBeNull();
    await user.click(within(s).getByRole("button", { name: "Ask AI to fix" }));
    expect(asked).toEqual([["leads-total", "The source has no “delivery_days” column. Use another column.", true]]);
    expect(scoped).toContain("leads-total");
    expect(screen.queryByRole("complementary", { name: "Leads" })).toBeNull();
  });

  it("a changed column says so with the same short text for every source, and asks for it by its type", async () => {
    const body = { error: "query_rejected", problem: "column_type_changed", column: "amount", received: "text", allowed: ["number"] };
    const api = fakeApi();
    answerAll(api);
    api.on("POST", run("leads-total"), { status: 422, body });
    const asked: unknown[][] = [];
    const { user } = renderCanvas(api, { onAsk: (...a) => asked.push(a) });
    const csv = await within(section("Leads")).findByRole("alert");
    expect(csv.textContent).toContain("This column changed");
    expect(csv.textContent).toContain("“amount” is now text, not a number.");
    await user.click(within(section("Leads")).getByRole("button", { name: "Ask AI to fix" }));
    expect(asked).toEqual([["leads-total", "The “amount” column is now text. Use another column.", true]]);
    cleanup();
    const pg = fakeApi();
    answerAll(pg);
    pg.on("POST", run("leads-total"), { status: 422, body: { ...body, received: "boolean", allowed: ["date"] } });
    renderCanvas(pg);
    expect((await within(section("Leads")).findByRole("alert")).textContent).toContain("“amount” is now a yes/no value, not a date.");
  });

  it("a viewer sees the title and the text of a column problem and no button", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", run("leads-total"), { status: 422, body: { error: "query_rejected", problem: "column_missing", column: "x" } });
    renderCanvas(api, { role: "viewer" });
    const s = section("Leads");
    expect((await within(s).findByRole("alert")).textContent).toContain("This column is missing");
    expect(within(s).queryByRole("button", { name: "Retry" })).toBeNull();
    expect(within(s).queryByRole("button", { name: "Ask AI to fix" })).toBeNull();
  });

  it("another rejection keeps the general sentence, its code and Retry", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", run("leads-total"), { status: 422, body: { error: "query_rejected" } });
    renderCanvas(api, { dashboard: leadsAt(4) });
    const s = section("Leads");
    expect((await within(s).findByRole("alert")).textContent).toContain("E_QUERY_REJECTED");
    expect(within(s).getByRole("button", { name: "Retry" })).toBeTruthy();
  });

  it.each([
    ["source_unreachable", "The data source could not be reached.", "E_SOURCE_UNREACHABLE"],
    ["query_rejected", "This query can't be run on the source as it is. Try editing the widget.", "E_QUERY_REJECTED"],
    ["whatever", "This widget could not load.", "E_UNKNOWN"],
  ])("error code %s", async (code, text, shown) => {
    const api = fakeApi();
    answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
    api.on("POST", run("leads-total"), { status: 500, body: { error: code } });
    renderCanvas(api, { dashboard: leadsAt(4) });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(text);
    expect(alert.textContent).toContain(shown);
    // an unknown code is never printed as given
    expect(alert.textContent).not.toContain("whatever");
  });

  it("a widget stored 3 rows high and drawn 2 shows no error code", async () => {
    const api = fakeApi();
    api.on("POST", run("leads-total"), { status: 500, body: {} });
    const kpi = D.widgets.find((x) => x.id === "leads-total")!;
    const at = (id: string, col: number, h: number) => ({ ...kpi, id, layout: { col, row: 0, w: 6, h } });
    // two heights in one row: both are drawn at the default, 2 rows
    renderCanvas(api, { dashboard: withWidgets([{ ...at("other", 0, 2), props: { title: "Other" } } as typeof kpi, at("leads-total", 6, 3)]) });
    const alert = await within(section("Leads")).findByRole("alert");
    expect(alert.querySelector(".pl-state__code")).toBeNull();
  });

  it("an error never shows raw text, only a code and a sentence", async () => {
    const api = fakeApi();
    answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
    api.on("POST", run("leads-total"), { status: 500, body: { error: "relation crm.secret does not exist: SELECT *", message: "boom secret" } });
    renderCanvas(api, { dashboard: leadsAt(4) });
    const alert = await within(section("Leads")).findByRole("alert");
    expect(alert.querySelector(".pl-state__code")?.textContent).toBe("E_UNKNOWN");
    expect(section("Leads").textContent).not.toContain("secret");
  });

  it("a 429 shows the rate-limit code", async () => {
    const api = fakeApi();
    answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
    api.on("POST", run("leads-total"), { status: 429, body: { error: "whatever" } });
    renderCanvas(api, { dashboard: leadsAt(4) });
    const alert = await within(section("Leads")).findByRole("alert");
    expect(alert.textContent).toContain("E_RATE_LIMITED");
  });

  it("maps the run state to the shell state", async () => {
    const api = fakeApi();
    answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
    api.on("POST", run("leads-total"), () => new Promise(() => {}));
    let t = 1000;
    renderCanvas(api, { now: () => t });
    const shellOf = (n: string) => section(n).querySelector("[data-state]")?.getAttribute("data-state");
    await waitFor(() => expect(api.callsTo("POST", run("leads-total"))).toHaveLength(1));
    expect(shellOf("Leads")).toBe("loading");
    t += 3000;
    await waitFor(() => expect(shellOf("Leads")).toBe("slow"));
    await waitFor(() => expect(shellOf("Leads per month")).toBe("ready"));
  });

  it("maps an error to the error state and a low-confidence result to low_confidence", async () => {
    const api = fakeApi();
    answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
    api.on("POST", run("leads-total"), { status: 504, body: { error: "query_timeout" } });
    const widgets = clone(D.widgets);
    widgets[1]!.confidence = 0.2;
    renderCanvas(api, { dashboard: withWidgets(widgets) });
    await within(section("Leads")).findByRole("alert");
    expect(section("Leads").querySelector("[data-state]")?.getAttribute("data-state")).toBe("error");
    await within(section("Leads per month")).findByRole("group", { name: /points$/ });
    expect(section("Leads per month").querySelector("[data-state]")?.getAttribute("data-state")).toBe("low_confidence");
  });

  it("keeps the grid placement on the outer element", async () => {
    const api = fakeApi();
    answerAll(api);
    renderCanvas(api);
    const s = section("Leads per month");
    expect(s.style.flexGrow).toBe("9");
    expect(s.querySelector("[data-state]")?.getAttribute("style")).toBeNull();
    await within(section("Leads")).findByText("30");
  });

  it("slow, cancel, retry (injected clock)", async () => {
    const api = fakeApi();
    answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
    let n = 0;
    api.on("POST", run("leads-total"), () => (n++ ? ok("leads-total") : new Promise(() => {})));
    let t = 1000;
    const { user } = renderCanvas(api, { now: () => t });
    const s = section("Leads");
    await waitFor(() => expect(api.callsTo("POST", run("leads-total"))).toHaveLength(1));
    expect(within(s).queryByText("Still running")).toBeNull();
    t += 3000;
    expect(await within(s).findByText("Still running")).toBeTruthy();
    await user.click(within(s).getByRole("button", { name: "Cancel query" }));
    expect(api.calls.find((c) => c.path === run("leads-total"))?.signal?.aborted).toBe(true);
    // the centred empty state: no new shell state, the elapsed whole seconds, Retry in the footer
    expect(within(s).getByText("Query cancelled")).toBeTruthy();
    expect(within(s).getByText("You stopped it after 3 s.")).toBeTruthy();
    expect(within(s).queryByText("Cancelled.")).toBeNull();
    expect(s.querySelector(".pl-state--centred")).not.toBeNull();
    await user.click(within(s).getByRole("button", { name: "Retry" }));
    expect(await within(s).findByText("30")).toBeTruthy();
  });

  it("a Filter is never marked low confidence", async () => {
    const api = fakeApi();
    answerAll(api);
    const widgets = clone(D.widgets);
    widgets.push({ id: "stage-filter", component: "Filter", props: { label: "Stage", control: "select" }, query: { source: "crm", table: "leads", measures: [], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 }, layout: { col: 0, row: 0, w: 3, h: 1 }, confidence: 0.2 } as never);
    renderCanvas(api, { dashboard: withWidgets(widgets) });
    await within(section("Leads")).findByText("30");
    expect(screen.queryByText("Low confidence")).toBeNull();
  });

  it("low confidence badge below 0.6 only", async () => {
    const api = fakeApi();
    answerAll(api);
    const widgets = clone(D.widgets);
    widgets[0]!.confidence = 0.5;
    widgets[1]!.confidence = 0.6;
    renderCanvas(api, { dashboard: withWidgets(widgets) });
    // a KPI has low confidence in its note, with the reason, and no footer hint; every other widget keeps the footer hint
    const cue = await within(section("Leads")).findByText(/Low confidence/);
    expect(cue.closest(".pl-kpi__note")).not.toBeNull();
    expect(section("Leads").querySelector(".pl-shell__footer--hint")).toBeNull();
    expect(section("Leads").querySelector("[data-state]")?.getAttribute("data-state")).toBe("low_confidence");
    expect(section("Leads per month").querySelector("[data-state]")?.getAttribute("data-state")).not.toBe("low_confidence");
    expect(within(section("Leads per month")).queryByText("Low confidence")).toBeNull();
    await within(section("Leads")).findByText("30");
  });

  it("a low-confidence KPI with no rows keeps the shell's footer hint (no KPI card carries the badge)", async () => {
    const api = fakeApi();
    answerAll(api);
    const widgets = clone(D.widgets);
    widgets[0]!.confidence = 0.5;
    api.on("POST", run("leads-total"), { body: { ...RUN["leads-total"]!, rows: [], rowCount: 1 } });
    renderCanvas(api, { dashboard: withWidgets(widgets) });
    expect(await within(section("Leads")).findByText("No data for this widget.")).toBeTruthy();
    expect(section("Leads").querySelector(".pl-kpi__note")).toBeNull();
    expect(section("Leads").querySelector(".pl-shell__footer--hint")?.textContent).toContain("The model was unsure about this widget");
  });

  it("leaving aborts pending runs", async () => {
    const api = fakeApi();
    for (const id of Object.keys(RUN)) api.on("POST", run(id), never);
    const { unmount } = renderCanvas(api);
    await waitFor(() => expect(api.calls).toHaveLength(4));
    unmount();
    expect(api.calls.every((c) => c.signal?.aborted)).toBe(true);
  });
});

describe("components", () => {
  it("KPI", async () => {
    const api = fakeApi();
    answerAll(api);
    renderCanvas(api);
    expect(await within(section("Leads")).findByText("30")).toBeTruthy();
  });

  it("KPI card gets current and previous from the last two rows and a series from at least two", async () => {
    const api = fakeApi();
    answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
    api.on("POST", run("leads-total"), { body: { ...RUN["leads-total"]!, rows: [{ lead_count: 10 }, { lead_count: 20 }, { lead_count: 30 }], rowCount: 3 } });
    const tall = clone(D.widgets); // the default card (with its sparkline) is the 3-row one; a 2-row card is the compact one
    tall.find((w) => w.id === "leads-total")!.layout.h = 3;
    renderCanvas(api, { dashboard: withWidgets(tall) });
    const s = section("Leads");
    expect(await within(s).findByText("30")).toBeTruthy();
    expect(s.querySelector(".pl-kpi")).toBeTruthy();
    expect(s.querySelector('[data-change="neutral"][data-direction="up"]')).toBeTruthy();
    expect(within(s).getByText("+50.0%")).toBeTruthy();
    expect(s.querySelectorAll(".pl-spark__line")).toHaveLength(1);
  });

  it("KPI card with one row has no previous and no series", async () => {
    const api = fakeApi();
    answerAll(api);
    renderCanvas(api);
    const s = section("Leads");
    expect(await within(s).findByText("30")).toBeTruthy();
    expect(s.querySelector('[data-change="none"]')).toBeTruthy();
    expect(s.querySelectorAll(".pl-spark__line")).toHaveLength(0);
  });

  it("formats", async () => {
    const api = fakeApi();
    const mk = (id: string, props: object, v: number) => ({
      ...clone(D.widgets[0]!), id, props: { title: id, ...props }, layout: { col: 0, row: 0, w: 3, h: 1 },
      _v: v,
    });
    const ws = [mk("p", { format: "percent" }, 0.425), mk("n", { format: "number", decimals: 1 }, 1234.56), mk("c", { format: "currency", unit: "EUR" }, 1200)];
    for (const w of ws) api.on("POST", run(w.id), { body: { ...RUN["leads-total"]!, rows: [{ lead_count: w._v }] } });
    renderCanvas(api, { dashboard: withWidgets(ws.map((w) => { const c = clone(w) as Partial<typeof w>; delete c._v; return c; }) as Dashboard["widgets"]) });
    expect(await within(section("p")).findByText("42.5%")).toBeTruthy();
    expect(await within(section("n")).findByText("1,234.6")).toBeTruthy();
    expect(await within(section("c")).findByText("EUR 1,200")).toBeTruthy();
  });

  it("line chart and its table", async () => {
    const api = fakeApi();
    answerAll(api);
    const { user } = renderCanvas(api);
    const s = section("Leads per month");
    expect(await within(s).findByRole("group", { name: "Leads per month: 6 points" })).toBeTruthy();
    expect(s.querySelectorAll("polyline")).toHaveLength(1);
    // dates read like "1 Jan", never ISO; the first label starts at the plot's left edge, the last ends at its right edge, the ones between are centred
    const labels = [...s.querySelectorAll("text.pl-lc__tick")].filter((t) => /Jan|Feb|Mar|Apr|May|Jun/.test(t.textContent ?? ""));
    expect(labels.every((t) => !/^\d{4}-/.test(t.textContent ?? ""))).toBe(true);
    const anchors = labels.map((t) => t.getAttribute("text-anchor"));
    expect(anchors[0]).toBe("start");
    expect(anchors[anchors.length - 1]).toBe("end");
    const toggle = within(s).getByRole("button", { name: "Show as table" });
    expect(toggle.hasAttribute("aria-pressed")).toBe(false);
    // the header buttons: the one that changes the view in place first, then (after a divider) Show query and Edit
    // (the move grip of an editor comes first of all, in the tab order before the header's other buttons)
    expect(within(s).getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent).slice(0, 3)).toEqual(["Move Leads per month", "Show as table", "Show query for Leads per month"]);
    await user.click(toggle);
    // the button shows the action, so it now says "Show as chart"; it is never pressed
    expect(toggle.getAttribute("aria-label")).toBe("Show as chart");
    expect(toggle.hasAttribute("aria-pressed")).toBe(false);
    const table = within(s).getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(7);
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Month", "Lead count"]);
    expect(within(table).getByText("Jan 2026")).toBeTruthy();
    expect(within(table).queryByText("2026-01-01")).toBeNull();
    // the same table as a bar chart's: the design-system table, numbers right-aligned by type, the note and the way back
    expect(table.closest(".chart-table > .data-table.data-table--all")).not.toBeNull();
    expect(table.querySelector("td.pl-td--number")).not.toBeNull();
    expect(within(s).getByText("6 rows")).toBeTruthy();
    // the header toggle is the only way back: the note under the table has no button
    expect(within(s).getAllByRole("button", { name: "Show as chart" })).toHaveLength(1);
    expect(s.querySelector(".pl-note button")).toBeNull();
    await user.click(chartAction(s));
    expect(toggle.getAttribute("aria-label")).toBe("Show as table");
    expect(within(s).getByRole("group", { name: "Leads per month: 6 points" })).toBeTruthy();
    await user.click(toggle);
    await user.click(toggle);
    expect(toggle.getAttribute("aria-label")).toBe("Show as table");
  });

  it("the table view of a line chart does not grow the card: it is bounded by the same wrappers and rules as a bar chart's", async () => {
    // jsdom has no layout, so the bound is checked where it comes from: the table fills the widget body (a flex child with the
    // body's height) and scrolls itself, as the bar chart's does, whatever the number of rows
    const css = readFileSync(join(__dirname, "../src/canvas/canvas.css"), "utf8");
    expect(css).toMatch(/\.data-table \{[^}]*height: 100%[^}]*min-height: 0/);
    expect(css).toMatch(/\.data-table--all \{[^}]*overflow: auto/);
    expect(css).toMatch(/\.chart-table, \.table-fill \{[^}]*position: relative[^}]*height: 100%/);
    expect(css).toMatch(/\.chart-table > \.data-table, \.table-fill > \.data-table \{[^}]*position: absolute[^}]*inset: 0/);
    const api = fakeApi();
    answerAll(api);
    const rows = Array.from({ length: 15 }, (_, i) => ({ month: `2026-01-${String(i + 1).padStart(2, "0")}`, lead_count: i + 1 }));
    api.on("POST", run("leads-per-month"), { body: { ...RUN["leads-per-month"]!, rows, rowCount: 15 } });
    const { user } = renderCanvas(api);
    const s = section("Leads per month");
    await within(s).findByRole("group", { name: /Leads per month/ });
    await user.click(within(s).getByRole("button", { name: "Show as table" }));
    expect(within(s).getByText("15 rows")).toBeTruthy();
    const card = s.querySelector(".pl-shell__slot")!;
    expect(card.querySelectorAll(".data-table--all")).toHaveLength(1);
    expect(card.querySelector(".noted--fill > .line-chart > .chart-table > .data-table--all")).not.toBeNull();
    // every row is reachable: the rows scroll inside a focusable, named region (not clipped), and its overflow is auto
    const region = within(s).getByRole("region", { name: "Leads per month table" });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.className).toContain("pl-table__scroll--auto");
    expect(within(region).getAllByRole("row")).toHaveLength(16);
  });

  describe("bar chart", () => {
    const manyStages = (n: number) => ({
      ...RUN["leads-by-stage"]!,
      rows: Array.from({ length: n }, (_, i) => ({ stage: `stage ${i + 1}`, lead_count: i + 1 })),
    });
    const withProps = (props: object) => {
      const widgets = clone(D.widgets);
      Object.assign(widgets[2]!.props, props);
      return withWidgets(widgets);
    };

    it("rows, largest first, no note, a table toggle that shows the action", async () => {
      const api = fakeApi();
      answerAll(api);
      renderCanvas(api);
      const s = section("Leads by stage");
      const items = await within(s).findAllByRole("listitem");
      expect(items.map((i) => i.getAttribute("aria-label"))).toEqual(["lost, 20", "won, 15", "qualified, 10", "new, 5"]);
      expect(within(s).getByRole("button", { name: "Show as table" }).hasAttribute("aria-pressed")).toBe(false);
      expect(within(s).getByRole("button", { name: "Show as table" }).querySelector("svg")!.getAttribute("data-chart")).toBe("bar");
      expect(within(s).queryByText(/categories/)).toBeNull();
    });

    it("folds, shows all and goes back", async () => {
      const api = fakeApi();
      answerAll(api);
      api.on("POST", run("leads-by-stage"), { body: manyStages(16) });
      const { user } = renderCanvas(api, { dashboard: withProps({ summable: true, top: 7 }) });
      const s = section("Leads by stage");
      expect(await within(s).findByText("Top 7 of 16 categories · 67% of total")).toBeTruthy();
      const items = within(s).getAllByRole("listitem");
      expect(items).toHaveLength(8);
      expect(items[7]?.getAttribute("aria-label")).toBe("Other (9), 45");
      await user.click(within(s).getByRole("button", { name: "Show all" }));
      // the same widget is now a table of every fetched row; the bars and their note are gone
      expect(within(s).getByText("16 rows")).toBeTruthy();
      expect(within(s).queryByText(/Top 7 of 16/)).toBeNull();
      expect(within(s).queryAllByRole("listitem")).toHaveLength(0);
      expect(within(s).getAllByRole("row")).toHaveLength(17); // the header and 16 rows
      await user.click(chartAction(s));
      expect(within(s).getByText("Top 7 of 16 categories · 67% of total")).toBeTruthy();
      expect(within(s).getAllByRole("listitem")).toHaveLength(8);
    });

    it("the header button and Show all share one state; the button names the action", async () => {
      const api = fakeApi();
      answerAll(api);
      api.on("POST", run("leads-by-stage"), { body: manyStages(16) });
      const { user } = renderCanvas(api, { dashboard: withProps({ summable: true, top: 7 }) });
      const s = section("Leads by stage");
      await within(s).findByText("Top 7 of 16 categories · 67% of total");
      const toggle = within(s).getByRole("button", { name: "Show as table" });
      await user.click(toggle);
      expect(toggle.getAttribute("aria-label")).toBe("Show as chart");
      expect(within(s).getByText("16 rows")).toBeTruthy();
      await user.click(chartAction(s));
      expect(toggle.getAttribute("aria-label")).toBe("Show as table");
      await user.click(within(s).getByRole("button", { name: "Show all" }));
      expect(toggle.getAttribute("aria-label")).toBe("Show as chart");
      await user.click(toggle);
      expect(within(s).getAllByRole("listitem")).toHaveLength(8);
      expect(toggle.getAttribute("aria-label")).toBe("Show as table");
    });

    it("a short bar chart has the button too and it lists the same rows", async () => {
      const api = fakeApi();
      answerAll(api);
      const { user } = renderCanvas(api);
      const s = section("Leads by stage");
      await within(s).findAllByRole("listitem");
      await user.click(within(s).getByRole("button", { name: "Show as table" }));
      expect(within(s).getAllByRole("row")).toHaveLength(5); // the header and 4 rows
    });

    it("the switch to a table sends nothing and is lost on reload", async () => {
      const api = fakeApi();
      answerAll(api);
      api.on("POST", run("leads-by-stage"), { body: manyStages(16) });
      const first = renderCanvas(api, { dashboard: withProps({ summable: true, top: 7 }) });
      const s = section("Leads by stage");
      await within(s).findByText("Top 7 of 16 categories · 67% of total");
      const before = api.calls.length;
      await first.user.click(within(s).getByRole("button", { name: "Show all" }));
      expect(api.calls.length).toBe(before);
      first.unmount();
      renderCanvas(api, { dashboard: withProps({ summable: true, top: 7 }) });
      expect(await within(section("Leads by stage")).findByText("Top 7 of 16 categories · 67% of total")).toBeTruthy();
    });

    it("not summable is cut, natural is untouched", async () => {
      const api = fakeApi();
      answerAll(api);
      api.on("POST", run("leads-by-stage"), { body: manyStages(16) });
      const first = renderCanvas(api, { dashboard: withProps({ top: 5 }) });
      expect(await within(section("Leads by stage")).findByText("Top 5 of 16 categories")).toBeTruthy();
      expect(within(section("Leads by stage")).getAllByRole("listitem")).toHaveLength(5);
      first.unmount();
      renderCanvas(api, { dashboard: withProps({ categoryOrder: "natural", top: 5 }) });
      const items = await within(section("Leads by stage")).findAllByRole("listitem");
      expect(items).toHaveLength(16);
      expect(items[0]?.getAttribute("aria-label")).toBe("stage 1, 1");
    });
  });

  describe("table", () => {
    const names = (s: HTMLElement) => within(s).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0]?.textContent);
    const realRO = globalThis.ResizeObserver;
    afterEach(() => {
      globalThis.ResizeObserver = realRO;
    });

    it("labels, order of props.sort, header sort, no request, nothing stored", async () => {
      const api = fakeApi();
      answerAll(api);
      const { user } = renderCanvas(api);
      const s = section("Recent leads");
      await within(s).findByText("25 rows · sorted by Created, highest first");
      expect(within(s).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Name", "Stage", "Created"]);
      expect(within(s).getByRole("columnheader", { name: "Created" }).getAttribute("aria-sort")).toBe("descending");
      expect(within(s).queryByRole("button", { name: "Next page" })).toBeNull();
      const before = api.calls.length;
      await user.click(within(s).getByRole("button", { name: "Name" }));
      expect(within(s).getByRole("columnheader", { name: "Name" }).getAttribute("aria-sort")).toBe("descending");
      expect(names(s)[0]).toBe("Lead 9");
      expect(within(s).getByText("25 rows · sorted by Name, highest first")).toBeTruthy();
      await user.click(within(s).getByRole("button", { name: "Name" }));
      expect(within(s).getByRole("columnheader", { name: "Name" }).getAttribute("aria-sort")).toBe("ascending");
      expect(names(s)[0]).toBe("Lead 1");
      expect(within(s).getByText("25 rows · sorted by Name, lowest first")).toBeTruthy();
      expect(api.calls.length).toBe(before);
      expect(within(section("Recent leads")).queryByRole("button", { name: "Undo last change" })).toBeNull();
      expect(window.sessionStorage.length).toBe(0);
      expect(window.localStorage.length).toBe(0);
    });

    it("draws every row in a scroll area and its own note is the first of the stacked notes (widget-content-fit)", async () => {
      const api = fakeApi();
      answerAll(api);
      const { user } = renderCanvas(api);
      const s = section("Recent leads");
      expect(await within(s).findByText("25 rows · sorted by Created, highest first")).toBeTruthy();
      expect(within(s).getAllByRole("row")).toHaveLength(26);
      expect(within(s).getByRole("region", { name: "Recent leads table" })).toBeTruthy();
      expect(within(s).queryByRole("button", { name: "Show all" })).toBeNull();
      expect(s.querySelector(".data-notes > .pl-note")).not.toBeNull();
      await user.click(within(s).getByRole("columnheader", { name: /Created/ }));
    });
  });

  it("text is text", async () => {
    const api = fakeApi();
    const evil = "<img src=x onerror=alert(1)>";
    const widgets = clone(D.widgets);
    (widgets[0]!.props as { title: string }).title = evil;
    (widgets[3]!.props as { title: string }).title = "T";
    answerAll(api);
    api.on("POST", run("recent-leads"), { body: { ...RUN["recent-leads"]!, rows: [{ name: evil, stage: "x", created: "2026-01-01" }], rowCount: 1 } });
    renderCanvas(api, { dashboard: withWidgets(widgets) });
    await within(section("T")).findByText(evil);
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByRole("heading", { name: evil })).toBeTruthy();
  });
});

describe("filters", () => {
  const BOUNDS = { column: "created_at", min: "2026-01-03", max: "2026-03-25" };
  const created = () => ({ body: { ...optionsResult("created", []).body, rows: [], rowCount: 0, dataBounds: BOUNDS } });
  type User = ReturnType<(typeof import("@testing-library/user-event"))["userEvent"]["setup"]>;
  /** Opens the date filter and picks a custom range in the calendar (it opens on the month of the data's last day, March 2026). */
  const setRange = async (user: User, from: string, to: string) => {
    await user.click(await within(await screen.findByRole("group", { name: "Filters" })).findByRole("button", { name: /^Created/ }));
    await user.click(await screen.findByRole("button", { name: dates.dayLabel(from) }));
    await user.click(screen.getByRole("button", { name: dates.dayLabel(to) }));
    await user.click(screen.getByRole("button", { name: "Apply" }));
  };
  /** Opens the date filter and chooses a preset. */
  const preset = async (user: User, name: string) => {
    await user.click(await within(await screen.findByRole("group", { name: "Filters" })).findByRole("button", { name: /^Created/ }));
    await user.click(await screen.findByRole("option", { name }));
  };
  /** Opens a single-choice filter and chooses an item of its menu. */
  const choose = async (user: ReturnType<(typeof import("@testing-library/user-event"))["userEvent"]["setup"]>, trigger: HTMLElement, option: string) => {
    await user.click(trigger);
    await user.click(await screen.findByRole("option", { name: option }));
  };
  const filter = (control: string, alias: string, id: string, targets?: string[]) => ({
    id, component: "Filter", props: { label: control === "select" ? "Stage" : control === "multiselect" ? "Stages" : "Created", control, ...(targets ? { targets } : {}) },
    query: { source: "crm", table: "leads", measures: [], dimensions: [{ field: alias, alias }], filters: [], orderBy: [], limit: 50 },
    layout: { col: 0, row: 7, w: 3, h: 1 },
  });
  const optionsResult = (alias: string, values: unknown[]) => ({ body: { columns: [{ alias, kind: "dimension", type: "text" }], rows: values.map((v) => ({ [alias]: v })), rowCount: values.length, truncated: false, durationMs: 1, sql: "x", params: [] } });
  /** A fake server: every widget answers its fixture; with filters it says which it applied (those of `applies`, by widget id) and skipped. */
  const serve = (api: ReturnType<typeof fakeApi>, applies: string[] = Object.keys(RUN), extra: Record<string, object> = {}) => {
    for (const id of Object.keys(RUN)) {
      api.on("POST", run(id), (call) => {
        const filters = ((call.body as { filters?: { filterId: string; value: unknown }[] } | undefined)?.filters ?? []);
        const dashboardFilters = filters.length === 0 ? undefined : {
          applied: applies.includes(id) ? filters.map((f) => ({ filterId: f.filterId, field: "stage", text: `${f.filterId} is ${JSON.stringify(f.value)}` })) : [],
          skipped: applies.includes(id) ? [] : filters.map((f) => ({ filterId: f.filterId, reason: "column_not_in_table" })),
        };
        return { body: { ...RUN[id]!, ...(extra[id] ?? {}), ...(dashboardFilters && { dashboardFilters }) } };
      });
    }
  };
  const bodies = (api: ReturnType<typeof fakeApi>, id: string) => api.callsTo("POST", run(id)).map((c) => c.body);
  const stageFilter = (id = "stage-filter", targets?: string[]) => filter("select", "stage", id, targets);

  it("a choice re-runs every target with the filter (id and value only), after the debounce; the Filter itself is not re-run; no column is sent", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), optionsResult("stage", STAGES.map((s) => s.stage)));
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), stageFilter()] as Dashboard["widgets"]) });
    const f = await screen.findByRole("group", { name: "Filters" });
    const select = await within(f).findByRole("combobox", { name: "Stage" });
    await within(section("Leads")).findByText("30");
    expect(within(f).queryByText(/Applies to/)).toBeNull(); // nothing chosen yet
    expect(bodies(api, "leads-total")).toEqual([undefined]);
    await choose(user, select, "won");
    expect(await within(f).findByText("Applies to 4 of 4 widgets")).toBeTruthy();
    for (const id of ["leads-total", "leads-per-month", "leads-by-stage", "recent-leads"]) {
      expect(bodies(api, id)).toEqual([undefined, { filters: [{ filterId: "stage-filter", value: "won" }] }]);
    }
    await waitFor(() => expect(api.callsTo("POST", run("stage-filter"))).toHaveLength(1));
    await choose(user, select, "All");
    await waitFor(() => expect(bodies(api, "leads-total")).toHaveLength(3));
    expect(bodies(api, "leads-total")[2]).toBeUndefined();
    await waitFor(() => expect(within(f).queryByText(/Applies to/)).toBeNull());
  });

  it("changes within the debounce are one batch with the last value", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), optionsResult("stage", STAGES.map((s) => s.stage)));
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), stageFilter()] as Dashboard["widgets"]) });
    const f = await screen.findByRole("group", { name: "Filters" });
    const select = await within(f).findByRole("combobox", { name: "Stage" });
    await within(section("Leads")).findByText("30");
    for (const v of ["new", "qualified", "lost"]) await choose(user, select, v);
    await waitFor(() => expect(bodies(api, "leads-total")).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 450));
    expect(bodies(api, "leads-total")).toEqual([undefined, { filters: [{ filterId: "stage-filter", value: "lost" }] }]);
  });

  it("a run still in flight is aborted when the value changes again", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), optionsResult("stage", STAGES.map((s) => s.stage)));
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), stageFilter()] as Dashboard["widgets"]) });
    const f = await screen.findByRole("group", { name: "Filters" });
    const select = await within(f).findByRole("combobox", { name: "Stage" });
    await within(section("Leads")).findByText("30");
    api.on("POST", run("leads-total"), never);
    await choose(user, select, "won");
    await waitFor(() => expect(bodies(api, "leads-total")).toHaveLength(2));
    const first = (await api.waitForCalls("POST", run("leads-total"), 2))[1]!;
    await choose(user, select, "lost");
    await waitFor(() => expect(first.signal?.aborted).toBe(true));
    await waitFor(() => expect(bodies(api, "leads-total")).toHaveLength(3));
    expect(bodies(api, "leads-total")[2]).toEqual({ filters: [{ filterId: "stage-filter", value: "lost" }] });
  });

  it("a row with no value: the option reads (No stage) and is sent as null", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), optionsResult("stage", [...STAGES.map((s) => s.stage), null]));
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), stageFilter()] as Dashboard["widgets"]) });
    const f = await screen.findByRole("group", { name: "Filters" });
    const select = await within(f).findByRole("combobox", { name: "Stage" });
    await user.click(select);
    const names = screen.getAllByRole("option").map((o) => o.textContent ?? "");
    expect(names[0]).toBe("All");
    expect(names.at(-1)).toBe("(No stage)"); // no-value last
    expect(names.slice(1, -1)).toEqual([...names.slice(1, -1)].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))); // alphabetical
    await user.click(screen.getByRole("option", { name: "(No stage)" }));
    await waitFor(() => expect(bodies(api, "leads-total")).toHaveLength(2));
    expect(bodies(api, "leads-total")[1]).toEqual({ filters: [{ filterId: "stage-filter", value: null }] });
  });

  it("explicit targets: only they are re-run; applies to 1 of 2", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), optionsResult("stage", ["won"]));
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), stageFilter("stage-filter", ["leads-by-stage", "leads-total"])] as Dashboard["widgets"]) });
    const f = await screen.findByRole("group", { name: "Filters" });
    await choose(user, await within(f).findByRole("combobox", { name: "Stage" }), "won");
    expect(await within(f).findByText("Applies to 2 of 2 widgets")).toBeTruthy();
    expect(bodies(api, "leads-by-stage")).toHaveLength(2);
    expect(bodies(api, "leads-total")).toHaveLength(2);
    expect(bodies(api, "recent-leads")).toHaveLength(1);
    expect(bodies(api, "leads-per-month")).toHaveLength(1);
  });

  it("a widget the server skipped is marked, keeps its data, and is not re-run when the value changes again", async () => {
    const api = fakeApi();
    serve(api, ["leads-by-stage", "recent-leads", "leads-per-month"]);
    api.on("POST", run("stage-filter"), optionsResult("stage", ["won", "new"]));
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), stageFilter()] as Dashboard["widgets"]) });
    const f = await screen.findByRole("group", { name: "Filters" });
    const select = await within(f).findByRole("combobox", { name: "Stage" });
    await choose(user, select, "won");
    const note = await within(section("Leads")).findByTestId("filter-note");
    expect(note.textContent).toBe("Not filtered by Stage");
    await user.hover(note);
    expect(await screen.findByRole("tooltip")).toBeTruthy();
    expect(screen.getByRole("tooltip").textContent).toBe("No Stage column in this table");
    expect(within(section("Leads")).getByText("30")).toBeTruthy();
    expect(await within(f).findByText("Applies to 3 of 4 widgets")).toBeTruthy();
    expect(within(section("Leads by stage")).queryByTestId("filter-note")).toBeNull();
    await choose(user, select, "new");
    await waitFor(() => expect(bodies(api, "leads-by-stage")).toHaveLength(3));
    expect(bodies(api, "leads-total")).toHaveLength(2);
  });

  it("the header note names the filter and the reason; not a target shows none; clearing the value removes it", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), optionsResult("stage", ["won", "new"]));
    api.on("POST", run("leads-total"), (call) => {
      const filters = ((call.body as { filters?: { filterId: string }[] } | undefined)?.filters ?? []);
      return { body: { ...RUN["leads-total"]!, ...(filters.length > 0 && { dashboardFilters: { applied: [], skipped: [{ filterId: "stage-filter", reason: "type_mismatch", columnType: "date" }] } }) } };
    });
    api.on("POST", run("recent-leads"), (call) => {
      const filters = ((call.body as { filters?: { filterId: string }[] } | undefined)?.filters ?? []);
      return { body: { ...RUN["recent-leads"]!, ...(filters.length > 0 && { dashboardFilters: { applied: [], skipped: [{ filterId: "stage-filter", reason: "not_a_target" }] } }) } };
    });
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), stageFilter()] as Dashboard["widgets"]) });
    const f = await screen.findByRole("group", { name: "Filters" });
    const select = await within(f).findByRole("combobox", { name: "Stage" });
    await within(section("Leads")).findByText("30");
    await choose(user, select, "won");
    const note = await within(section("Leads")).findByTestId("filter-note");
    expect(note.textContent).toBe("Not filtered by Stage");
    await user.hover(note);
    expect((await screen.findByRole("tooltip")).textContent).toBe("Stage is a date here, the filter is a list");
    expect(within(section("Recent leads")).queryByTestId("filter-note")).toBeNull();
    await choose(user, select, "All");
    await waitFor(() => expect(within(section("Leads")).queryByTestId("filter-note")).toBeNull());
  });

  it("an empty result under a dashboard filter is said inline, not by the shell's period text", async () => {
    const api = fakeApi();
    serve(api, undefined, { "leads-by-stage": { rows: [], rowCount: 0 } });
    api.on("POST", run("stage-filter"), optionsResult("stage", ["won"]));
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), stageFilter()] as Dashboard["widgets"]) });
    const f = await screen.findByRole("group", { name: "Filters" });
    await choose(user, await within(f).findByRole("combobox", { name: "Stage" }), "won");
    expect(await within(section("Leads by stage")).findByText("No data for this widget.")).toBeTruthy();
  });

  it("a 429 on a re-run shows that widget's error with Retry, never the old rows; the others keep their runs", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), optionsResult("stage", ["won"]));
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), stageFilter()] as Dashboard["widgets"]) });
    const f = await screen.findByRole("group", { name: "Filters" });
    const select = await within(f).findByRole("combobox", { name: "Stage" });
    await within(section("Leads")).findByText("30");
    api.on("POST", run("leads-total"), (call) => ((call.body as { filters?: unknown[] } | undefined)?.filters ? { status: 429, body: { error: "rate_limited" } } : ok("leads-total")));
    await choose(user, select, "won");
    expect(await within(section("Leads")).findByRole("button", { name: "Retry" })).toBeTruthy();
    expect(within(section("Leads")).queryByText("30")).toBeNull();
    expect(await within(section("Leads by stage")).findAllByRole("listitem")).toHaveLength(4);
  });

  it("date range: a custom range goes as one value, a click before the start swaps the ends, the preset's name shows, Per widget clears; truncation is noted", async () => {
    const api = fakeApi();
    serve(api, ["recent-leads"], { "recent-leads": { truncated: true, rowCount: 10000 } });
    api.on("POST", run("created-filter"), created());
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), filter("date_range", "created", "created-filter", ["recent-leads"])] as Dashboard["widgets"]), now: () => Date.parse("2026-03-26T10:00:00") });
    const f = await screen.findByRole("group", { name: "Filters" });
    await within(section("Recent leads")).findByText("First 10,000 rows · sorted by Created, highest first");
    expect(within(f).getByRole("button", { name: "Created Per widget" })).toBeTruthy(); // no value: each widget keeps its own period
    await setRange(user, "2026-03-09", "2026-03-07"); // the second click is before the first: swapped
    await waitFor(() => expect(bodies(api, "recent-leads")).toHaveLength(2));
    expect(bodies(api, "recent-leads")[1]).toEqual({ filters: [{ filterId: "created-filter", value: { from: "2026-03-07", to: "2026-03-09" } }] });
    expect(within(f).getByRole("button", { name: "Created 7 – 9 Mar 2026" })).toBeTruthy();
    expect(await within(f).findByText("Applies to 1 of 1 widgets. Some show only part of the data.")).toBeTruthy();
    await preset(user, "Last 7 days"); // counted from the viewer's day, 26 Mar 2026
    await waitFor(() => expect(bodies(api, "recent-leads")).toHaveLength(3));
    expect(bodies(api, "recent-leads")[2]).toEqual({ filters: [{ filterId: "created-filter", value: { from: "2026-03-20", to: "2026-03-26" } }] });
    expect(within(f).getByRole("button", { name: "Created Last 7 days" })).toBeTruthy();
    await preset(user, "Per widget");
    await waitFor(() => expect(bodies(api, "recent-leads")).toHaveLength(4));
    expect(bodies(api, "recent-leads")[3]).toBeUndefined(); // no filter sent
    await waitFor(() => expect(within(f).queryByText(/Applies to/)).toBeNull());
  });

  describe("a date range replaces the period", () => {
    const dateFilter = () => filter("date_range", "created", "created-filter");
    const dated = (api: ReturnType<typeof fakeApi>, extra: (call: { body?: unknown }) => object) => {
      serve(api);
      api.on("POST", run("created-filter"), created());
      api.on("POST", run("leads-total"), (call) => {
        const filters = (call.body as { filters?: unknown[] } | undefined)?.filters ?? [];
        return { body: { ...RUN["leads-total"]!, ...(filters.length > 0 && extra(call)) } };
      });
    };
    it("a KPI shows the measure over the range and compares with the previous period of the same length; without a previous value it says No comparison", async () => {
      const api = fakeApi();
      dated(api, () => ({ dashboardFilters: { applied: [{ filterId: "created-filter", field: "created_at", text: "x", period: { field: "created_at", from: "2026-03-01", to: "2026-03-31" } }], skipped: [] }, comparison: { previous: { from: "2026-01-29", to: "2026-02-28", value: 20 } } }));
      const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), dateFilter()] as Dashboard["widgets"]), now: () => Date.parse("2026-03-26T10:00:00") });
      await screen.findByRole("group", { name: "Filters" });
      await within(section("Leads")).findByText("30");
      expect(section("Leads").querySelector(".pl-shell__period")).toBeNull(); // no period of its own: no header period
      expect(within(section("Leads")).queryByText("+50.0%")).toBeNull(); // without a range: its buckets, one row, no delta
      await setRange(user, "2026-03-01", "2026-03-31");
      expect(await within(section("Leads")).findByText("+50.0%")).toBeTruthy(); // 30 against 20
    });
    it("no previous value: the card keeps its value and says No comparison", async () => {
      const api = fakeApi();
      dated(api, () => ({ dashboardFilters: { applied: [{ filterId: "created-filter", field: "created_at", text: "x", period: { field: "created_at", from: "2026-03-01", to: "2026-03-31" } }], skipped: [] }, comparison: { previous: { from: "2026-01-29", to: "2026-02-28", value: null } } }));
      const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), dateFilter()] as Dashboard["widgets"]), now: () => Date.parse("2026-03-26T10:00:00") });
      await screen.findByRole("group", { name: "Filters" });
      await within(section("Leads")).findByText("30");
      await setRange(user, "2026-03-01", "2026-03-31");
      expect(await within(section("Leads")).findByText("No comparison")).toBeTruthy();
      expect(within(section("Leads")).getByText("30")).toBeTruthy();
    });
    it("a range that empties a widget is the period outside the data, with the range that ran and the data's bounds", async () => {
      const api = fakeApi();
      dated(api, () => ({
        rows: [], rowCount: 0, dataBounds: { column: "created_at", min: "2026-01-03", max: "2026-03-25" },
        dashboardFilters: { applied: [{ filterId: "created-filter", field: "created_at", text: "x", period: { field: "created_at", from: "2026-03-27", to: "2026-03-31" } }], skipped: [] },
      }));
      const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), dateFilter()] as Dashboard["widgets"]), now: () => Date.parse("2026-03-26T10:00:00") });
      await screen.findByRole("group", { name: "Filters" });
      await within(section("Leads")).findByText("30");
      await setRange(user, "2026-03-27", "2026-03-31"); // after the data: the calendar offers them as outside the data
      expect(await within(section("Leads")).findByText("This period is outside the data")).toBeTruthy();
      expect(within(section("Leads")).getByText("Data covers 3 Jan – 25 Mar 2026.")).toBeTruthy();
      expect(within(section("Leads")).queryByRole("button", { name: "Change period" })).toBeNull(); // the period is the filter's, not the AI's
      expect(within(section("Leads")).queryByRole("button", { name: "Widen to last 90 days" })).toBeNull(); // it would change the stored period, which the filter overrides
      expect(section("Leads").querySelector(".pl-shell__footer")).toBeNull(); // no period action at all
    });
    it("a KPI count whose range lies wholly outside the data is the outside-the-data state, not a 0 and a delta; the same range inside the data is not", async () => {
      const api = fakeApi();
      dated(api, (call) => {
        const v = ((call.body as { filters: { value: { from: string; to: string } }[] }).filters[0]!.value);
        const outside = v.from > "2026-03-25";
        return {
          rows: [{ lead_count: 0 }], rowCount: 1, // a count over no rows is a row of 0
          dataBounds: { column: "created_at", min: "2026-01-03", max: "2026-03-25" },
          dashboardFilters: { applied: [{ filterId: "created-filter", field: "created_at", text: "x", period: { field: "created_at", from: v.from, to: v.to } }], skipped: [] },
          comparison: { previous: { from: "2026-02-20", to: "2026-03-01", value: outside ? 0 : 4 } },
        };
      });
      const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), dateFilter()] as Dashboard["widgets"]), now: () => Date.parse("2026-03-26T10:00:00") });
      await screen.findByRole("group", { name: "Filters" });
      await within(section("Leads")).findByText("30");
      await setRange(user, "2026-03-27", "2026-03-31");
      expect(await within(section("Leads")).findByText("This period is outside the data")).toBeTruthy();
      expect(within(section("Leads")).getByText("Data covers 3 Jan – 25 Mar 2026.")).toBeTruthy();
      expect(section("Leads").querySelector(".pl-shell__footer")).toBeNull(); // no Widen, no Change period
      await setRange(user, "2026-03-02", "2026-03-10"); // inside the data: the card is back with its value and delta
      await waitFor(() => expect(within(section("Leads")).queryByText("This period is outside the data")).toBeNull());
      expect(within(section("Leads")).getByText("0")).toBeTruthy();
    });
    it("the Query tab shows the range that ran as the Period", async () => {
      const api = fakeApi();
      dated(api, () => ({ dashboardFilters: { applied: [{ filterId: "created-filter", field: "created_at", text: "Created is from 1 Mar 2026 to 31 Mar 2026", period: { field: "created_at", from: "2026-03-01", to: "2026-03-31" } }], skipped: [] } }));
      const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), dateFilter()] as Dashboard["widgets"]), now: () => Date.parse("2026-03-26T10:00:00") });
      await screen.findByRole("group", { name: "Filters" });
      await within(section("Leads")).findByText("30");
      await setRange(user, "2026-03-01", "2026-03-31");
      await waitFor(() => expect(api.callsTo("POST", run("leads-total"))).toHaveLength(2));
      expect(await within(section("Leads")).findByText("1 – 31 Mar 2026")).toBeTruthy(); // the widget header period
      await user.click(await within(section("Leads")).findByRole("button", { name: /Show query/ }));
      const panel = await screen.findByRole("complementary", { name: /Leads/ }).catch(() => screen.findByRole("region", { name: /Leads inspector|Leads/ }));
      expect((await within(panel).findAllByText(/1 – 31 Mar 2026/)).length).toBeGreaterThanOrEqual(2); // the inspector's header and the Period row
    });
  });

  it("multiselect: a popover with a draft, Apply sends the values, no no-value option; the values are alphabetical", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), optionsResult("stage", ["won", "new", null, "Lost"]));
    const f = filter("multiselect", "stage", "stage-filter", ["leads-by-stage"]);
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), f] as Dashboard["widgets"]) });
    await user.click(await screen.findByRole("button", { name: "Stages All" }));
    const g = await screen.findByRole("dialog", { name: "Stages" });
    expect(within(g).queryByRole("checkbox", { name: "(No stages)" })).toBeNull();
    expect(within(g).getAllByRole("checkbox").map((c) => c.textContent)).toEqual(["Select all", "Lost", "new", "won"]);
    await user.click(within(g).getByRole("checkbox", { name: "won" }));
    await user.click(within(g).getByRole("checkbox", { name: "new" }));
    await new Promise((r) => setTimeout(r, 450));
    expect(bodies(api, "leads-by-stage")).toHaveLength(1); // a draft: nothing is sent before Apply
    await user.click(within(g).getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(bodies(api, "leads-by-stage")).toHaveLength(2));
    expect(bodies(api, "leads-by-stage")[1]).toEqual({ filters: [{ filterId: "stage-filter", value: ["new", "won"] }] });
  });

  it("a list the run says is truncated says so: Showing first 50 values, A–Z; none when it is not", async () => {
    const names = (n: number, withNull = false) => [...Array.from({ length: n }, (_, i) => `name ${String(i).padStart(3, "0")}`), ...(withNull ? [null] : [])];
    const cut = async (rows: unknown[], extra: object) => {
      const api = fakeApi();
      serve(api);
      api.on("POST", run("stage-filter"), { body: { ...optionsResult("stage", rows).body, ...extra } });
      const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), stageFilter()] as Dashboard["widgets"]) });
      await user.click(await within(await screen.findByRole("group", { name: "Filters" })).findByRole("combobox", { name: "Stage" }));
      return user;
    };
    await cut(names(50), { truncated: true });
    expect(screen.getByText("Showing first 50 values, A–Z")).toBeTruthy();
    expect(screen.getAllByRole("option")).toHaveLength(51); // All and the 50 values, not the note
    expect(document.querySelector(".pl-filter-note")!.className).toContain("pl-t-caption");
    cleanup();
    await cut(names(50), { truncated: false }); // exactly 50 values: not cut
    expect(document.querySelector(".pl-filter-note")).toBeNull();
    cleanup();
    await cut(names(49, true), { truncated: false }); // 49 values and the empty one: not cut, the empty value is last
    expect(screen.getAllByRole("option").at(-1)!.textContent).toBe("(No stage)");
    expect(document.querySelector(".pl-filter-note")).toBeNull();
    cleanup();
    await cut(names(1234), { truncated: true }); // the number is of the values listed
    expect(screen.getByText("Showing first 1,234 values, A–Z")).toBeTruthy();
  });

  it("a multiselect cut at its limit has the note above the footer", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), { body: { ...optionsResult("stage", Array.from({ length: 50 }, (_, i) => `v${i}`)).body, truncated: true } });
    const f = filter("multiselect", "stage", "stage-filter", ["leads-by-stage"]);
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), f] as Dashboard["widgets"]) });
    await user.click(await screen.findByRole("button", { name: "Stages All" }));
    expect(await screen.findByText("Showing first 50 values, A–Z")).toBeTruthy();
  });

  it("the filters are in the bar, not cards; Reset clears every choice; the pencil opens the inspector", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), optionsResult("stage", ["won", "new"]));
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), stageFilter()] as Dashboard["widgets"]) });
    const f = await screen.findByRole("group", { name: "Filters" });
    expect(screen.queryByRole("region", { name: "Stage" })).toBeNull();
    const reset = within(f).getByRole("button", { name: "Reset" });
    expect((reset as HTMLButtonElement).disabled).toBe(true);
    await choose(user, await within(f).findByRole("combobox", { name: "Stage" }), "won");
    expect((reset as HTMLButtonElement).disabled).toBe(false);
    await waitFor(() => expect(bodies(api, "leads-total")).toHaveLength(2));
    await user.click(reset);
    expect((await within(f).findByRole("combobox", { name: "Stage" })).textContent).toContain("All");
    expect((reset as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(bodies(api, "leads-total")).toHaveLength(3));
    expect(bodies(api, "leads-total")[2]).toBeUndefined();
    await user.click(within(f).getByRole("button", { name: "Edit Stage" }));
    expect(await screen.findByRole("tab", { name: /Edit/ })).toBeTruthy();
  });

  it("a filter with no values says so and is disabled; the grid closes the row only the filter covered", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), optionsResult("stage", []));
    renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), stageFilter()] as Dashboard["widgets"]) });
    const t = await screen.findByRole("combobox", { name: "Stage No values" });
    expect((t as HTMLButtonElement).disabled).toBe(true);
  });

  it("the grid closes a row only a filter covered, and keeps a row it shares with a card", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), optionsResult("stage", ["won"]));
    const card = (id: string, row: number) => ({ ...clone(D.widgets[0]!), id, props: { title: id }, layout: { col: 0, row, w: 3, h: 1 } });
    const alone = { ...stageFilter(), layout: { col: 0, row: 1, w: 3, h: 1 } };
    const beside = { ...stageFilter("beside-filter"), layout: { col: 3, row: 2, w: 3, h: 1 } };
    renderCanvas(api, { dashboard: withWidgets([card("A", 0), alone, card("B", 2), beside, card("C", 3)] as Dashboard["widgets"]) });
    await screen.findByRole("group", { name: "Filters" });
    // rows follow one another: the row only a filter covered draws nothing, the row a filter shares with B is B's row
    const order = [...document.querySelectorAll(".canvas-grid > .widget")].map((e) => e.getAttribute("aria-label"));
    expect(order).toEqual(["A", "B", "C"]);
    expect(document.querySelectorAll(".canvas-grid > .canvas-break, .canvas-grid > .canvas-gutter--h").length).toBe(order.length);
  });

  it("the grid closes an old gap that no Filter made, and the stored row stays", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), optionsResult("stage", ["won"]));
    const card = (id: string, row: number) => ({ ...clone(D.widgets[0]!), id, props: { title: id }, layout: { col: 0, row, w: 3, h: 1 } });
    const dashboard = withWidgets([card("A", 0), card("B", 4), stageFilter()] as Dashboard["widgets"]);
    renderCanvas(api, { dashboard });
    await screen.findByRole("group", { name: "Filters" });
    expect([...document.querySelectorAll(".canvas-grid > *")].map((e) => (e.classList.contains("widget") ? e.getAttribute("aria-label") : "|"))).toEqual(["A", "|", "B", "|"]);
    expect(dashboard.widgets.find((w) => w.id === "B")!.layout.row).toBe(4);
  });

  it("a filter re-run that the person cancels shows Query cancelled, never the old rows", async () => {
    const api = fakeApi();
    serve(api);
    api.on("POST", run("stage-filter"), optionsResult("stage", ["won"]));
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), stageFilter()] as Dashboard["widgets"]) });
    const select = await within(await screen.findByRole("group", { name: "Filters" })).findByRole("combobox", { name: "Stage" });
    await within(section("Leads")).findByText("30");
    api.on("POST", run("leads-total"), never);
    await choose(user, select, "won");
    await within(section("Leads")).findByRole("button", { name: "Cancel query" }).then(async (b) => user.click(b));
    expect(await within(section("Leads")).findByText("Query cancelled")).toBeTruthy();
    expect(within(section("Leads")).queryByText("30")).toBeNull();
  });
});
