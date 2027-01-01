import { screen, waitFor, within } from "@testing-library/react";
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

const choicesPath = (id: string) => `/api/v1/dashboards/d1/widgets/${id}/choices`;
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
type W = { props: Record<string, unknown>; query: { orderBy: unknown[] }; pinned?: string[]; assumptions?: string[] };
const NEUTRAL = "Direction unclear: a rise is not marked as good or bad";

function setup(o: { dashboard?: Dashboard; role?: "viewer" | "editor"; onAsk?: (widgetId: string, text: string) => void; answer?: (api: ReturnType<typeof fakeApi>) => void } = {}) {
  const api = fakeApi();
  answerAll(api);
  api.on("GET", "/api/v1/sources", { body: { sources: [{ id: "s1", key: "crm", name: "CRM", type: "postgres", createdAt: "x" }] } });
  o.answer?.(api);
  const r = renderCanvas(api, { dashboard: o.dashboard ?? D, ...(o.role && { role: o.role }), ...(o.onAsk && { onAsk: o.onAsk }) });
  return { api, ...r };
}
async function open(user: ReturnType<typeof setup>["user"], name = "Leads", label = name) {
  await waitFor(() => expect(screen.getByRole("region", { name }).querySelector('[data-state="ready"]')).toBeTruthy());
  await user.click(screen.getByRole("button", { name: `Show query for ${label}` }));
  return screen.getByRole("complementary", { name });
}
/** The rows of the Choices list: text, badge text. */
const rows = (panel: HTMLElement) =>
  within(within(panel).getByRole("region", { name: "Choices" })).queryAllByRole("listitem").map((li) => {
    const spans = [...li.querySelectorAll(":scope > span")].map((s) => s.textContent);
    return [spans[0], spans[1] ?? null];
  });

/** A KPI card with an assumption, an unpinned direction and a pinned title. */
const mixed = () => {
  const d = clone(D);
  const w = d.widgets[0] as unknown as W;
  w.assumptions = ["Counts all leads."];
  w.pinned = ["/props/title"];
  return d;
};

describe("Choices in the Query tab", () => {
  it("has the heading and the subtitle of the frame", async () => {
    const { user } = setup();
    const panel = await open(user);
    expect(within(panel).getByRole("heading", { name: "Choices" })).toBeTruthy();
    expect(within(panel).getByText("What AI decided and what you set. Check these first.")).toBeTruthy();
    expect(within(panel).queryByText("Assumptions")).toBeNull();
  });

  it("lists the assumption (AI), the direction line (AI) and the pinned title (You), each with its badge", async () => {
    const asked: unknown[][] = [];
    const { user } = setup({
      dashboard: mixed(),
      onAsk: (...a) => asked.push(a),
      answer: (a) => a.on("GET", choicesPath("leads-total"), { body: { pinned: [{ path: "/props/title", by: { you: true, label: "Ada" } }] } }),
    });
    const panel = await open(user);
    await waitFor(() => expect(rows(panel)).toEqual([["Counts all leads.", "AI"], [NEUTRAL, "AI"], ["Title: Leads", "You"]]));
  });

  it("a viewer sees another person's choice as Set by <name>, with no Change button", async () => {
    const { user } = setup({
      dashboard: mixed(),
      role: "viewer",
      answer: (a) => a.on("GET", choicesPath("leads-total"), { body: { pinned: [{ path: "/props/title", by: { you: false, label: "Ana" } }] } }),
    });
    const panel = await open(user);
    await waitFor(() => expect(rows(panel).at(-1)).toEqual(["Title: Leads", "Set by Ana"]));
    expect(within(panel).queryByRole("button", { name: /^Change/ })).toBeNull();
  });

  it("with no known author the badge says Set manually; a failed request does too", async () => {
    const unknown = setup({ dashboard: mixed(), answer: (a) => a.on("GET", choicesPath("leads-total"), { body: { pinned: [{ path: "/props/title", by: null }] } }) });
    const panel = await open(unknown.user);
    await waitFor(() => expect(rows(panel).at(-1)).toEqual(["Title: Leads", "Set manually"]));
  });

  it("a failed choices request leaves the fallback text, not a wrong name", async () => {
    const { user } = setup({ dashboard: mixed(), answer: (a) => a.on("GET", choicesPath("leads-total"), { status: 500, body: { error: "x" } }) });
    const panel = await open(user);
    await waitFor(() => expect(rows(panel).at(-1)).toEqual(["Title: Leads", "Set manually"]));
  });

  it("a pinned direction is the direction line with the source You, and not a second row", async () => {
    const d = clone(D);
    const w = d.widgets[0] as unknown as W;
    w.props["polarity"] = "lower_is_better";
    w.pinned = ["/props/polarity"];
    const { user } = setup({ dashboard: d, answer: (a) => a.on("GET", choicesPath("leads-total"), { body: { pinned: [{ path: "/props/polarity", by: { you: true, label: "Ada" } }] } }) });
    const panel = await open(user);
    await waitFor(() => expect(rows(panel)).toEqual([["Lower is better", "You"]]));
  });

  it("does not ask the server for choices when nothing is pinned", async () => {
    const { user, api } = setup();
    const panel = await open(user);
    await waitFor(() => expect(rows(panel)).toEqual([[NEUTRAL, "AI"]]));
    expect(api.callsTo("GET", choicesPath("leads-total"))).toHaveLength(0);
  });

  it("a widget with nothing to list says so", async () => {
    const { user } = setup();
    const panel = await open(user, "Leads per month");
    expect(within(panel).getByText("Nothing to check here.")).toBeTruthy();
  });

  it("Change on a pinned field opens the Edit tab with that field focused; on an assumption it puts the sentence in the Ask AI box", async () => {
    const asked: unknown[][] = [];
    const { user } = setup({
      dashboard: mixed(),
      onAsk: (...a) => asked.push(a),
      answer: (a) => a.on("GET", choicesPath("leads-total"), { body: { pinned: [{ path: "/props/title", by: { you: true, label: "Ada" } }] } }),
    });
    const panel = await open(user);
    await user.click(await within(panel).findByRole("button", { name: "Change: Title: Leads" }));
    const edit = screen.getByRole("complementary", { name: "Leads" });
    expect(within(edit).getByRole("tab", { name: "Edit", selected: true })).toBeTruthy();
    expect(document.activeElement).toBe(within(edit).getByLabelText("Title"));
    await user.click(within(edit).getByRole("tab", { name: "Query" }));
    await user.click(within(screen.getByRole("complementary", { name: "Leads" })).getByRole("button", { name: "Change: Counts all leads." }));
    expect(String(asked[0]?.[1])).toContain("Counts all leads.");
  });

  it("a pinned sort on a bar chart is a row, and its Change opens the Sort field", async () => {
    const d = clone(D);
    const w = d.widgets[2] as unknown as W;
    w.props["categoryOrder"] = "natural";
    w.query.orderBy = [];
    w.pinned = ["/query/orderBy", "/props/categoryOrder"];
    const { user } = setup({ dashboard: d, answer: (a) => a.on("GET", choicesPath("leads-by-stage"), { body: { pinned: [{ path: "/query/orderBy", by: { you: true, label: "Ada" } }] } }) });
    const panel = await open(user, "Leads by stage");
    await waitFor(() => expect(rows(panel)).toEqual([["Period: From 1 Jan 2026, by Created at", "AI"], ["Sort: Natural order", "You"]]));
    await user.click(within(panel).getByRole("button", { name: "Change: Sort: Natural order" }));
    expect(document.activeElement).toBe(within(screen.getByRole("complementary", { name: "Leads by stage" })).getByLabelText("Sort by"));
  });
});
