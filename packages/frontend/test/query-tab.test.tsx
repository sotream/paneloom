import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { D, fakeApi } from "./helpers.js";
import { answerAll, renderCanvas, RUN, viewport } from "./canvas-helpers.js";

const real = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = real;
  vi.restoreAllMocks();
});

const run = (id: string) => `/api/v1/dashboards/d1/widgets/${id}/run`;
const copy = "/api/v1/dashboards/d1/widgets/leads-total/copy";
const TEXTS = { forAi: "FOR AI TEXT", sql: "SQL TEXT" };

const NEUTRAL = "Direction unclear: a rise is not marked as good or bad";
/** The lines of the Assumptions list. */
const lines = (panel: HTMLElement) => within(within(panel).getByRole("region", { name: "Choices" })).queryAllByRole("listitem").map((li) => li.querySelector("span")!.textContent);

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const Dn: Dashboard = clone(D);
(Dn.widgets[0] as { assumptions?: string[] }).assumptions = ["Latest month is Nov 2026", "Excludes trial accounts"];

function setup(o: { dashboard?: Dashboard; role?: "viewer" | "editor"; onAsk?: (widgetId: string, text: string) => void; answer?: (api: ReturnType<typeof fakeApi>) => void } = {}) {
  const api = fakeApi();
  answerAll(api);
  api.on("POST", copy, { body: TEXTS });
  api.on("GET", "/api/v1/sources", { body: { sources: [{ id: "s1", key: "crm", name: "CRM", type: "postgres", createdAt: "x" }] } });
  o.answer?.(api);
  const r = renderCanvas(api, { dashboard: o.dashboard ?? D, ...(o.role && { role: o.role }), ...(o.onAsk && { onAsk: o.onAsk }) });
  return { api, ...r };
}
async function open(user: ReturnType<typeof setup>["user"]) {
  await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
  await user.click(screen.getByRole("button", { name: "Show query for Leads" }));
  return screen.getByRole("complementary", { name: "Leads" });
}

describe("the Query tab", () => {
  it("shows details, the SQL as run, parameters and the read-only note", async () => {
    const { user } = setup({ answer: (a) => a.on("POST", run("leads-total"), { body: { ...RUN["leads-total"]!, params: ["2026-01-01", 20] } }) });
    const panel = await open(user);
    expect(await within(panel).findByText("CRM · PostgreSQL")).toBeTruthy();
    expect(within(panel).getByText("No date limit")).toBeTruthy();
    expect(within(panel).getByText("None")).toBeTruthy();
    expect(within(panel).getByText("1 row")).toBeTruthy();
    expect(within(panel).getByText("SELECT count(*) AS lead_count FROM crm.leads")).toBeTruthy();
    expect(within(panel).getAllByRole("listitem").map((l) => l.textContent)).toContain("$12026-01-01");
    expect(within(panel).getByText("Read-only. Paneloom runs SELECT queries only, and query results are never sent to the model.")).toBeTruthy();
    expect(panel.textContent).not.toContain("30 rows");
  });

  it("Copy for AI and Copy SQL fetch on click and write the two texts", async () => {
    const { user, api } = setup();
    const panel = await open(user);
    const spy = vi.spyOn(navigator.clipboard, "writeText");
    expect(api.callsTo("POST", copy)).toHaveLength(0);
    await user.click(within(panel).getByRole("button", { name: /Copy for AI/ }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith("FOR AI TEXT"));
    await user.click(within(panel).getByRole("button", { name: /Copy SQL/ }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith("SQL TEXT"));
    await waitFor(() => expect(api.callsTo("POST", copy)).toHaveLength(2));
    expect(await within(panel).findAllByText("Copied")).toHaveLength(2);
  });

  it("Copy SQL is a ghost s button with the copy icon; Copy for AI keeps its border", async () => {
    const { user } = setup();
    const panel = await open(user);
    const sql = within(panel).getByRole("button", { name: /Copy SQL/ });
    expect(sql.className).toContain("pl-button--ghost");
    expect(sql.className).toContain("pl-button--s");
    expect(sql.querySelector("svg")).toBeTruthy();
    expect(within(panel).getByRole("button", { name: /Copy for AI/ }).className).toContain("pl-button--secondary");
  });

  it("the SQL is a focusable, named scroll region", async () => {
    const { user } = setup();
    const panel = await open(user);
    const region = within(panel).getByRole("region", { name: "Query text" });
    expect(region.tagName).toBe("PRE");
    expect(region.getAttribute("tabindex")).toBe("0");
    region.focus();
    expect(document.activeElement).toBe(region);
  });

  it("a dashboard filter: its own row, and Copy carries the chosen filters", async () => {
    const filterWidget = { id: "stage-filter", component: "Filter", props: { label: "Stage", control: "select" }, query: { source: "crm", table: "leads", measures: [], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 }, layout: { col: 0, row: 7, w: 3, h: 1 } };
    const dash = { ...clone(D), widgets: [...clone(D.widgets), filterWidget] } as Dashboard;
    const { user, api } = setup({
      dashboard: dash,
      answer: (a) => {
        a.on("POST", run("stage-filter"), { body: { columns: [{ alias: "stage", kind: "dimension", type: "text" }], rows: [{ stage: "won" }], rowCount: 1, truncated: false, durationMs: 1, sql: "x", params: [] } });
        a.on("POST", run("leads-total"), (call) =>
          (call.body as { filters?: unknown[] } | undefined)?.filters
            ? { body: { ...RUN["leads-total"]!, dashboardFilters: { applied: [{ filterId: "stage-filter", field: "stage", text: "Stage is won" }], skipped: [] } } }
            : { body: RUN["leads-total"]! },
        );
      },
    });
    await user.click(await within(await screen.findByRole("group", { name: "Filters" })).findByRole("combobox", { name: "Stage" }));
    await user.click(await screen.findByRole("option", { name: "won" }));
    await waitFor(() => expect(api.callsTo("POST", run("leads-total"))).toHaveLength(2));
    const panel = await open(user);
    expect(await within(panel).findByText("Stage is won")).toBeTruthy();
    expect(within(panel).getByText("Dashboard filter")).toBeTruthy();
    expect(within(panel).getByText("Filters").nextElementSibling?.textContent).toBe("None"); // the widget's own filters only
    vi.spyOn(navigator.clipboard, "writeText");
    await user.click(within(panel).getByRole("button", { name: /Copy for AI/ }));
    await waitFor(() => expect(api.callsTo("POST", copy)).toHaveLength(1));
    expect((await api.waitForCalls("POST", copy, 1))[0]!.body).toEqual({ filters: [{ filterId: "stage-filter", value: "won" }] });
  });

  it("collapses a long SQL to 5 lines and expands it", async () => {
    const sql = Array.from({ length: 7 }, (_, i) => `line ${i + 1}`).join("\n");
    const { user } = setup({ answer: (a) => a.on("POST", run("leads-total"), { body: { ...RUN["leads-total"]!, sql: "SELECT 1", displaySql: sql } }) });
    const panel = await open(user);
    const pre = () => panel.querySelector("pre")!;
    expect(pre().textContent).toBe("line 1\nline 2\nline 3\nline 4\nline 5");
    await user.click(within(panel).getByRole("button", { name: "Show full query · 7 lines" }));
    expect(pre().textContent).toBe(sql);
    await user.click(within(panel).getByRole("button", { name: "Show less" }));
    expect(pre().textContent).toBe("line 1\nline 2\nline 3\nline 4\nline 5");
  });

  it("a KPI card without assumptions shows the generated direction line, with Change for editors that opens the Settings field", async () => {
    const { user } = setup();
    const panel = await open(user);
    expect(lines(panel)).toEqual([NEUTRAL]);
    expect(within(panel).queryByText("Nothing to check here.")).toBeNull();
    const change = within(panel).getByRole("button", { name: `Change: ${NEUTRAL}` });
    expect(change.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    await user.click(change);
    const edit = screen.getByRole("complementary", { name: "Leads" });
    expect(within(edit).getByRole("tab", { name: "Edit", selected: true })).toBeTruthy();
    const radio = within(edit).getByRole("radio", { name: "Neutral" });
    expect(document.activeElement).toBe(radio);
  });

  it("a stored direction sentence is hidden, other notes stay, and the line follows polarity", async () => {
    const d = clone(D);
    (d.widgets[0] as { assumptions?: string[] }).assumptions = ["Counts all leads.", "Direction unclear: a rise is not marked as good or bad."];
    (d.widgets[0]!.props as { polarity?: string }).polarity = "higher_is_better";
    const { user } = setup({ dashboard: d });
    const panel = await open(user);
    expect(lines(panel)).toEqual(["Counts all leads.", "Higher is better"]);
    expect(within(panel).getAllByRole("button", { name: /^Change:/ })).toHaveLength(2); // the stored note and the generated line
  });

  it("a widget without assumptions and without a direction shows the empty sentence", async () => {
    const { user } = setup();
    await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
    await user.click(screen.getByRole("button", { name: "Show query for Leads per month" }));
    const panel = screen.getByRole("complementary", { name: "Leads per month" });
    expect(within(panel).getByText("What AI decided and what you set. Check these first.")).toBeTruthy();
    expect(within(panel).getByText("Nothing to check here.")).toBeTruthy();
  });

  it("Change on an assumption puts the sentence in the Ask AI box, scoped to the widget; the inspector stays on Query", async () => {
    const asked: unknown[][] = [];
    const { user } = setup({ dashboard: Dn, onAsk: (...a) => asked.push(a) });
    const panel = await open(user);
    await user.click(within(panel).getByRole("button", { name: "Change: Excludes trial accounts" }));
    expect(asked).toEqual([["leads-total", 'Change this: "Excludes trial accounts". Instead: ']]);
    expect(screen.getByRole("tab", { name: "Query", selected: true })).toBeTruthy();
    expect(screen.queryByLabelText("What should change?")).toBeNull();
  });

  it("without a run result the SQL and parameters say so, while details and Copy for AI work", async () => {
    const { user, api } = setup({ answer: (a) => a.on("POST", run("leads-total"), { status: 500, body: { error: "x" } }) });
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Show query for Leads" }));
    const panel = screen.getByRole("complementary", { name: "Leads" });
    expect(within(panel).getAllByText("Run the widget to see its SQL.")).toHaveLength(2);
    expect(within(panel).getByText("Aggregation")).toBeTruthy();
    const spy = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(within(panel).getByRole("button", { name: /Copy for AI/ }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith("FOR AI TEXT"));
    await waitFor(() => expect(api.callsTo("POST", copy)).toHaveLength(1));
  });

  it("a viewer has no Change, no direction select, and still copies", async () => {
    const { user } = setup({ dashboard: Dn, role: "viewer" });
    const panel = await open(user);
    expect(within(panel).queryByRole("button", { name: /^Change/ })).toBeNull();
    expect(within(panel).queryByLabelText("Change direction")).toBeNull();
    expect(lines(panel)).toEqual(["Latest month is Nov 2026", "Excludes trial accounts", NEUTRAL]);
    const spy = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(within(panel).getByRole("button", { name: /Copy for AI/ }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith("FOR AI TEXT"));
  });
});

describe("the Query tab, more", () => {
  it("a copy that cannot be fetched says so, not that the clipboard failed", async () => {
    const { user } = setup({ answer: (a) => a.on("POST", copy, { status: 500, body: { error: "x" } }) });
    const panel = await open(user);
    await user.click(within(panel).getByRole("button", { name: /Copy for AI/ }));
    expect(await within(panel).findByText("Could not get the text. Try again.")).toBeTruthy();
    expect(within(panel).queryByText("Copied")).toBeNull();
  });

  it("only a KPI card has a direction", async () => {
    const { user } = setup();
    await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
    await user.click(screen.getByRole("button", { name: "Show query for Leads per month" }));
    const panel = screen.getByRole("complementary", { name: "Leads per month" });
    expect(lines(panel)).toEqual([]);
    expect(within(panel).getByText("Nothing to check here.")).toBeTruthy();
  });

  it("shows the display SQL; an older server without it shows sql as it was", async () => {
    const { user } = setup({ answer: (a) => a.on("POST", run("leads-total"), { body: { ...RUN["leads-total"]!, sql: "SELECT a FROM t", displaySql: "SELECT\n  a\nFROM t" } }) });
    const panel = await open(user);
    expect(panel.querySelector("pre")!.textContent).toBe("SELECT\n  a\nFROM t");
  });

  it("a one-line SQL is not collapsed; object parameters and a truncated result read plainly", async () => {
    const { user } = setup({
      answer: (a) => a.on("POST", run("leads-total"), { body: { ...RUN["leads-total"]!, params: [{ a: 1 }], truncated: true, rowCount: 5 } }),
    });
    const panel = await open(user);
    expect(within(panel).queryByRole("button", { name: /Show full query/ })).toBeNull();
    expect(within(panel).getByText('{"a":1}')).toBeTruthy();
    expect(within(panel).getByText("5 rows · first 5 rows only")).toBeTruthy();
  });
});
