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
const put = "/api/v1/dashboards/d1";
const TEXTS = { forAi: "FOR AI TEXT", sql: "SQL TEXT" };

const NEUTRAL = "Direction unclear: a rise is not marked as good or bad";
/** The lines of the Assumptions list. */
const lines = (panel: HTMLElement) => within(within(panel).getByRole("region", { name: "Assumptions" })).queryAllByRole("listitem").map((li) => li.querySelector("span")!.textContent);

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const Dn: Dashboard = clone(D);
(Dn.widgets[0] as { assumptions?: string[] }).assumptions = ["Latest month is Nov 2026", "Excludes trial accounts"];

function setup(o: { dashboard?: Dashboard; role?: "viewer" | "editor"; answer?: (api: ReturnType<typeof fakeApi>) => void } = {}) {
  const api = fakeApi();
  answerAll(api);
  api.on("POST", copy, { body: TEXTS });
  api.on("GET", "/api/v1/sources", { body: { sources: [{ id: "s1", key: "crm", name: "CRM", type: "postgres", createdAt: "x" }] } });
  o.answer?.(api);
  const r = renderCanvas(api, { dashboard: o.dashboard ?? D, ...(o.role && { role: o.role }) });
  return { api, ...r };
}
async function open(user: ReturnType<typeof setup>["user"]) {
  await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
  await user.click(screen.getByRole("button", { name: "Show query of Leads" }));
  return screen.getByRole("complementary", { name: "Leads" });
}

describe("the Query tab", () => {
  it("shows details, the SQL as run, parameters and the read-only note", async () => {
    const { user } = setup({ answer: (a) => a.on("POST", run("leads-total"), { body: { ...RUN["leads-total"]!, params: ["2026-01-01", 20] } }) });
    const panel = await open(user);
    expect(await within(panel).findByText("CRM · PostgreSQL")).toBeTruthy();
    expect(within(panel).getByText("All time")).toBeTruthy();
    expect(within(panel).getByText("None")).toBeTruthy();
    expect(within(panel).getByText("1 rows")).toBeTruthy();
    expect(within(panel).getByText("SELECT count(*) AS lead_count FROM crm.leads")).toBeTruthy();
    expect(within(panel).getAllByRole("listitem").map((l) => l.textContent)).toContain("$1: 2026-01-01");
    expect(within(panel).getByText("This query is read-only: it runs on a read-only connection.")).toBeTruthy();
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
    expect(api.callsTo("POST", copy)).toHaveLength(2);
    expect(await within(panel).findAllByText("Copied")).toHaveLength(2);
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

  it("a KPI card without assumptions shows the generated direction line, with no Change on it", async () => {
    const { user } = setup();
    const panel = await open(user);
    expect(lines(panel)).toEqual([NEUTRAL]);
    expect(within(panel).queryByText("The AI left no notes for this widget.")).toBeNull();
    expect(within(panel).queryByRole("button", { name: /^Change:/ })).toBeNull();
  });

  it("a stored direction sentence is hidden, other notes stay, and the line follows polarity", async () => {
    const d = clone(D);
    (d.widgets[0] as { assumptions?: string[] }).assumptions = ["Counts all leads.", "Direction unclear: a rise is not marked as good or bad."];
    (d.widgets[0]!.props as { polarity?: string }).polarity = "higher_is_better";
    const { user } = setup({ dashboard: d });
    const panel = await open(user);
    expect(lines(panel)).toEqual(["Counts all leads.", "Higher is better"]);
    expect(within(panel).getAllByRole("button", { name: /^Change:/ })).toHaveLength(1);
  });

  it("a widget without assumptions and without a direction shows the empty sentence", async () => {
    const { user } = setup();
    await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
    await user.click(screen.getByRole("button", { name: "Show query of Leads per month" }));
    const panel = screen.getByRole("complementary", { name: "Leads per month" });
    expect(within(panel).getByText("What the AI decided on its own. Check these first.")).toBeTruthy();
    expect(within(panel).getByText("The AI left no notes for this widget.")).toBeTruthy();
  });

  it("Change on an assumption opens Edit with the sentence prefilled", async () => {
    const { user } = setup({ dashboard: Dn });
    const panel = await open(user);
    await user.click(within(panel).getByRole("button", { name: "Change: Excludes trial accounts" }));
    expect(screen.getByRole("tab", { name: "Edit", selected: true })).toBeTruthy();
    expect((screen.getByLabelText("What should change?") as HTMLTextAreaElement).value).toBe('Change this: "Excludes trial accounts". Instead: ');
    const field = screen.getByLabelText("What should change?") as HTMLTextAreaElement;
    expect(document.activeElement).toBe(field);
    expect([field.selectionStart, field.selectionEnd]).toEqual([field.value.length, field.value.length]);
  });

  it("without a run result the SQL and parameters say so, while details and Copy for AI work", async () => {
    const { user, api } = setup({ answer: (a) => a.on("POST", run("leads-total"), { status: 500, body: { error: "x" } }) });
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Show query of Leads" }));
    const panel = screen.getByRole("complementary", { name: "Leads" });
    expect(within(panel).getAllByText("Run the widget to see its SQL.")).toHaveLength(2);
    expect(within(panel).getByText("Aggregation")).toBeTruthy();
    const spy = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(within(panel).getByRole("button", { name: /Copy for AI/ }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith("FOR AI TEXT"));
    expect(api.callsTo("POST", copy)).toHaveLength(1);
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

describe("the direction of a KPI card", () => {
  it("saves props.polarity, pins it, and the copy after it asks the server again", async () => {
    const saved = clone(D);
    (saved.widgets[0]!.props as { polarity?: string }).polarity = "lower_is_better";
    (saved.widgets[0] as { pinned?: string[] }).pinned = ["/props/polarity"];
    const { user, api } = setup({
      answer: (a) => a.on("PUT", put, { body: { id: "d1", sourceId: "s1", title: "t", version: 4, updatedAt: "x", dashboard: saved } }),
    });
    const panel = await open(user);
    await user.selectOptions(within(panel).getByLabelText("Change direction"), "lower_is_better");
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(1));
    const body = api.callsTo("PUT", put)[0]!.body as { baseVersion: number; dashboard: Dashboard };
    expect(body.baseVersion).toBe(3);
    const w = body.dashboard.widgets[0] as { props: { polarity?: string }; pinned?: string[] };
    expect(w.props.polarity).toBe("lower_is_better");
    expect(w.pinned).toEqual(["/props/polarity"]);
    await waitFor(() => expect(lines(screen.getByRole("complementary", { name: "Leads" }))).toEqual(["Lower is better"]));
    await user.click(screen.getByRole("button", { name: /Copy for AI/ }));
    await waitFor(() => expect(api.callsTo("POST", copy)).toHaveLength(1));
  });

  it("a 409 reloads the dashboard and says so", async () => {
    const { user, api } = setup({
      answer: (a) => {
        a.on("PUT", put, { status: 409, body: { error: "version_conflict" } });
        a.on("GET", put, { body: { id: "d1", sourceId: "s1", title: "t", version: 5, updatedAt: "x", dashboard: D } });
      },
    });
    const panel = await open(user);
    await user.selectOptions(within(panel).getByLabelText("Change direction"), "higher_is_better");
    expect(await within(panel).findByText("The dashboard changed in the meantime, so your change was not saved. Try again.")).toBeTruthy();
    await waitFor(() => expect(api.callsTo("GET", put)).toHaveLength(1));
  });
});

describe("the Query tab, more", () => {
  it("a prefilled Edit text is gone the next time Edit is opened", async () => {
    const { user } = setup({ dashboard: Dn });
    const panel = await open(user);
    await user.click(within(panel).getByRole("button", { name: "Change: Excludes trial accounts" }));
    expect((screen.getByLabelText("What should change?") as HTMLTextAreaElement).value).toContain("Excludes trial accounts");
    await user.click(screen.getByRole("tab", { name: "Query" }));
    await user.click(screen.getByRole("tab", { name: "Edit" }));
    expect((screen.getByLabelText("What should change?") as HTMLTextAreaElement).value).toBe("");
  });

  it("a failed save (not a conflict) says so and keeps the old direction", async () => {
    const { user } = setup({ answer: (a) => a.on("PUT", put, { status: 500, body: { error: "x" } }) });
    const panel = await open(user);
    await user.selectOptions(within(panel).getByLabelText("Change direction"), "lower_is_better");
    expect(await within(panel).findByText("Something went wrong. Try again.")).toBeTruthy();
    expect(lines(panel)).toEqual([NEUTRAL]);
  });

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
    await user.click(screen.getByRole("button", { name: "Show query of Leads per month" }));
    const panel = screen.getByRole("complementary", { name: "Leads per month" });
    expect(lines(panel)).toEqual([]);
    expect(within(panel).getByText("The AI left no notes for this widget.")).toBeTruthy();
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
    expect(within(panel).getByText('$1: {"a":1}')).toBeTruthy();
    expect(within(panel).getByText("5 rows · first 5 rows only")).toBeTruthy();
  });
});
