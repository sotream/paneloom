import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { compareRows, matchLine, searchRow, searchWords, sourceChoices, type SearchRow } from "../src/dashboard-search.js";
import { dashboardsHash, parseHash } from "../src/router.js";
import { fakeApi, renderApp, SRC } from "./helpers.js";

const row = (id: string, title: string, layout: SearchRow["layout"] = [], over: Partial<SearchRow> = {}): SearchRow => ({ id, title, updatedAt: "2026-10-01T10:00:00.000Z", sourceId: "s1", layout, ...over });

describe("search rules", () => {
  const sales = row("d1", "Sales overview", [{ type: "KpiCard", title: "Revenue" }, { type: "KpiCard", title: "Orders" }, { type: "LineChart", title: "Margin" }]);
  it("splits words, ignores case and an empty text, does not fold accents", () => {
    expect(searchWords("  Shop   KPI ")).toEqual(["shop", "kpi"]);
    expect(searchWords("   ")).toEqual([]);
    expect(searchRow(row("a", "Café"), "S", searchWords("cafe")).ok).toBe(false);
  });
  it("needs every word, each in the name, the source, a widget title or a widget type", () => {
    expect(searchRow(sales, "Shop DB", searchWords("shop kpi")).ok).toBe(true);
    expect(searchRow(sales, "Shop DB", searchWords("shop kpi cats")).ok).toBe(false);
    expect(searchRow(sales, "Shop DB", searchWords("line chart")).ok).toBe(true);
    expect(searchRow(sales, "Shop DB", searchWords("table")).ok).toBe(false);
  });
  it("builds the match line from the words the name and source did not match", () => {
    expect(matchLine(searchRow(sales, "Shop DB", searchWords("kpi")).widgets)).toBe("KPI: Revenue, Orders");
    expect(matchLine(searchRow(row("d", "Sales", [{ type: "KpiCard", title: "Revenue" }, { type: "LineChart", title: "Revenue by month" }]), "S", searchWords("revenue")).widgets)).toBe("KPI: Revenue · Line chart: Revenue by month");
    // the name matched on its own: no line, though a widget has the word too
    expect(searchRow(row("d", "Sales overview", [{ type: "BarChart", title: "Sales by region" }]), "S", searchWords("sales")).widgets).toEqual([]);
    expect(matchLine([{ type: "Filter" }])).toBe("Filter");
    // #878: only the widgets with a name are listed; with none named, the type alone
    expect(matchLine([{ type: "KpiCard" }, { type: "KpiCard", title: "Orders" }])).toBe("KPI: Orders");
    expect(matchLine([{ type: "KpiCard" }, { type: "KpiCard" }, { type: "LineChart", title: "Margin" }])).toBe("KPI · Line chart: Margin");
  });
  it("sorts by update or by name, numbers in order, ties by the other key", () => {
    const rs = [row("1", "beta", [], { updatedAt: "2026-10-01T10:00:00.000Z" }), row("2", "Alpha", [], { updatedAt: "2026-10-02T10:00:00.000Z" }), row("3", "alpha 2", [], { updatedAt: "2026-10-03T10:00:00.000Z" }), row("4", "alpha 10", [], { updatedAt: "2026-10-04T10:00:00.000Z" })];
    expect([...rs].sort(compareRows("name")).map((r) => r.title)).toEqual(["Alpha", "alpha 2", "alpha 10", "beta"]);
    expect([...rs].sort(compareRows("updated")).map((r) => r.id)).toEqual(["4", "3", "2", "1"]);
  });
  it("lists the sources that have a dashboard A to Z, then Other sources", () => {
    const names = new Map([["s1", "Shop DB"], ["s2", "Sales CRM"], ["s3", "Unused"]]);
    const rs = [row("1", "a"), row("2", "b", [], { sourceId: "s2" }), row("3", "c", [], { sourceId: "x1" }), row("4", "d", [], { sourceId: "x2" })];
    expect(sourceChoices(rs, names).map((c) => c.label)).toEqual(["Sales CRM", "Shop DB", "Other sources"]);
  });
});

describe("the address", () => {
  it("keeps the query only for Dashboards and leaves defaults out", () => {
    expect(parseHash("#/dashboards?q=in%20voices&source=s1&sort=name")).toEqual({ name: "dashboards", q: "in voices", source: "s1", sort: "name" });
    expect(parseHash("#/dashboards?sort=other")).toEqual({ name: "dashboards" });
    expect(parseHash("#/sources?q=x")).toEqual({ name: "sources" });
    expect(dashboardsHash({})).toBe("#/dashboards");
    expect(dashboardsHash({ q: "a b", source: "s1", sort: "name" })).toBe("#/dashboards?q=a%20b&source=s1&sort=name");
    expect(dashboardsHash({ q: "", sort: "updated" })).toBe("#/dashboards");
  });
});

const S2 = { ...SRC, id: "s2", key: "shop", name: "Shop DB" };
const D = (id: string, title: string, sourceId: string, day: number, layout: unknown[] = []) => ({ id, sourceId, title, version: 1, updatedAt: `2026-10-0${day}T10:00:00.000Z`, widgetCount: layout.length, layout });
const DS = [
  D("d1", "Sales overview", "s1", 1, [{ x: 0, y: 0, w: 3, h: 2, type: "KpiCard", title: "Revenue" }, { x: 3, y: 0, w: 3, h: 2, type: "KpiCard", title: "Orders" }]),
  D("d2", "Support", "s2", 2, [{ x: 0, y: 0, w: 6, h: 4, type: "LineChart", title: "Tickets" }]),
  D("d3", "Archive", "s2", 3),
];
function setup(dashboards: unknown[] = DS, sources: unknown[] = [SRC, S2]) {
  const api = fakeApi();
  api.on("GET", "/api/v1/dashboards", { body: { dashboards } });
  api.on("GET", "/api/v1/sources", { body: { sources } });
  return api;
}
const titles = () => screen.queryAllByRole("link").filter((a) => a.classList.contains("pl-dcard__link")).map((a) => a.textContent);

describe("the Dashboards toolbar", () => {
  it("shows the search, Source, Sort and the count, and narrows as the person types", async () => {
    const { user } = renderApp(setup(), { hash: "#/dashboards" });
    const box = await screen.findByRole("searchbox", { name: "Search dashboards and widgets" });
    expect(screen.getByRole("status").textContent).toBe("3 dashboards");
    expect(screen.getByRole("status").getAttribute("aria-live")).toBe("polite");
    expect(screen.getByRole("combobox", { name: "Source: All" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Sort: Last updated" })).toBeTruthy();
    expect(titles()).toEqual(["Archive", "Support", "Sales overview"]);
    await user.type(box, "KPI");
    expect(titles()).toEqual(["Sales overview"]);
    expect(screen.getByRole("status").textContent).toBe("1 of 3 dashboards");
    expect(document.querySelector(".pl-dcard__match")?.textContent).toBe("KPI: Revenue, Orders");
    expect(window.location.hash).toBe("#/dashboards?q=KPI");
  });

  it("filters by source and sorts by name; the address carries both", async () => {
    const { user } = renderApp(setup(), { hash: "#/dashboards" });
    await user.click(await screen.findByRole("combobox", { name: "Source: All" }));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["All", "Shop DB", "CRM"].sort((a, b) => (a === "All" ? -1 : b === "All" ? 1 : a.localeCompare(b))));
    await user.click(screen.getByRole("option", { name: "Shop DB" }));
    expect(titles()).toEqual(["Archive", "Support"]);
    expect(screen.getByRole("status").textContent).toBe("2 of 3 dashboards");
    await user.click(screen.getByRole("combobox", { name: "Sort: Last updated" }));
    await user.click(screen.getByRole("option", { name: "Name A–Z" }));
    expect(titles()).toEqual(["Archive", "Support"]);
    expect(window.location.hash).toBe("#/dashboards?source=s2&sort=name");
  });

  it("restores the state from the address and ignores a source that is gone", async () => {
    renderApp(setup(), { hash: "#/dashboards?q=support&source=nope&sort=name" });
    expect(await screen.findByRole("searchbox")).toHaveProperty("value", "support");
    expect(titles()).toEqual(["Support"]);
    expect(screen.getByRole("combobox", { name: "Source: All" })).toBeTruthy();
  });

  it("has no Source trigger with one source and no toolbar with no dashboard", async () => {
    renderApp(setup(DS.filter((d) => d.sourceId === "s1")), { hash: "#/dashboards" });
    await screen.findByRole("searchbox");
    expect(screen.queryByRole("combobox", { name: /^Source/ })).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("1 dashboard");
  });
  it("draws no toolbar with no dashboard", async () => {
    renderApp(setup([]), { hash: "#/dashboards" });
    await screen.findByRole("heading", { name: /Build your first dashboard/ });
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("says nothing matches, keeps the toolbar and clears the search with the focus in the field", async () => {
    const { user } = renderApp(setup(), { hash: "#/dashboards" });
    const box = await screen.findByRole("searchbox");
    await user.type(box, "invoices");
    expect(screen.getByRole("heading", { name: "No dashboards found" })).toBeTruthy();
    expect(screen.getByText("Nothing matches “invoices”. Try another word or a widget name.")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("0 of 3 dashboards");
    expect(document.querySelector(".pl-empty .pl-illustration")).toBeNull();
    // the field has its own "Clear search" button too: this is the empty state's
    await user.click(within(document.querySelector<HTMLElement>(".pl-empty")!).getByRole("button", { name: "Clear search" }));
    expect(titles()).toHaveLength(3);
    expect(document.activeElement).toBe(box);
    expect(window.location.hash).toBe("#/dashboards");
  });

  it("names a source with no match, and a search with a source", async () => {
    const { user } = renderApp(setup(), { hash: "#/dashboards?source=s1&q=zzz" });
    expect(await screen.findByRole("button", { name: "Clear search and source" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear search and source" }));
    expect(titles()).toHaveLength(3);
  });

  it("keeps the chosen source after its last dashboard is deleted and says it has none", async () => {
    const api = setup();
    api.on("DELETE", "/api/v1/dashboards/d1", { status: 204 });
    const { user } = renderApp(api, { hash: "#/dashboards?source=s1" });
    expect(titles()).toEqual([]);
    await screen.findByRole("searchbox");
    expect(titles()).toEqual(["Sales overview"]);
    await user.click(screen.getByRole("button", { name: "Actions for Sales overview" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete dashboard" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete dashboard" }));
    expect(await screen.findByRole("heading", { name: "No dashboards found" })).toBeTruthy();
    expect(screen.getByText("This source has no dashboards.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Clear source" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("0 of 2 dashboards");
  });

  it("offers Other sources for a source the person cannot read", async () => {
    const { user } = renderApp(setup([...DS, D("d4", "Hidden", "x9", 4)]), { hash: "#/dashboards" });
    await user.click(await screen.findByRole("combobox", { name: "Source: All" }));
    const opts = screen.getAllByRole("option").map((o) => o.textContent);
    expect(opts.at(-1)).toBe("Other sources");
    await user.click(screen.getByRole("option", { name: "Other sources" }));
    expect(titles()).toEqual(["Hidden"]);
    expect(document.querySelector(".pl-dcard__source")?.textContent).toContain("Another source");
  });

  it("reads every page of the list and shows the error with no partial list when one fails", async () => {
    const many = Array.from({ length: 230 }, (_, i) => D(`m${i}`, `Dash ${i}`, i < 11 ? "s2" : "s1", 1));
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { body: { sources: [SRC, S2] } });
    api.on("GET", "/api/v1/dashboards", (c) => (c.query.get("offset") === "200" ? { body: { dashboards: many.slice(200), next: null } } : { body: { dashboards: many.slice(0, 200), next: 200 } }));
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("230 dashboards"));
    expect(api.callsTo("GET", "/api/v1/dashboards").map((c) => [c.query.get("limit"), c.query.get("offset")])).toEqual([["200", null], ["200", "200"]]);
    await user.type(screen.getByRole("searchbox"), "Dash 229");
    expect(titles()).toEqual(["Dash 229"]);

    const bad = fakeApi();
    bad.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    bad.on("GET", "/api/v1/dashboards", (c) => (c.query.get("offset") === "200" ? { status: 500, body: {} } : { body: { dashboards: many.slice(0, 200), next: 200 } }));
    renderApp(bad, { hash: "#/dashboards" });
    expect(await screen.findByText("The dashboards could not be loaded.")).toBeTruthy();
  });

  it("keeps a renamed card where it is", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "Sales overview", version: 1, updatedAt: DS[0]!.updatedAt, dashboard: { version: 2, title: "Sales overview", widgets: [] } } });
    api.on("PUT", "/api/v1/dashboards/d1", { body: { id: "d1", version: 2, dashboard: { version: 2, title: "Renamed", widgets: [] } } });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for Sales overview" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const input = await screen.findByRole("textbox", { name: "Dashboard title" });
    await user.clear(input);
    await user.type(input, "Renamed{Enter}");
    await waitFor(() => expect(titles()).toEqual(["Archive", "Support", "Renamed"]));
    expect(within(document.querySelector(".pl-card-grid")!).getByRole("link", { name: "Renamed" })).toBeTruthy();
  });
});
