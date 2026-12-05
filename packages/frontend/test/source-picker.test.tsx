import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { byNameNatural, sourceMeta, sourceOptions } from "../src/chat/source-picker.js";
import { NEW_DASHBOARD_SOURCE_KEY } from "../src/chat/model.js";
import { forgetDraftMemory } from "../src/new-dashboard.js";
import type { SourceView } from "../src/types.js";
import { answerAll, viewport } from "./canvas-helpers.js";
import { EMPTY_ID, emptyDashboardApi, fakeApi, renderApp, SRC } from "./helpers.js";

beforeEach(() => {
  forgetDraftMemory();
  window.localStorage.clear();
  viewport(1440);
});
afterEach(cleanup);

const csv = (id: string, name: string, rows: number, createdAt = "2026-01-01T00:00:00.000Z"): SourceView => ({ id, key: id, name, type: "csv", currency: null, createdAt, dataset: { table: id, rowCount: rows, columns: [] } });
const V10 = csv("a", "Sales 2024 v10.csv", 30534, "2026-01-01T00:00:00.000Z");
const V2 = csv("b", "Sales 2024 v2.csv", 1204, "2026-02-01T00:00:00.000Z");
const CRM: SourceView = { ...SRC, id: "c", key: "crm", name: "CRM", createdAt: "2026-03-01T00:00:00.000Z" };

describe("the rows of the source picker", () => {
  it("meta: the engine and a count, in en-US grouping with the right singular", () => {
    expect(sourceMeta(V10)).toBe("CSV · 30,534 rows");
    expect(sourceMeta(csv("x", "x", 1))).toBe("CSV · 1 row");
    expect(sourceMeta(CRM)).toBe("PostgreSQL");
    expect(sourceMeta({ ...CRM, tableCount: 12 })).toBe("PostgreSQL · 12 tables");
    expect(sourceMeta({ ...CRM, tableCount: 1 })).toBe("PostgreSQL · 1 table");
    expect(sourceMeta({ ...CRM, type: "mysql", flavor: "mariadb", tableCount: 0 })).toBe("MariaDB · 0 tables");
    expect(sourceMeta({ ...CRM, type: "mysql" })).toBe("MySQL");
  });

  it("order: natural, case-insensitive, ties by id", () => {
    const names = [V10, V2, CRM, csv("z", "crm", 1), csv("y", "crm", 1)].sort(byNameNatural).map((s) => `${s.name}:${s.id}`);
    expect(names).toEqual(["CRM:c", "crm:y", "crm:z", "Sales 2024 v2.csv:b", "Sales 2024 v10.csv:a"]);
  });

  it("the search terms are the type and the engine, never the id or the count", () => {
    expect(sourceOptions([CRM, V2]).map((o) => o.terms)).toEqual([["postgres", "PostgreSQL"], ["csv", "CSV"]]);
  });
});

function setup(sources: SourceView[], role: string, hash = "#/dashboards/new") {
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources } });
  api.on("GET", "/api/v1/session", { body: { ok: true, version: "1", actor: { kind: "user", role, label: "Ada" }, csrf: "csrf-1" } });
  emptyDashboardApi(api);
  for (const s of sources) api.on("GET", `/api/v1/sources/${s.id}/suggestions`, { body: { suggestions: [] } });
  answerAll(api, EMPTY_ID);
  return { api, ...renderApp(api, { hash }) };
}
// the start screen's field holds the ghost trigger "Data source <name>"; the panel has no picker
const trigger = () => screen.findByLabelText(/^Data source /);
const open = async (user: ReturnType<typeof renderApp>["user"]) => {
  await user.click(await trigger());
  return screen.findByRole("combobox", { name: "Search sources" });
};
const rows = () => screen.getAllByRole("option").map((o) => o.textContent);

describe("the source trigger in the start screen's field", () => {
  it("lists the sources in natural order with their meta, and for an admin the two actions under the list; the default is the most recently added", async () => {
    const { user } = setup([V10, CRM, V2], "admin");
    expect((await trigger()).textContent).toContain("CRM");
    expect(screen.queryByText("Choose a source")).toBeNull();
    expect(screen.queryByRole("complementary", { name: "Ask AI" })).toBeNull();
    await open(user);
    expect(rows()).toEqual(["CRM PostgreSQL", "Sales 2024 v2.csv CSV · 1,204 rows", "Sales 2024 v10.csv CSV · 30,534 rows", "Upload CSV…", "Connect database…"]);
    expect(screen.getAllByRole("option").map((o) => o.getAttribute("aria-selected"))).toEqual(["true", "false", "false", "false", "false"]);
    expect(screen.getByRole("group").querySelectorAll("svg")).toHaveLength(2);
  });

  it("searches the name and the type, case-insensitively, and keeps the actions; with no match it says so", async () => {
    const { user } = setup([V10, CRM, V2], "admin");
    await open(user);
    await user.keyboard("POSTGRES");
    expect(rows()).toEqual(["CRM PostgreSQL", "Upload CSV…", "Connect database…"]);
    await user.clear(screen.getByRole("combobox", { name: "Search sources" }));
    await user.keyboard("csv");
    expect(rows().slice(0, 2)).toEqual(["Sales 2024 v2.csv CSV · 1,204 rows", "Sales 2024 v10.csv CSV · 30,534 rows"]);
    await user.clear(screen.getByRole("combobox", { name: "Search sources" }));
    await user.keyboard("invoices");
    expect(screen.getByText("No sources match “invoices”.")).toBeTruthy();
    expect(rows()).toEqual(["Upload CSV…", "Connect database…"]);
  });

  it("an editor sees no actions and no divider, also with no match", async () => {
    const { user } = setup([V10, CRM], "editor");
    await open(user);
    expect(rows()).toEqual(["CRM PostgreSQL", "Sales 2024 v10.csv CSV · 30,534 rows"]);
    expect(screen.queryByRole("group")).toBeNull();
    await user.keyboard("invoices");
    expect(screen.getByText("No sources match “invoices”.")).toBeTruthy();
    expect(screen.queryAllByRole("option")).toHaveLength(0);
  });

  it("choosing a source closes the menu and shows its name in the trigger; nothing is remembered before the first request", async () => {
    const { user } = setup([V10, CRM], "editor");
    await open(user);
    await user.click(screen.getByRole("option", { name: /^Sales 2024 v10/ }));
    expect((await trigger()).textContent).toContain("Sales 2024 v10.csv");
    expect(screen.queryByRole("combobox", { name: "Search sources" })).toBeNull();
    expect(window.localStorage.getItem(NEW_DASHBOARD_SOURCE_KEY)).toBeNull();
  });

  it("the source remembered in this browser is the default while it is listed", async () => {
    window.localStorage.setItem(NEW_DASHBOARD_SOURCE_KEY, "a");
    setup([V10, CRM], "editor");
    expect((await trigger()).textContent).toContain("Sales 2024 v10.csv");
    cleanup();
    window.localStorage.setItem(NEW_DASHBOARD_SOURCE_KEY, "gone");
    setup([V10, CRM], "editor");
    expect((await trigger()).textContent).toContain("CRM");
  });

  it("an action opens the dialog of Sources after the menu closed; Cancel keeps the value and puts focus on the trigger", async () => {
    const { user } = setup([V10, CRM], "admin");
    await open(user);
    await user.click(screen.getByRole("option", { name: "Connect database…" }));
    expect(screen.queryByRole("combobox", { name: "Search sources" })).toBeNull();
    const dialog = await screen.findByRole("dialog", { name: "Connect PostgreSQL" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(async () => expect(document.activeElement).toBe(await trigger()));
    expect((await trigger()).textContent).toContain("CRM");
  });

  it("Upload CSV… stores the source, adds it to the list and chooses it", async () => {
    const { api, user } = setup([V10, CRM], "admin");
    api.on("POST", "/api/v1/sources/csv", { status: 201, body: csv("n", "orders_2024-11.csv", 5) });
    api.on("GET", "/api/v1/sources/n/suggestions", { body: { suggestions: [] } });
    await open(user);
    await user.click(screen.getByRole("option", { name: "Upload CSV…" }));
    const dialog = await screen.findByRole("dialog", { name: "Upload CSV" });
    await user.upload(within(dialog).getByLabelText("CSV file", { selector: "input" }), new File(["a\n1\n"], "orders_2024-11.csv", { type: "text/csv" }));
    await user.click(within(dialog).getByRole("button", { name: "Upload" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await trigger()).textContent).toContain("orders_2024-11.csv");
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
  });

  it("an empty stored dashboard with no conversation has the same trigger, with the actions for an admin", async () => {
    const { user } = setup([V10, { ...CRM, id: "s1" }], "admin", `#/dashboards/${EMPTY_ID}`);
    await open(user);
    expect(rows().slice(-2)).toEqual(["Upload CSV…", "Connect database…"]);
  });
});
