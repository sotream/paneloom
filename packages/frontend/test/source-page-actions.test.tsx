import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC } from "./helpers.js";

const S = "/api/v1/sources";
const P = `${S}/s2`;
const NOW = new Date("2026-12-27T12:00:00.000Z").getTime();
const CSV = { id: "s2", key: "shop", name: "Shop orders", type: "csv" as const, currency: null, createdAt: "2026-12-12T12:00:00.000Z", dataset: { table: "shop", rowCount: 10, columns: [{}, {}] } };
const SCHEMA = { namespace: "shop", truncated: false, tables: [{ name: "shop", kind: "table", columns: [{ name: "id", type: "number", nativeType: "number", nullable: true }] }] };

function setup(source: object = CSV, actor: { role: string; kind?: string } = { role: "admin", kind: "user" }) {
  const api = fakeApi();
  const id = (source as { id: string }).id;
  api.on("GET", S, { body: { sources: [{ ...source, dashboardCount: 0 }] } });
  api.on("GET", `${S}/${id}`, { body: source });
  api.on("GET", `${S}/${id}/schema`, { body: SCHEMA });
  api.on("GET", "/api/v1/settings", { body: { includeSamples: true, redactColumns: [] } });
  api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
  api.on("GET", "/api/v1/session", { body: { ok: true, version: "1", actor: { kind: "token", label: "A", ...actor }, expiresAt: null } });
  return api;
}
const page = (api: ReturnType<typeof fakeApi>, id = "s2") => renderApp(api, { hash: `#/sources/${id}`, now: () => NOW });
const menu = async (user: ReturnType<typeof renderApp>["user"], name = "Shop orders") => user.click(await screen.findByRole("button", { name: `Actions for ${name}` }));
const items = () => screen.getAllByRole("menuitem").map((m) => m.textContent);
const meta = () => document.querySelector(".pl-page-header")!.textContent;

describe("the ⋯ menu of a source page", () => {
  it("an admin's CSV: the items of the card", async () => {
    const { user } = page(setup());
    await menu(user);
    expect(items()).toEqual(["Rename", "Currency…", "Replace file", "Access…", "Activity", "Delete source"]);
  });

  it("a database in token mode: no Replace file, no Access…", async () => {
    const { user } = page(setup(SRC, { role: "admin", kind: "token" }), "s1");
    await menu(user, "CRM");
    expect(items()).toEqual(["Rename", "Currency…", "Activity", "Delete source"]);
  });

  it.each(["editor", "viewer"])("%s: no button, and the list is not read", async (role) => {
    const api = setup(CSV, { role });
    page(api);
    await screen.findByRole("table", { name: "shop" });
    expect(screen.queryByRole("button", { name: /^Actions for/ })).toBeNull();
    expect(api.callsTo("GET", S)).toHaveLength(0);
  });

  it("Rename edits the title, shows the new name and gives focus back to the button", async () => {
    const api = setup();
    api.on("PATCH", P, { body: { ...CSV, name: "Orders" } });
    const { user } = page(api);
    await menu(user);
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.keyboard("Orders{Enter}");
    expect(await screen.findByRole("heading", { level: 1, name: "Orders" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Actions for Orders" }));
    expect(api.callsTo("PATCH", P)[0]!.body).toEqual({ name: "Orders" });
  });

  it("Delete source goes to Sources", async () => {
    const api = setup();
    api.on("DELETE", P, { status: 204 });
    const { user } = page(api);
    await menu(user);
    await user.click(screen.getByRole("menuitem", { name: "Delete source" }));
    const dialog = await screen.findByRole("alertdialog");
    await waitFor(() => expect((within(dialog).getByRole("button", { name: "Delete source" }) as HTMLButtonElement).disabled).toBe(false));
    api.on("GET", S, { body: { sources: [] } });
    await user.click(within(dialog).getByRole("button", { name: "Delete source" }));
    await waitFor(() => expect(window.location.hash).toBe("#/sources"));
  });

  it("Replace file: the page stays, reads again and says Updated with the notice", async () => {
    const api = setup();
    const next = { ...CSV, replacedAt: "2026-12-27T12:00:00.000Z", dataset: { table: "shop", rowCount: 4112, columns: new Array(15).fill({}) } };
    api.on("POST", `${P}/csv/preview`, { body: { rows: 4112, previousRows: 10, columns: { kept: ["id"], retyped: [], added: [], removed: [] }, dashboards: [], affected: 0 } });
    api.on("PUT", `${P}/csv`, { body: { source: next, changes: { rows: 4112, previousRows: 10, columnsKept: 1, columnsRetyped: 0, columnsAdded: 0, columnsRemoved: 0, widgetsAffected: 0 }, dashboards: [] } });
    const { user } = page(api);
    await screen.findByRole("table", { name: "shop" });
    expect(meta()).toContain("Uploaded 12 Dec");
    await menu(user);
    await user.click(screen.getByRole("menuitem", { name: "Replace file" }));
    await screen.findByRole("dialog");
    await user.upload(screen.getByLabelText("CSV file", { selector: "input" }), new File(["id\n1\n"], "o.csv", { type: "text/csv" }));
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: /^Replace file/ }));
    expect(await screen.findByText("Replaced the file of Shop orders. 4,112 rows, 15 columns.")).toBeTruthy();
    expect(meta()).toContain("4,112 rows · 15 columns · Updated just now");
    expect(window.location.hash).toBe("#/sources/s2");
    await api.waitForCalls("GET", `${P}/schema`, 2);
    await api.waitForCalls("GET", `${P}/value-rules`, 2);
    await api.waitForCalls("GET", `${P}/row-rules`, 2);
  });
});

describe("Updated after a replacement", () => {
  it("on the card", async () => {
    renderApp(setup({ ...CSV, replacedAt: "2026-12-27T10:00:00.000Z" }), { hash: "#/sources", now: () => NOW });
    await screen.findByText("Shop orders");
    expect(document.querySelector(".pl-scard")!.textContent).toContain("Updated 2 h ago · Not used yet");
  });
});
