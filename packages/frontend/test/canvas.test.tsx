import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { D, fakeApi, never } from "./helpers.js";
import { answerAll, LEADS, ok, renderCanvas, RUN, STAGES, viewport } from "./canvas-helpers.js";

const section = (name: string) => screen.getByRole("region", { name });
const run = (id: string) => `/api/v1/dashboards/d1/widgets/${id}/run`;
const realMedia = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = realMedia;
  vi.useRealTimers();
});

const withWidgets = (widgets: Dashboard["widgets"]): Dashboard => ({ ...D, widgets });
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe("grid placement", () => {
  it("wide", async () => {
    const api = fakeApi();
    answerAll(api);
    renderCanvas(api);
    const s = section("Leads per month");
    expect(s.style.gridColumn).toBe("4 / span 9");
    expect(s.style.gridRow).toBe("1 / span 4");
    const order = screen.getAllByRole("region").map((r) => r.getAttribute("aria-label") ?? r.querySelector("h2")?.textContent);
    expect(order).toEqual(["Leads", "Leads per month", "Leads by stage", "Recent leads"]);
    await within(section("Leads")).findByText("30");
  });

  it("tablet and phone", async () => {
    const api = fakeApi();
    answerAll(api);
    viewport(800);
    const a = renderCanvas(api);
    expect(section("Leads per month").style.gridColumn).toBe("span 5");
    expect(section("Leads").style.gridColumn).toBe("span 2");
    a.unmount();
    viewport(400);
    renderCanvas(api);
    for (const r of screen.getAllByRole("region")) expect(r.style.gridColumn).toBe("span 1");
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
    const { user } = renderCanvas(api);
    const s = section("Leads");
    const alert = await within(s).findByRole("alert");
    expect(alert.textContent).toContain("The query took too long.");
    expect(alert.textContent).toContain("E_QUERY_TIMEOUT");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    await user.click(within(s).getByRole("button", { name: "Retry" }));
    expect(await within(s).findByText("30")).toBeTruthy();
    expect(within(s).queryByRole("alert")).toBeNull();
  });

  it.each([
    ["source_unreachable", "The data source could not be reached.", "E_SOURCE_UNREACHABLE"],
    ["query_rejected", "This query can't be run on the source as it is. Try editing the widget.", "E_QUERY_REJECTED"],
    ["whatever", "This widget could not load.", "E_UNKNOWN"],
  ])("error code %s", async (code, text, shown) => {
    const api = fakeApi();
    answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
    api.on("POST", run("leads-total"), { status: 500, body: { error: code } });
    renderCanvas(api);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(text);
    expect(alert.textContent).toContain(shown);
    // an unknown code is never printed as given
    expect(alert.textContent).not.toContain("whatever");
  });

  it("an error never shows raw text, only a code and a sentence", async () => {
    const api = fakeApi();
    answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
    api.on("POST", run("leads-total"), { status: 500, body: { error: "relation crm.secret does not exist: SELECT *", message: "boom secret" } });
    renderCanvas(api);
    const alert = await within(section("Leads")).findByRole("alert");
    expect(alert.querySelector(".pl-state__code")?.textContent).toBe("E_UNKNOWN");
    expect(section("Leads").textContent).not.toContain("secret");
  });

  it("a 429 shows the rate-limit code", async () => {
    const api = fakeApi();
    answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
    api.on("POST", run("leads-total"), { status: 429, body: { error: "whatever" } });
    renderCanvas(api);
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
    expect(s.style.gridColumn).toBe("4 / span 9");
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
    expect(within(s).getByText("Cancelled.")).toBeTruthy();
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
    const cue = await within(section("Leads")).findByText(/Low confidence/);
    expect(cue.textContent).toContain("The model was unsure about this widget. Check the query before relying on it.");
    expect(section("Leads").querySelector("[data-state]")?.getAttribute("data-state")).toBe("low_confidence");
    expect(section("Leads per month").querySelector("[data-state]")?.getAttribute("data-state")).not.toBe("low_confidence");
    expect(within(section("Leads per month")).queryByText("Low confidence")).toBeNull();
    await within(section("Leads")).findByText("30");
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
    renderCanvas(api);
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
    await user.click(within(s).getByRole("button", { name: "Show as table" }));
    const table = within(s).getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(7);
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["month", "lead_count"]);
    expect(within(table).getByText("2026-01-01")).toBeTruthy();
    await user.click(within(s).getByRole("button", { name: "Show as chart" }));
    expect(within(s).getByRole("group", { name: "Leads per month: 6 points" })).toBeTruthy();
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

    it("rows, largest first, no note, no table toggle", async () => {
      const api = fakeApi();
      answerAll(api);
      renderCanvas(api);
      const s = section("Leads by stage");
      const items = await within(s).findAllByRole("listitem");
      expect(items.map((i) => i.getAttribute("aria-label"))).toEqual(["lost, 20", "won, 15", "qualified, 10", "new, 5"]);
      expect(within(s).queryByRole("button", { name: "Show as table" })).toBeNull();
      expect(within(s).queryByText(/categories/)).toBeNull();
    });

    it("folds, shows all and goes back", async () => {
      const api = fakeApi();
      answerAll(api);
      api.on("POST", run("leads-by-stage"), { body: manyStages(16) });
      const { user } = renderCanvas(api, { dashboard: withProps({ summable: true, top: 7 }) });
      const s = section("Leads by stage");
      expect(await within(s).findByText("Top 7 of 16 categories; the rest summed as Other")).toBeTruthy();
      const items = within(s).getAllByRole("listitem");
      expect(items).toHaveLength(8);
      expect(items[7]?.getAttribute("aria-label")).toBe("Other · 9 categories, 45");
      await user.click(within(s).getByRole("button", { name: "Show all" }));
      // the same widget is now a table of every fetched row; the bars and their note are gone
      expect(within(s).getByText("All 16 rows")).toBeTruthy();
      expect(within(s).queryByText(/Top 7 of 16/)).toBeNull();
      expect(within(s).queryAllByRole("listitem")).toHaveLength(0);
      expect(within(s).getAllByRole("row")).toHaveLength(17); // the header and 16 rows
      await user.click(within(s).getByRole("button", { name: "Show as chart" }));
      expect(within(s).getByText("Top 7 of 16 categories; the rest summed as Other")).toBeTruthy();
      expect(within(s).getAllByRole("listitem")).toHaveLength(8);
    });

    it("the switch to a table sends nothing and is lost on reload", async () => {
      const api = fakeApi();
      answerAll(api);
      api.on("POST", run("leads-by-stage"), { body: manyStages(16) });
      const first = renderCanvas(api, { dashboard: withProps({ summable: true, top: 7 }) });
      const s = section("Leads by stage");
      await within(s).findByText("Top 7 of 16 categories; the rest summed as Other");
      const before = api.calls.length;
      await first.user.click(within(s).getByRole("button", { name: "Show all" }));
      expect(api.calls.length).toBe(before);
      first.unmount();
      renderCanvas(api, { dashboard: withProps({ summable: true, top: 7 }) });
      expect(await within(section("Leads by stage")).findByText("Top 7 of 16 categories; the rest summed as Other")).toBeTruthy();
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
      await within(s).findByText("25 of 25 rows · sorted by Created, highest first");
      expect(within(s).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Name", "Stage", "Created"]);
      expect(within(s).getByRole("columnheader", { name: "Created" }).getAttribute("aria-sort")).toBe("descending");
      expect(within(s).queryByRole("button", { name: "Next page" })).toBeNull();
      const before = api.calls.length;
      await user.click(within(s).getByRole("button", { name: "Name" }));
      expect(within(s).getByRole("columnheader", { name: "Name" }).getAttribute("aria-sort")).toBe("descending");
      expect(names(s)[0]).toBe("Lead 9");
      expect(within(s).getByText("25 of 25 rows · sorted by Name, highest first")).toBeTruthy();
      await user.click(within(s).getByRole("button", { name: "Name" }));
      expect(within(s).getByRole("columnheader", { name: "Name" }).getAttribute("aria-sort")).toBe("ascending");
      expect(names(s)[0]).toBe("Lead 1");
      expect(within(s).getByText("25 of 25 rows · sorted by Name, lowest first")).toBeTruthy();
      expect(api.calls.length).toBe(before);
      expect(within(section("Recent leads")).queryByRole("button", { name: "Undo last change" })).toBeNull();
      expect(window.sessionStorage.length).toBe(0);
      expect(window.localStorage.length).toBe(0);
    });

    it("cuts to the rows that fit and Show all shows every row", async () => {
      globalThis.ResizeObserver = class {
        constructor(private cb: (e: { contentRect: { width: number; height: number } }[]) => void) {}
        observe() {
          this.cb([{ contentRect: { width: 800, height: 32 + 8 + 28 + 7 * 32 } }]);
        }
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver;
      const api = fakeApi();
      answerAll(api);
      const { user } = renderCanvas(api);
      const s = section("Recent leads");
      expect(await within(s).findByText("7 of 25 rows · sorted by Created, highest first")).toBeTruthy();
      expect(within(s).getAllByRole("row")).toHaveLength(8);
      await user.click(within(s).getByRole("button", { name: "Show all" }));
      expect(within(s).getAllByRole("row")).toHaveLength(26);
      expect(within(s).getByText("25 of 25 rows · sorted by Created, highest first")).toBeTruthy();
      await user.click(within(s).getByRole("button", { name: "Show fewer" }));
      expect(within(s).getAllByRole("row")).toHaveLength(8);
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
  const filter = (control: string, alias: string, id: string, targets?: string[]) => ({
    id, component: "Filter", props: { label: control === "select" ? "Stage" : "Created", control, ...(targets ? { targets } : {}) },
    query: { source: "crm", table: "leads", measures: [], dimensions: [{ field: alias, alias }], filters: [], orderBy: [], limit: 50 },
    layout: { col: 0, row: 7, w: 3, h: 1 },
  });

  it("select narrows matching targets only", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", run("stage-filter"), { body: { columns: [{ alias: "stage", kind: "dimension", type: "text" }], rows: STAGES.map((s) => ({ stage: s.stage })), rowCount: 4, truncated: false, durationMs: 1, sql: "x", params: [] } });
    const dash = withWidgets([...clone(D.widgets), filter("select", "stage", "stage-filter")] as Dashboard["widgets"]);
    const { user } = renderCanvas(api, { dashboard: dash });
    const f = await screen.findByRole("region", { name: "Stage" });
    const select = await within(f).findByRole("combobox");
    await within(section("Recent leads")).findByText("25 of 25 rows · sorted by Created, highest first");
    expect(await within(f).findByText("Applies to 2 of 4 widgets")).toBeTruthy();
    expect(within(select).getByRole("option", { name: "All" })).toBeTruthy();
    await user.selectOptions(select, "won");
    expect(within(section("Recent leads")).getByText("12 of 12 rows · sorted by Created, highest first")).toBeTruthy();
    expect(within(section("Leads")).getByText("30")).toBeTruthy();
    expect(within(section("Leads by stage")).getAllByRole("listitem")).toHaveLength(1);
    await user.selectOptions(select, "All");
    expect(within(section("Recent leads")).getByText("25 of 25 rows · sorted by Created, highest first")).toBeTruthy();
    expect(within(section("Leads by stage")).getAllByRole("listitem")).toHaveLength(4);
  });

  it("a row with no value: the option reads (No stage); the target rows are narrowed on the client by the same text", async () => {
    const api = fakeApi();
    answerAll(api);
    const rows = [...STAGES.map((s) => ({ stage: s.stage, lead_count: s.lead_count })), { stage: null, lead_count: 11 }];
    api.on("POST", run("leads-by-stage"), { body: { ...RUN["leads-by-stage"]!, rows, rowCount: rows.length } });
    api.on("POST", run("stage-filter"), { body: { columns: [{ alias: "stage", kind: "dimension", type: "text" }], rows: rows.map((r) => ({ stage: r.stage })), rowCount: 5, truncated: false, durationMs: 1, sql: "x", params: [] } });
    const dash = withWidgets([...clone(D.widgets), filter("select", "stage", "stage-filter")] as Dashboard["widgets"]);
    const { user } = renderCanvas(api, { dashboard: dash });
    const f = await screen.findByRole("region", { name: "Stage" });
    const select = await within(f).findByRole("combobox");
    await within(section("Leads by stage")).findByText("(No stage)");
    expect(within(select).getByRole("option", { name: "(No stage)" })).toBeTruthy();
    expect(within(select).queryByRole("option", { name: "null" })).toBeNull();
    await user.selectOptions(select, within(select).getByRole("option", { name: "(No stage)" }));
    const items = within(section("Leads by stage")).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]!.getAttribute("aria-label")).toBe("(No stage), 11");
  });

  it("explicit targets: applies to 1 of 2", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", run("stage-filter"), { body: { columns: [{ alias: "stage", kind: "dimension", type: "text" }], rows: [{ stage: "won" }], rowCount: 1, truncated: false, durationMs: 1, sql: "x", params: [] } });
    renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), filter("select", "stage", "stage-filter", ["leads-by-stage", "leads-total"])] as Dashboard["widgets"]) });
    const f = await screen.findByRole("region", { name: "Stage" });
    expect(await within(f).findByText("Applies to 1 of 2 widgets")).toBeTruthy();
  });

  it("date range is inclusive; truncation is noted", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", run("recent-leads"), { body: { ...RUN["recent-leads"]!, truncated: true } });
    api.on("POST", run("created-filter"), { body: { columns: [{ alias: "created", kind: "dimension", type: "timestamp" }], rows: [], rowCount: 0, truncated: false, durationMs: 1, sql: "x", params: [] } });
    const dash = withWidgets([...clone(D.widgets), filter("date_range", "created", "created-filter", ["recent-leads"])] as Dashboard["widgets"]);
    renderCanvas(api, { dashboard: dash });
    const f = await screen.findByRole("region", { name: "Created" });
    await within(section("Recent leads")).findByText("25 of 25 rows · sorted by Created, highest first");
    fireEvent.change(within(f).getByLabelText("From"), { target: { value: "2026-01-05" } });
    fireEvent.change(within(f).getByLabelText("To"), { target: { value: "2026-01-07" } });
    expect(within(section("Recent leads")).getByText("3 of 3 rows · sorted by Created, highest first")).toBeTruthy();
    expect(within(f).getByText("Some targets show only part of the data.")).toBeTruthy();
    expect(within(f).getByText("Applies to 1 of 1 widgets")).toBeTruthy();
    expect(LEADS.filter((r) => r.created >= "2026-01-05" && r.created < "2026-01-08").length).toBe(3);
  });

  it("multiselect is a labelled group", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("POST", run("stage-filter"), { body: { columns: [{ alias: "stage", kind: "dimension", type: "text" }], rows: [{ stage: "won" }, { stage: "new" }], rowCount: 2, truncated: false, durationMs: 1, sql: "x", params: [] } });
    const f = filter("multiselect", "stage", "stage-filter", ["leads-by-stage"]);
    (f.props as { label: string }).label = "Stages";
    const { user } = renderCanvas(api, { dashboard: withWidgets([...clone(D.widgets), f] as Dashboard["widgets"]) });
    const g = await screen.findByRole("group", { name: "Stages" });
    await user.click(await within(g).findByRole("checkbox", { name: "won" }));
    expect(within(section("Leads by stage")).getAllByRole("listitem")).toHaveLength(1);
  });
});
