import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC } from "./helpers.js";

const SCHEMA = {
  namespace: "crm",
  truncated: false,
  tables: [
    {
      name: "leads",
      kind: "table",
      columns: [
        { name: "id", type: "number", nativeType: "integer", nullable: false, samples: [1, 2] },
        { name: "stage", type: "text", nativeType: "text", nullable: true, samples: ["x".repeat(50)] },
      ],
    },
  ],
};
const P = "/api/v1/sources/s1";

function setup(schema: unknown = SCHEMA) {
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", P, { body: SRC });
  api.on("GET", `${P}/schema`, typeof schema === "function" ? (schema as never) : { body: schema });
  return api;
}

describe("data overview", () => {
  it("tables", async () => {
    const api = setup();
    renderApp(api, { hash: "#/sources/s1" });
    expect(await screen.findByRole("heading", { name: "CRM" })).toBeTruthy();
    // the nested header: the link to the parent, the title, and the row of facts (no "⋯": the page has no action)
    expect(within(screen.getByRole("main")).getByRole("link", { name: "Sources" }).getAttribute("href")).toBe("#/sources");
    expect(screen.queryByRole("button", { name: /actions/i })).toBeNull();
    const sec = await screen.findByRole("region", { name: "leads (table)" });
    const rows = within(sec).getAllByRole("row").map((r) => within(r).queryAllByRole("cell").map((c) => c.textContent).join(" "));
    expect(rows).toContain("id number no");
    expect(rows).toContain("stage text yes");
    expect((await api.waitForCalls("GET", `${P}/schema`, 1))[0]?.query.has("samples")).toBe(false);
  });

  it("column widths (page-table-widths)", async () => {
    const schema = {
      ...SCHEMA,
      tables: [
        ...SCHEMA.tables,
        { name: "customer_events", kind: "table", columns: [{ name: "customer_lifetime_value_usd_total", type: "number", nativeType: "integer", nullable: false, samples: [] }] },
      ],
    };
    const api = setup(schema);
    const { user } = renderApp(api, { hash: "#/sources/s1" });
    const sec = await screen.findByRole("region", { name: "leads (table)" });
    const widths = (el: HTMLElement) => [...el.querySelectorAll("col")].map((c) => c.style.width);
    const tables = screen.getAllByRole("table");
    // no fill column: the table is as wide as its columns, and the tables share them (the longest name is 33 characters: 247 px)
    expect(widths(sec)).toEqual(["247px", "72px", "72px"]);
    expect(widths(tables[1]!.parentElement!)).toEqual(widths(sec));
    expect((tables[0] as HTMLElement).style.width).toBe("391px");
    expect(screen.getByRole("region", { name: "customer_events (table)" }).querySelectorAll("wbr").length).toBe(1);
    // Samples fills: it has no width of its own and the table keeps a minimum
    await user.click(screen.getByRole("switch", { name: "Show sample values" }));
    await screen.findAllByRole("columnheader", { name: "Samples" });
    const t = screen.getAllByRole("table")[0] as HTMLElement;
    expect(widths(t.parentElement!)[3]).toBe("");
    expect(t.style.width).toBe("");
    expect(t.style.minWidth).toBe("511px");
  });

  it("samples", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/sources/s1" });
    await screen.findByRole("region", { name: "leads (table)" });
    expect(screen.getByText(/Shown to editors and administrators, and only while "Send sample values" is on/)).toBeTruthy();
    const toggle = screen.getByRole("switch", { name: "Show sample values" });
    expect((toggle as HTMLInputElement).checked).toBe(false);
    expect(toggle.getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    await user.click(toggle);
    expect((toggle as HTMLInputElement).checked).toBe(true);
    await waitFor(() => expect(api.callsTo("GET", `${P}/schema`).at(-1)?.query.get("samples")).toBe("3"));
    expect(await screen.findByRole("columnheader", { name: "Samples" })).toBeTruthy();
    expect(screen.getByText("1, 2")).toBeTruthy();
    expect(screen.getByText(`${"x".repeat(40)}…`)).toBeTruthy();
  });

  it("a viewer is not offered sample values, which the server gives to editors and admins only", async () => {
    const api = setup();
    api.on("GET", "/api/v1/session", { body: { ok: true, version: "1", actor: { kind: "token", role: "viewer", label: "v" } } });
    renderApp(api, { hash: "#/sources/s1" });
    await screen.findByRole("region", { name: "leads (table)" });
    expect(screen.queryByRole("switch", { name: "Show sample values" })).toBeNull();
    expect(api.callsTo("GET", `${P}/schema`).every((c) => !c.query.has("samples"))).toBe(true);
  });

  it("truncated note", async () => {
    renderApp(setup({ ...SCHEMA, truncated: true }), { hash: "#/sources/s1" });
    expect(await screen.findByText("The list is cut: the source has more tables than are shown.")).toBeTruthy();
  });

  it("not found", async () => {
    const api = fakeApi();
    api.on("GET", P, { status: 404, body: { error: "source_not_found" } });
    api.on("GET", `${P}/schema`, { status: 404, body: { error: "source_not_found" } });
    renderApp(api, { hash: "#/sources/s1" });
    expect(await screen.findByRole("heading", { name: "Source not found" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to sources" })).toBeTruthy();
  });

  it("unreachable", async () => {
    const api = setup(() => ({ status: 502, body: { error: "source_unreachable" } }));
    const { user } = renderApp(api, { hash: "#/sources/s1" });
    expect((await screen.findByRole("alert")).textContent).toBe("The data source could not be reached.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(api.callsTo("GET", `${P}/schema`)).toHaveLength(2));
  });
});
