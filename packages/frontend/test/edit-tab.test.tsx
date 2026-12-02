import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { D, fakeApi } from "./helpers.js";
import { answerAll, renderCanvas, viewport } from "./canvas-helpers.js";

const real = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = real;
  vi.restoreAllMocks();
});

const put = "/api/v1/dashboards/d1";
const versions = "/api/v1/dashboards/d1/versions";
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
type W = { id: string; props: Record<string, unknown>; query: { orderBy: unknown[]; measures: unknown[] }; pinned?: string[] };
const saved = (dashboard: Dashboard, version = 4) => ({ id: "d1", sourceId: "s1", title: "t", version, updatedAt: "x", dashboard });

function setup(o: { dashboard?: Dashboard; list?: unknown[]; answer?: (api: ReturnType<typeof fakeApi>) => void } = {}) {
  const api = fakeApi();
  answerAll(api);
  api.on("GET", "/api/v1/sources", { body: { sources: [{ id: "s1", key: "crm", name: "CRM", type: "postgres", createdAt: "x" }] } });
  api.on("GET", versions, { body: { versions: o.list ?? [] } });
  o.answer?.(api);
  const r = renderCanvas(api, { dashboard: o.dashboard ?? D });
  return { api, ...r };
}
async function openEdit(user: ReturnType<typeof setup>["user"], name: string, label = name) {
  await waitFor(() => expect(screen.getByRole("region", { name }).querySelector('[data-state="ready"]')).toBeTruthy());
  await user.click(screen.getByRole("button", { name: `Show query for ${label}` }));
  await user.click(screen.getByRole("tab", { name: "Edit" }));
  return screen.getByRole("complementary", { name });
}
const body = (api: ReturnType<typeof fakeApi>) => api.callsTo("PUT", put)[0]!.body as { baseVersion: number; dashboard: Dashboard; change: unknown };
const widgetOf = (b: { dashboard: Dashboard }, id: string) => b.dashboard.widgets.find((w) => w.id === id) as unknown as W;

describe("the Edit tab", () => {
  it("shows Settings and History in that order (decision D), with the Settings subtitle, and no Refine field", async () => {
    const { user } = setup();
    const panel = await openEdit(user, "Leads");
    const headings = within(panel).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual(["Settings", "History"]);
    expect(within(panel).queryByRole("button", { name: "Refine" })).toBeNull();
    expect(within(panel).getByText("Apply at once. Edited fields are pinned, so AI won't change them.")).toBeTruthy();
  });

  it("fields by widget type: hidden, not disabled, where a type lacks them", async () => {
    const dash = clone(D);
    const table = dash.widgets[3] as unknown as W;
    table.props["columns"] = [
      { field: "name", label: "Name", type: "text", priority: 1 },
      { field: "total", label: "Total vs average", type: "delta", priority: 1, previous: "avg_total" },
    ];
    table.query.measures = [{ agg: "count", alias: "total" }, { agg: "count", alias: "avg_total" }];
    const { user } = setup({ dashboard: dash });
    const names = async (name: string, label = name) => {
      const panel = await openEdit(user, name, label);
      const out = [...panel.querySelectorAll("[data-setting]")].map((e) => e.getAttribute("data-setting"));
      await user.click(within(panel).getByRole("button", { name: /^Close/ }));
      return out;
    };
    expect(await names("Leads")).toEqual(["title", "polarity"]);
    expect(await names("Leads by stage")).toEqual(["title", "sort"]);
    expect(await names("Leads per month")).toEqual(["title"]);
    expect(await names("Recent leads")).toEqual(["title", "polarity:total", "sort"]);
  });

  it("a manual direction is one save that pins it, with the change recorded", async () => {
    const after = clone(D);
    (after.widgets[0] as unknown as W).props["polarity"] = "lower_is_better";
    (after.widgets[0] as unknown as W).pinned = ["/props/polarity"];
    const { user, api } = setup({ answer: (a) => a.on("PUT", put, { body: saved(after) }) });
    const panel = await openEdit(user, "Leads");
    const pin = within(panel).getByRole("button", { name: "Pin Which change is good" });
    expect(pin.getAttribute("aria-pressed")).toBe("false");
    await user.click(within(panel).getByRole("radio", { name: "Lower is better" }));
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(1));
    const b = body(api);
    expect(b.baseVersion).toBe(3);
    expect(widgetOf(b, "leads-total").props["polarity"]).toBe("lower_is_better");
    expect(widgetOf(b, "leads-total").pinned).toEqual(["/props/polarity"]);
    expect(b.change).toEqual({ widgetId: "leads-total", action: "edit", field: "polarity", value: "Lower is better" });
    await waitFor(() => expect(within(screen.getByRole("complementary", { name: "Leads" })).getByRole("button", { name: "Pin Which change is good" }).getAttribute("aria-pressed")).toBe("true"));
  });

  it("a title is saved on Enter and pinned; an empty required title shows the error and saves nothing", async () => {
    const { user, api } = setup({ answer: (a) => a.on("PUT", put, { body: saved(D) }) });
    const panel = await openEdit(user, "Leads");
    const input = within(panel).getByLabelText("Title");
    await user.clear(input);
    await user.keyboard("{Enter}");
    expect(await within(panel).findByText("Enter a title of 1 to 80 characters.")).toBeTruthy();
    expect(api.callsTo("PUT", put)).toHaveLength(0);
    await user.type(input, "Won leads{Enter}");
    // the outcome, not a time: the title is saved once, and the error of the empty title is gone
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(1));
    await waitFor(() => expect(within(panel).queryByText("Enter a title of 1 to 80 characters.")).toBeNull());
    const b = body(api);
    expect(widgetOf(b, "leads-total").props["title"]).toBe("Won leads");
    expect(widgetOf(b, "leads-total").pinned).toEqual(["/props/title"]);
    expect(b.change).toEqual({ widgetId: "leads-total", action: "edit", field: "title", value: "Won leads" });
  });

  it("a title is saved once even when the field loses focus during the save", async () => {
    let release: (v: { body: unknown }) => void = () => {};
    const { user, api } = setup({ answer: (a) => a.on("PUT", put, () => new Promise((res) => (release = res))) });
    const panel = await openEdit(user, "Leads");
    const input = within(panel).getByLabelText("Title");
    await user.clear(input);
    await user.type(input, "Won leads{Enter}");
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(1));
    // the busy field is disabled, which takes its focus away: the blur must not save again
    fireEvent.blur(input);
    fireEvent.blur(input);
    release({ body: saved(D) });
    await waitFor(() => expect(within(panel).queryByRole("status")).toBeNull());
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(1));
    // a late blur, after the save is done and before the new title has reached the field (here it never does: the answer keeps the old one)
    fireEvent.blur(input);
    await Promise.resolve();
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(1));
  });

  it("a title that has not changed saves nothing", async () => {
    const { user, api } = setup();
    const panel = await openEdit(user, "Leads");
    await user.click(within(panel).getByLabelText("Title"));
    await user.keyboard("{Enter}");
    expect(api.callsTo("PUT", put)).toHaveLength(0);
  });

  it("the pin toggle on an unchanged field pins its value; pressing it again removes only the pin", async () => {
    const pinnedDash = clone(D);
    (pinnedDash.widgets[0] as unknown as W).pinned = ["/props/title"];
    const { user, api } = setup({ answer: (a) => a.on("PUT", put, { body: saved(pinnedDash) }) });
    const panel = await openEdit(user, "Leads");
    await user.click(within(panel).getByRole("button", { name: "Pin Title" }));
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(1));
    const first = body(api);
    expect(widgetOf(first, "leads-total").pinned).toEqual(["/props/title"]);
    expect(widgetOf(first, "leads-total").props["title"]).toBe("Leads");
    expect(first.change).toEqual({ widgetId: "leads-total", action: "pin", field: "title" });
    const back = clone(D);
    (back.widgets[0] as unknown as W).pinned = [];
    api.on("PUT", put, { body: saved(back, 5) });
    const now = screen.getByRole("complementary", { name: "Leads" });
    await waitFor(() => expect(within(now).getByRole("button", { name: "Pin Title" }).getAttribute("aria-pressed")).toBe("true"));
    await user.click(within(now).getByRole("button", { name: "Pin Title" }));
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(2));
    const second = (await api.waitForCalls("PUT", put, 2))[1]!.body as { dashboard: Dashboard; change: unknown };
    expect(widgetOf(second, "leads-total").pinned).toEqual([]);
    expect(widgetOf(second, "leads-total").props["title"]).toBe("Leads");
    expect(second.change).toEqual({ widgetId: "leads-total", action: "unpin", field: "title" });
  });

  it("at 8 pins a new pin is refused with the sentence and nothing is saved", async () => {
    const dash = clone(D);
    (dash.widgets[0] as unknown as W).pinned = ["/props/format", "/props/unit", "/props/decimals", "/props/variant", "/props/polarity", "/props/a", "/props/b", "/props/c"];
    const { user, api } = setup({ dashboard: dash });
    const panel = await openEdit(user, "Leads");
    await user.click(within(panel).getByRole("button", { name: "Pin Title" }));
    expect(await within(panel).findByText("You can pin at most 8 fields on one widget.")).toBeTruthy();
    expect(api.callsTo("PUT", put)).toHaveLength(0);
  });

  it("a 409 reloads the dashboard and says so; another failure keeps the value and says so", async () => {
    const { user, api } = setup({
      answer: (a) => {
        a.on("PUT", put, { status: 409, body: { error: "version_conflict" } });
        a.on("GET", put, { body: saved(D, 5) });
      },
    });
    const panel = await openEdit(user, "Leads");
    await user.click(within(panel).getByRole("radio", { name: "Higher is better" }));
    expect(await within(panel).findByText("The dashboard changed in the meantime, so your change was not saved. Try again.")).toBeTruthy();
    await waitFor(() => expect(api.callsTo("GET", put)).toHaveLength(1));
  });

  it("a failed save keeps the old value", async () => {
    const { user } = setup({ answer: (a) => a.on("PUT", put, { status: 500, body: { error: "x" } }) });
    const panel = await openEdit(user, "Leads");
    await user.click(within(panel).getByRole("radio", { name: "Lower is better" }));
    expect(await within(panel).findByText("Something went wrong. Try again.")).toBeTruthy();
    expect(within(panel).getByRole("radio", { name: "Neutral" }).getAttribute("aria-checked")).toBe("true");
  });

  it("Sort by on a bar chart: Natural order clears orderBy, sets natural and pins both paths, and hides the direction toggle", async () => {
    const withOrder = clone(D);
    (withOrder.widgets[2] as unknown as W).query.orderBy = [{ by: "lead_count", dir: "desc" }];
    const { user, api } = setup({ dashboard: withOrder, answer: (a) => a.on("PUT", put, { body: saved(D) }) });
    const panel = await openEdit(user, "Leads by stage");
    expect(within(panel).getByRole("button", { name: "Sort direction: Highest first" })).toBeTruthy();
    await user.selectOptions(within(panel).getByLabelText("Sort by"), "natural");
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(1));
    const b = body(api);
    const w = widgetOf(b, "leads-by-stage");
    expect(w.props["categoryOrder"]).toBe("natural");
    expect(w.query.orderBy).toEqual([]);
    expect(w.pinned).toEqual(["/query/orderBy", "/props/categoryOrder"]);
    expect(b.change).toEqual({ widgetId: "leads-by-stage", action: "edit", field: "sort", value: "Natural order" });
  });

  it("the direction button is quiet after a press: no hover gesture replays while the pointer stays, and the next pointer enter clears it (#734)", async () => {
    const stored = clone(D);
    (stored.widgets[2] as unknown as W).query.orderBy = [{ by: "lead_count", dir: "desc" }];
    const { user, api } = setup({ dashboard: stored, answer: (a) => a.on("PUT", put, { body: saved(stored) }) });
    const panel = await openEdit(user, "Leads by stage");
    const button = within(panel).getByRole("button", { name: "Sort direction: Highest first" });
    expect(button.hasAttribute("data-quiet")).toBe(false);
    await user.click(button);
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(1));
    expect(within(panel).getByRole("button", { name: /^Sort direction/ }).hasAttribute("data-quiet")).toBe(true);
    await user.unhover(within(panel).getByRole("button", { name: /^Sort direction/ }));
    expect(within(panel).getByRole("button", { name: /^Sort direction/ }).hasAttribute("data-quiet")).toBe(false);
  });

  it("the direction toggle flips only the direction: a measure ascending is natural with the measure first; its tooltip says Lowest first", async () => {
    const stored = clone(D);
    (stored.widgets[2] as unknown as W).query.orderBy = [{ by: "lead_count", dir: "desc" }];
    const { user, api } = setup({ dashboard: stored, answer: (a) => a.on("PUT", put, { body: saved(stored) }) });
    const panel = await openEdit(user, "Leads by stage");
    await user.click(within(panel).getByRole("button", { name: "Sort direction: Highest first" }));
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(1));
    const w = widgetOf(body(api), "leads-by-stage");
    expect(w.query.orderBy).toEqual([{ by: "lead_count", dir: "asc" }]);
    expect(w.props["categoryOrder"]).toBe("natural");
    expect(body(api).change).toMatchObject({ field: "sort", value: "Lead count, lowest first" });
  });

  it("Sort by on a table: choose a column, the first orderBy entry and props.sort are written, both pinned; the toggle then flips it", async () => {
    const dash = clone(D);
    (dash.widgets[3] as unknown as W).query.orderBy = [];
    delete (dash.widgets[3] as unknown as W).props["sort"];
    const { user, api } = setup({ dashboard: dash, answer: (a) => a.on("PUT", put, { body: saved(dash) }) });
    const panel = await openEdit(user, "Recent leads");
    const select = within(panel).getByLabelText("Sort by") as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toContain("Created");
    expect([...select.options].map((o) => o.textContent)).not.toContain("Natural order");
    expect(within(panel).queryByRole("button", { name: /^Sort direction/ })).toBeNull();
    await user.selectOptions(select, "created");
    await waitFor(() => expect(api.callsTo("PUT", put)).toHaveLength(1));
    const w = widgetOf(body(api), "recent-leads");
    expect(w.query.orderBy).toEqual([{ by: "created", dir: "asc" }]);
    expect(w.props["sort"]).toEqual({ field: "created", direction: "asc" });
    expect(w.pinned).toEqual(["/query/orderBy", "/props/sort"]);
    expect(body(api).change).toEqual({ widgetId: "recent-leads", action: "edit", field: "sort", value: "Created, ascending" });
  });
});
