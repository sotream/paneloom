import { render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { allRowsSource, barChartModel, dataTableSource } from "../src/canvas/data-widgets.js";
// the rows of a table, made as the canvas makes them one by one
const materialize = (s: ReturnType<typeof allRowsSource>) => ({ ...s, rows: Array.from({ length: s.rows.length }, (_, i) => s.rows.row(i)) });
const tableOf = (w: Parameters<typeof dataTableSource>[0], r: Parameters<typeof dataTableSource>[1]) => materialize(dataTableSource(w, r).view(null));
import { KpiCard } from "../src/canvas/widgets.js";
import { LineChart } from "../src/canvas/line-chart.js";
import { formatValue } from "../src/charts/format.js";
import type { RunResult } from "../src/types.js";
import { fakeApi, renderApp, SRC } from "./helpers.js";

describe("formatValue with a source currency", () => {
  it("a currency and no unit: Intl currency format with the currency's own digits", () => {
    expect(formatValue(1344500, "currency", { currency: "USD" })).toBe("$1,344,500.00");
    expect(formatValue(1344500, "currency", { currency: "EUR" })).toBe("€1,344,500.00");
    expect(formatValue(1344500, "currency", { currency: "JPY" })).toBe("¥1,344,500");
  });
  it("the widget's unit wins, as before", () => {
    expect(formatValue(1344500, "currency", { currency: "USD", unit: "UAH" })).toBe("UAH 1,344,500");
  });
  it("neither: the plain number, as before", () => {
    expect(formatValue(1344500, "currency")).toBe("1,344,500");
    expect(formatValue(1344500, "currency", { currency: null })).toBe("1,344,500");
  });
  it("decimals set exactly that many digits", () => {
    expect(formatValue(1344500, "currency", { currency: "USD", decimals: 0 })).toBe("$1,344,500");
    expect(formatValue(12.5, "currency", { currency: "USD", decimals: 1 })).toBe("$12.5");
  });
  it("an unknown code falls back to the plain number; a missing value is the dash; number and percent are untouched", () => {
    expect(formatValue(1500, "currency", { currency: "ZZZZ" })).toBe("1,500");
    expect(formatValue(null, "currency", { currency: "USD" })).toBe("–");
    expect(formatValue(1500, "number", { currency: "USD" })).toBe("1,500");
    expect(formatValue(0.25, "percent", { currency: "USD" })).toBe("25%");
  });
});

const run = (over: Partial<RunResult>): RunResult => ({ columns: [], rows: [], rowCount: 0, truncated: false, durationMs: 1, sql: "", params: [], ...over });
const kpi = (props: object): Extract<Widget, { component: "KpiCard" }> =>
  ({ id: "k", component: "KpiCard", props: { title: "Total pipeline", format: "currency", ...props }, query: { source: "s", table: "t", measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 0, w: 4, h: 3 }, confidence: 0.9 }) as never;
const total = (currency?: string | null) => run({ columns: [{ alias: "total", kind: "measure", type: "number" }], rows: [{ total: 1344500 }], rowCount: 1, ...(currency !== undefined && { currency }) });

describe("the widgets use the source's currency", () => {
  it("a KPI card: the currency, the unit overriding it, and the plain number with neither", () => {
    const text = (w: Widget, r: RunResult) => {
      const { container, unmount } = render(<KpiCard widget={w as never} result={r} />);
      const t = container.textContent ?? "";
      unmount();
      return t;
    };
    expect(text(kpi({}), total("USD"))).toContain("$1,344,500");
    expect(text(kpi({}), total("USD"))).not.toContain("$1,344,500.00");
    expect(text(kpi({ unit: "UAH" }), total("USD"))).toContain("UAH 1,344,500");
    expect(text(kpi({}), total(null))).toContain("1,344,500");
    expect(text(kpi({}), total(null))).not.toContain("$");
    expect(text(kpi({}), total())).not.toContain("$");
  });

  it("a bar chart's values", () => {
    const widget = { id: "b", component: "BarChart", props: { yFormat: "currency" }, query: { source: "s", table: "t", measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 10 }, layout: { col: 0, row: 0, w: 6, h: 3 }, confidence: 0.9 } as never;
    const r = run({ columns: [{ alias: "stage", kind: "dimension", type: "text" }, { alias: "total", kind: "measure", type: "number" }], rows: [{ stage: "won", total: 1200.5 }, { stage: "new", total: 890.4 }], rowCount: 2, currency: "EUR" });
    // compact labels, each by its own value; the exact value rides along when shortened
    expect(barChartModel(widget, r).rows.map((x) => x.value)).toEqual(["€1,201", "€890"]);
    expect(barChartModel(widget, r).rows.map((x) => x.exact)).toEqual(["€1,200.50", "€890.40"]);
    expect(barChartModel(widget, { ...r, currency: null }).rows.map((x) => x.value)).toEqual(["1,201", "890"]);
  });

  it("a table's currency columns, not its number columns", () => {
    const widget = { id: "t", component: "DataTable", props: { columns: [{ field: "stage", label: "Stage", type: "text", priority: 1 }, { field: "total", label: "Total", type: "currency", priority: 1 }, { field: "n", label: "N", type: "number", priority: 1 }] }, query: { source: "s", table: "t", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10 }, layout: { col: 0, row: 0, w: 8, h: 4 }, confidence: 0.9 } as never;
    const r = run({ rows: [{ stage: "won", total: 1200.5, n: 1200.5 }], rowCount: 1, currency: "GBP" });
    const m = tableOf(widget, r);
    expect(m.rows[0]).toEqual({ stage: "won", total: "£1,200.50", n: "1,200.5" });
  });

  it("a line chart's axis is compact with the currency code once above it", () => {
    const widget = { id: "l", component: "LineChart", props: { yFormat: "currency" }, query: { source: "s", table: "t", measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field: "created", alias: "month", bucket: "month" }], filters: [], orderBy: [], limit: 12 }, layout: { col: 0, row: 0, w: 6, h: 4 }, confidence: 0.9 } as never;
    const r = run({ columns: [{ alias: "month", kind: "dimension", type: "timestamp" }, { alias: "total", kind: "measure", type: "number" }], rows: [{ month: "2026-01-01T00:00:00.000Z", total: 1000000 }, { month: "2026-02-01T00:00:00.000Z", total: 2000000 }], rowCount: 2, currency: "USD" });
    const { container } = render(<LineChart widget={widget} result={r} />);
    const axis = [...container.querySelectorAll("text.pl-lc__tick")].map((t) => t.textContent).join(" ");
    expect(axis).toContain("1M");
    expect(axis).not.toContain("$");
    expect(container.querySelector(".pl-lc__caption")?.textContent).toBe("USD");
  });
});

const S = "/api/v1/sources";
const ME = (role: string) => ({ body: { ok: true, version: "1", actor: { kind: "user", role, label: "Ada" }, csrf: "csrf-1" } });
function sourcesApi(role = "admin", sources: unknown[] = [SRC]) {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", ME(role));
  api.on("GET", S, { body: { sources } });
  return api;
}

const FIELD = /^Show money values in/;
/** Opens the currency menu, types the query and presses Enter on the first result. */
async function pick(user: ReturnType<typeof renderApp>["user"], scope: HTMLElement, query: string) {
  await user.click(within(scope).getByRole("button", { name: FIELD }));
  await user.type(screen.getByRole("combobox", { name: "Search currencies" }), `${query}{Enter}`);
}
const DASH = (n: number) => ({ body: { dashboards: Array.from({ length: n }, (_, i) => ({ id: `d${i}`, title: `Dash ${i + 1}` })) } });
async function openCurrency(user: ReturnType<typeof renderApp>["user"], name = "CRM") {
  await user.click(await screen.findByRole("button", { name: `Actions for ${name}` }));
  await user.click(screen.getByRole("menuitem", { name: "Currency…" }));
  return screen.getByRole("dialog", { name: `Currency of “${name}”` });
}

describe("the Sources screen", () => {
  it("an admin changes a source's currency from Currency… in the card's menu: the hint follows the choice, one PATCH on Save, and the card's first line shows it", async () => {
    const api = sourcesApi();
    api.on("PATCH", `${S}/s1`, { body: { ...SRC, currency: "EUR" } });
    const { user } = renderApp(api, { hash: "#/sources" });
    const dialog = await openCurrency(user);
    expect(within(dialog).getByRole("button", { name: FIELD }).textContent).toBe("None — show plain numbers");
    expect(within(dialog).getByText("Money values show as plain numbers: 1,240.5")).toBeTruthy();
    await pick(user, dialog, "euro");
    expect(within(dialog).getByRole("button", { name: FIELD }).textContent).toBe("EUR · Euro");
    expect(within(dialog).getByText("Formatting only, nothing is converted. Example: €1,240.50")).toBeTruthy();
    expect(api.callsTo("PATCH", `${S}/s1`)).toHaveLength(0); // nothing is sent until Save
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await api.waitForCalls("PATCH", `${S}/s1`, 1))[0]!.body).toEqual({ currency: "EUR" });
    expect(document.querySelector(".pl-scard__meta")!.textContent).toBe("PostgreSQL · EUR");
  });

  it("choosing None sends null", async () => {
    const api = sourcesApi("admin", [{ ...SRC, currency: "UAH" }]);
    api.on("PATCH", `${S}/s1`, { body: { ...SRC, currency: null } });
    const { user } = renderApp(api, { hash: "#/sources" });
    const dialog = await openCurrency(user);
    expect(within(dialog).getByRole("button", { name: FIELD }).textContent).toBe("UAH · Ukrainian Hryvnia");
    expect(within(dialog).getByText("Formatting only, nothing is converted. Example: UAH 1,240.50")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: FIELD }));
    await user.click(screen.getByRole("option", { name: "None — show plain numbers" }));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.callsTo("PATCH", `${S}/s1`)[0]!.body).toEqual({ currency: null }));
  });

  it("Suggested lists US Dollar, Euro, British Pound in that order (not code order)", async () => {
    const { user } = renderApp(sourcesApi(), { hash: "#/sources" });
    const dialog = await openCurrency(user);
    await user.click(within(dialog).getByRole("button", { name: FIELD }));
    const group = screen.getByRole("group", { name: "Suggested" });
    expect(within(group).getAllByRole("option").map((o) => o.textContent?.split(/[A-Z]{3}/)[0])).toEqual(["US Dollar", "Euro", "British Pound"]);
  });

  it("Save without a change sends nothing and closes", async () => {
    const api = sourcesApi("admin", [{ ...SRC, currency: "EUR" }]);
    const { user } = renderApp(api, { hash: "#/sources" });
    const dialog = await openCurrency(user);
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.callsTo("PATCH", `${S}/s1`)).toHaveLength(0);
  });

  it("a stored code outside the list stays: the trigger shows it, it is a row between HNL and HTG, and Save sends nothing", async () => {
    const api = sourcesApi("admin", [{ ...SRC, currency: "HRK" }]);
    const { user } = renderApp(api, { hash: "#/sources" });
    const dialog = await openCurrency(user);
    expect(within(dialog).getByRole("button", { name: FIELD }).textContent).toBe("HRK · Croatian Kuna");
    await user.click(within(dialog).getByRole("button", { name: FIELD }));
    const rows = screen.getAllByRole("option");
    const at = rows.findIndex((r) => r.textContent?.startsWith("Croatian Kuna"));
    expect(rows[at]!.getAttribute("aria-selected")).toBe("true");
    expect(rows[at - 1]!.textContent).toContain("HNL");
    expect(rows[at + 1]!.textContent).toContain("HTG");
    await user.keyboard("{Escape}");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.callsTo("PATCH", `${S}/s1`)).toHaveLength(0);
  });

  it("the dashboards line: none for 0 (and no request), two names, three names and 'and 2 more' for 5, no names when the list fails", async () => {
    const none = sourcesApi("admin", [{ ...SRC, dashboardCount: 0 }]);
    const a = renderApp(none, { hash: "#/sources" });
    const d0 = await openCurrency(a.user);
    expect(within(d0).queryByText(/Changes how money looks/)).toBeNull();
    expect(none.callsTo("GET", "/api/v1/dashboards")).toHaveLength(0);
    a.unmount();

    const two = sourcesApi("admin", [{ ...SRC, dashboardCount: 2 }]);
    two.on("GET", "/api/v1/dashboards", DASH(2));
    const b = renderApp(two, { hash: "#/sources" });
    const d2 = await openCurrency(b.user);
    expect(await within(d2).findByText("Changes how money looks on 2 dashboards: Dash 1, Dash 2.")).toBeTruthy();
    b.unmount();

    const five = sourcesApi("admin", [{ ...SRC, dashboardCount: 5 }]);
    five.on("GET", "/api/v1/dashboards", DASH(5));
    const c = renderApp(five, { hash: "#/sources" });
    const d5 = await openCurrency(c.user);
    expect(await within(d5).findByText("Changes how money looks on 5 dashboards: Dash 1, Dash 2, Dash 3 and 2 more.")).toBeTruthy();
    c.unmount();

    const bad = sourcesApi("admin", [{ ...SRC, dashboardCount: 2 }]);
    bad.on("GET", "/api/v1/dashboards", { status: 500, body: { error: "x" } });
    const e = renderApp(bad, { hash: "#/sources" });
    const dx = await openCurrency(e.user);
    await waitFor(() => expect(bad.callsTo("GET", "/api/v1/dashboards")).toHaveLength(1));
    expect(within(dx).getByText("Changes how money looks on 2 dashboards.")).toBeTruthy();
    expect(within(dx).queryByRole("alert")).toBeNull();
  });

  it("Cancel sends nothing and leaves the currency as it was", async () => {
    const api = sourcesApi("admin", [{ ...SRC, currency: "EUR" }]);
    const { user } = renderApp(api, { hash: "#/sources" });
    const dialog = await openCurrency(user);
    await pick(user, dialog, "british");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.callsTo("PATCH", `${S}/s1`)).toHaveLength(0);
    expect(document.querySelector(".pl-scard__meta")!.textContent).toBe("PostgreSQL · EUR");
  });

  it("a failed save keeps the old value, says so in the dialog, and the dialog stays open with the chosen value", async () => {
    const api = sourcesApi("admin", [{ ...SRC, currency: "EUR" }]);
    api.on("PATCH", `${S}/s1`, { status: 500, body: { error: "x" } });
    const { user } = renderApp(api, { hash: "#/sources" });
    const dialog = await openCurrency(user);
    await pick(user, dialog, "british");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByText("The currency could not be saved. It is unchanged.")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Currency of “CRM”" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: FIELD }).textContent).toBe("GBP · British Pound");
    expect(document.querySelector(".pl-scard__meta")!.textContent).toBe("PostgreSQL · EUR");
  });

  it("an editor sees the currency in the card's text and has no menu or field", async () => {
    const api = sourcesApi("editor", [{ ...SRC, currency: "EUR" }]);
    renderApp(api, { hash: "#/sources" });
    await screen.findByRole("link", { name: "View data of CRM" });
    expect(document.querySelector(".pl-scard__meta")!.textContent).toBe("PostgreSQL · EUR");
    expect(screen.queryByRole("button", { name: "Actions for CRM" })).toBeNull();
    expect(screen.queryByRole("button", { name: FIELD })).toBeNull();
  });

  it("the connect form has the field on None with its example, and sends the code only when one is chosen", async () => {
    const api = sourcesApi();
    api.on("POST", S, { status: 201, body: { ...SRC, currency: "USD" } });
    const { user } = renderApp(api, { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Add source" }));
    await user.click(screen.getByRole("menuitem", { name: "PostgreSQL" }));
    const dialog = screen.getByRole("dialog", { name: "Connect PostgreSQL" });
    expect(within(dialog).getByText("Money values show as plain numbers: 1,240.5")).toBeTruthy();
    for (const [label, value] of [["Name", "CRM"], ["Host", "db"], ["Database", "crm"], ["User", "r"], ["Password", "pw"]] as const) await user.type(within(dialog).getByLabelText(label), value);
    await pick(user, dialog, "usd");
    await user.click(within(dialog).getByRole("button", { name: "Connect" }));
    await waitFor(() => expect(api.callsTo("POST", S)).toHaveLength(1));
    expect((await api.waitForCalls("POST", S, 1))[0]!.body).toEqual({ name: "CRM", type: "postgres", host: "db", port: 5432, database: "crm", user: "r", password: "pw", currency: "USD" });
  });

  it("the upload form sends the currency as a query parameter", async () => {
    const api = sourcesApi();
    api.on("POST", `${S}/csv`, { status: 201, body: { ...SRC, id: "s2", key: "sales", name: "Sales", type: "csv", currency: "PLN", dataset: { table: "t", rowCount: 1, columns: [] } } });
    const { user } = renderApp(api, { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Add source" }));
    await user.click(screen.getByRole("menuitem", { name: "CSV file" }));
    const dialog = screen.getByRole("dialog", { name: "Upload CSV" });
    await user.upload(within(dialog).getByLabelText("CSV file", { selector: "input" }), new File(["id\n1\n"], "sales.csv", { type: "text/csv" }));
    await pick(user, dialog, "pln");
    await user.click(within(dialog).getByRole("button", { name: "Upload" }));
    await waitFor(() => expect(api.callsTo("POST", `${S}/csv`)).toHaveLength(1));
    expect((await api.waitForCalls("POST", `${S}/csv`, 1))[0]!.query.get("currency")).toBe("PLN");
  });
});

describe("the exact value of a bar", () => {
  it("is not given when the compact text is the full one, whatever the space", () => {
    const widget = { id: "b", component: "BarChart", props: { yFormat: "currency" }, query: { source: "s", table: "t", measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 10 }, layout: { col: 0, row: 0, w: 6, h: 3 }, confidence: 0.9 } as never;
    const r = run({ columns: [{ alias: "stage", kind: "dimension", type: "text" }, { alias: "total", kind: "measure", type: "number" }], rows: [{ stage: "a", total: 890 }], rowCount: 1, currency: "ISK" });
    expect(barChartModel(widget, r).rows[0]?.exact).toBeUndefined();
  });
});
