import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { D } from "./helpers.js";
import { fakeApi } from "./helpers.js";
import { answerAll, renderCanvas, RUN, viewport } from "./canvas-helpers.js";
import { parseHints } from "../src/api.js";

const real = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = real;
  vi.restoreAllMocks();
});

const run = "/api/v1/dashboards/d1/widgets/leads-total/run";
const INDEX_SQL = '-- Run this outside a transaction block.\nCREATE INDEX CONCURRENTLY IF NOT EXISTS orders_customer_id_idx ON public.orders (customer_id);';
const VIEW_SQL = "-- Suggested by Paneloom.\nCREATE VIEW public.leads_with_owners AS SELECT 1;";
const INDEX = { table: "orders", columns: ["customer_id"], rows: 4000000, sql: INDEX_SQL };
const HEAD = "Make this query cheaper";

const joined: Dashboard = JSON.parse(JSON.stringify(D));
(joined.widgets[0] as { query: { joins?: unknown } }).query.joins = [{ table: "owners" }];

function setup(o: { hints?: unknown; refuse?: unknown; dashboard?: Dashboard } = {}) {
  const api = fakeApi();
  answerAll(api);
  if (o.hints !== undefined) api.on("POST", run, { body: { ...RUN["leads-total"]!, hints: o.hints } });
  if (o.refuse !== undefined) api.on("POST", run, { status: 422, body: { error: "query_too_expensive", reason: "cost", estimated: 5000000, limit: 1000000, message: "x", hints: o.refuse } });
  api.on("GET", "/api/v1/sources", { body: { sources: [{ id: "s1", key: "crm", name: "CRM", type: "postgres", createdAt: "x" }] } });
  const r = renderCanvas(api, { dashboard: o.dashboard ?? joined });
  return { api, ...r };
}
async function open(user: ReturnType<typeof setup>["user"]) {
  await screen.findByRole("button", { name: "Show query for Leads" });
  await user.click(screen.getByRole("button", { name: "Show query for Leads" }));
  return screen.getByRole("complementary", { name: "Leads" });
}
const section = (panel: HTMLElement) => within(panel).queryByRole("region", { name: HEAD });

describe("Make this query cheaper", () => {
  it("shows an index hint between Parameters and Export data, with the Joins row", async () => {
    const { user } = setup({ hints: { indexes: [INDEX] } });
    const panel = await open(user);
    const s = await within(panel).findByRole("region", { name: HEAD });
    expect(within(s).getByText("Paneloom only reads your data. Someone who can change the database can run this SQL to make the query faster.")).toBeTruthy();
    expect(within(s).getByText("Index on orders (customer_id)")).toBeTruthy();
    expect(within(s).getByText(/reads about 4 million rows of orders to join it/)).toBeTruthy();
    const code = within(s).getByRole("region", { name: "Suggested SQL: Index on orders (customer_id)" });
    expect(code.tagName).toBe("PRE");
    expect(code.getAttribute("tabindex")).toBe("0");
    expect(code.querySelector("code")!.textContent).toBe(INDEX_SQL);
    expect(within(s).getByRole("button", { name: "Copy index SQL" })).toBeTruthy();
    expect(within(s).queryByRole("button", { name: "Copy view SQL" })).toBeNull();
    const heads = within(panel).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(heads.indexOf(HEAD)).toBe(heads.indexOf("Parameters") + 1);
    expect(heads.indexOf("Export data")).toBe(heads.indexOf(HEAD) + 1);
    expect(within(panel).getByText("Owners")).toBeTruthy(); // the Joins row
    expect(within(panel).getByText("Joins")).toBeTruthy();
  });

  it("a refusal keeps the error sentence and shows the view block", async () => {
    const { user } = setup({ refuse: { view: { sql: VIEW_SQL } } });
    const card = await screen.findByRole("region", { name: "Leads" });
    expect(await within(card).findByText(/very heavy for the data source/)).toBeTruthy();
    const panel = await open(user);
    const s = await within(panel).findByRole("region", { name: HEAD });
    expect(within(s).getByText("A view that joins leads, owners")).toBeTruthy();
    expect(within(s).getByRole("button", { name: "Copy view SQL" })).toBeTruthy();
    expect(within(s).getByRole("region", { name: "Suggested SQL: A view that joins leads, owners" }).textContent).toBe(VIEW_SQL);
    expect(within(card).getByText(/very heavy for the data source/)).toBeTruthy();
  });

  it("Copy writes exactly the SQL and sends no request", async () => {
    const { user, api } = setup({ hints: { indexes: [INDEX] } });
    const panel = await open(user);
    const s = await within(panel).findByRole("region", { name: HEAD });
    const spy = vi.spyOn(navigator.clipboard, "writeText");
    const before = api.calls.length;
    await user.click(within(s).getByRole("button", { name: "Copy index SQL" }));
    expect(spy).toHaveBeenCalledWith(INDEX_SQL);
    await waitFor(() => expect(within(s).getByText("Copied")).toBeTruthy());
    expect(api.calls.length).toBe(before);
  });

  it("is absent without hints, and without joins", async () => {
    const a = setup();
    const panel = await open(a.user);
    await within(panel).findByText("Parameters");
    expect(section(panel)).toBeNull();
    a.unmount();
    const b = setup({ hints: { indexes: [INDEX] }, dashboard: D });
    const p2 = await open(b.user);
    // hints in the answer show; the "Joins" row is only for a widget with joins
    expect(within(p2).queryByText("Joins")).toBeNull();
  });

  it("shows markup as characters and sends no request", async () => {
    const evil = '<img src=x onerror=alert(1)></pre><script>alert(2)</script>';
    const { user, api } = setup({ hints: { indexes: [{ ...INDEX, sql: evil }] } });
    const panel = await open(user);
    const s = await within(panel).findByRole("region", { name: HEAD });
    const before = api.calls.length;
    expect(within(s).getByRole("region", { name: /Suggested SQL/ }).textContent).toBe(evil);
    expect(s.querySelector("img, script")).toBeNull();
    expect(panel.querySelector("img[src='x']")).toBeNull();
    await user.click(within(s).getByRole("button", { name: "Copy index SQL" }));
    expect(api.calls.length).toBe(before);
  });

  it("is reachable by keyboard: the region takes focus, then the button", async () => {
    const { user } = setup({ hints: { indexes: [INDEX] } });
    const panel = await open(user);
    const s = await within(panel).findByRole("region", { name: HEAD });
    const code = within(s).getByRole("region", { name: /Suggested SQL/ });
    code.focus();
    expect(document.activeElement).toBe(code);
    await user.tab();
    expect(document.activeElement).toBe(within(s).getByRole("button", { name: "Copy index SQL" }));
    expect(s.querySelectorAll("[role=status]").length).toBe(1);
    expect(within(s).getAllByRole("heading").map((h) => h.tagName)).toEqual(["H3"]);
  });

  it("makes no call but run, copy and export", async () => {
    const { user, api } = setup({ hints: { indexes: [INDEX] } });
    const panel = await open(user);
    await within(panel).findByRole("region", { name: HEAD });
    await user.click(within(panel).getByRole("button", { name: "Copy index SQL" }));
    const urls = api.calls.map((c) => c.path);
    expect(urls.filter((u) => !/\/run$|\/copy$|\/export|^\/api\/v1\/(sources|session|dashboards\/d1)$/.test(u))).toEqual([]);
  });
});

describe("parseHints", () => {
  it("keeps what fits, at most 4 indexes, and ignores the rest", () => {
    const many = Array.from({ length: 6 }, () => INDEX);
    expect(parseHints({ indexes: many })!.indexes).toHaveLength(4);
    expect(parseHints({ indexes: [{ ...INDEX, rows: "x" }, { ...INDEX, sql: "x".repeat(4001) }, { ...INDEX, columns: [] }, null] })).toBeUndefined();
    expect(parseHints({ view: { sql: VIEW_SQL }, junk: 1 })).toEqual({ indexes: [], view: { sql: VIEW_SQL } });
    expect(parseHints("x")).toBeUndefined();
    expect(parseHints({ indexes: "no" })).toBeUndefined();
  });
});
