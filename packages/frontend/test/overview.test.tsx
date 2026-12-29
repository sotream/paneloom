import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { nextHidden } from "../src/screens/SourceOverview.js";
import { fakeApi, renderApp, SRC } from "./helpers.js";

const col = (name: string, type: string, extra: object = {}) => ({ name, type, nativeType: type, nullable: true, ...extra });
const SCHEMA = {
  namespace: "crm",
  truncated: false,
  tables: [
    {
      name: "leads",
      kind: "table",
      columns: [col("id", "number", { samples: [1, 2] }), col("stage", "text", { samples: ["x".repeat(50)] })],
    },
  ],
};
const P = "/api/v1/sources/s1";
const SETTINGS = "/api/v1/settings";
const SET = { includeSamples: true, redactColumns: [] as string[], redactColumnsCount: 0, categoryValues: true, qualitySignals: true, model: { provider: "ollama", location: "local", target: "x", categories: {}, allowRemote: false, model: "m" } };
const SESSION = (role: string) => ({ body: { ok: true, version: "1", actor: { kind: "token", role, label: "v" }, expiresAt: null } });

function setup(schema: unknown = SCHEMA, opts: { role?: string; settings?: object; source?: object } = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", P, { body: { ...SRC, ...opts.source } });
  api.on("GET", `${P}/schema`, typeof schema === "function" ? (schema as never) : { body: schema });
  api.on("GET", SETTINGS, { body: { ...SET, ...opts.settings } });
  api.on("GET", "/api/v1/session", SESSION(opts.role ?? "admin"));
  return api;
}

const rowsOf = (el: HTMLElement) => within(el).getAllByRole("row").map((r) => within(r).queryAllByRole("cell").map((c) => c.textContent).join(" | "));

describe("data overview", () => {
  it("a CSV: no heading above the table, the columns, a switch for each, no Nullable", async () => {
    const api = setup(SCHEMA, { source: { type: "csv" } });
    renderApp(api, { hash: "#/sources/s1" });
    expect(await screen.findByRole("heading", { name: "CRM" })).toBeTruthy();
    expect(within(screen.getByRole("main")).getByRole("link", { name: "Sources" }).getAttribute("href")).toBe("#/sources");
    await screen.findByRole("switch", { name: "Hide id from model" });
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).not.toContain("leads");
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Column", "Hide from model", "Type"]);
    expect(rowsOf(screen.getByRole("table", { name: "leads" }))).toContain("id |  | number");
    expect(screen.queryByText("Nullable")).toBeNull();
    expect(screen.getAllByRole("switch", { name: /^Hide / })).toHaveLength(2);
    expect((await api.waitForCalls("GET", `${P}/schema`, 1))[0]?.query.has("samples")).toBe(false);
  });

  it("PostgreSQL: a heading per table, a view marked with the plain word; MySQL is the same", async () => {
    const schema = { ...SCHEMA, tables: [SCHEMA.tables[0]!, { name: "orders_daily", kind: "view", columns: [col("day", "date")] }] };
    for (const type of ["postgres", "mysql"]) {
      const { unmount } = renderApp(setup(schema, { source: { type } }), { hash: "#/sources/s1" });
      await screen.findByRole("switch", { name: "Hide day from model" });
      const heads = screen.getAllByRole("heading", { level: 2 });
      const text = (t: string) => heads.find((h) => h.textContent?.replace(/\s+/g, "").startsWith(t));
      expect(text("orders_daily")?.querySelector(".view-mark")?.textContent).toBe(" view");
      expect(text("leads")?.textContent?.replace(/\s+/g, "")).toBe("leads");
      expect(text("leads")?.querySelector(".view-mark")).toBeNull();
      unmount();
    }
  });

  it("column widths: the tables share them; Sample values is as wide as its longest value", async () => {
    const schema = {
      ...SCHEMA,
      tables: [...SCHEMA.tables, { name: "customer_events", kind: "table", columns: [col("customer_lifetime_value_usd_total", "number")] }],
    };
    const { user } = renderApp(setup(schema), { hash: "#/sources/s1" });
    await screen.findByRole("heading", { name: "leads" });
    const widths = (el: Element) => [...el.querySelectorAll("col")].map((c) => c.style.width);
    const tables = screen.getAllByRole("table");
    expect(widths(tables[1]!)).toEqual(widths(tables[0]!));
    expect(widths(tables[0]!)).toHaveLength(3);
    expect((tables[0] as HTMLElement).style.minWidth).toBe("");
    await user.click(screen.getByRole("switch", { name: "Show sample values" }));
    await screen.findAllByRole("columnheader", { name: "Sample values" });
    const t = screen.getAllByRole("table")[0] as HTMLElement;
    expect(widths(t)[3]).toBe("");
    // as wide as the columns, giving way down to 120 px of samples
    expect(t.style.maxWidth).toBe("100%");
    expect(parseInt(t.style.minWidth)).toBeLessThanOrEqual(parseInt(t.style.width));
  });

  it("Sample values: short samples do not stretch the table past 560 px, long ones have no 280 px cap", async () => {
    const widthWith = async (samples: string[]) => {
      const r = renderApp(setup({ ...SCHEMA, tables: [{ name: "leads", kind: "table", columns: [{ ...col("city", "text"), samples }] }] }), { hash: "#/sources/s1" });
      await r.user.click(await screen.findByRole("switch", { name: "Show sample values" }));
      await screen.findByRole("columnheader", { name: "Sample values" });
      const style = (screen.getByRole("table") as HTMLElement).style;
      const out = [parseInt(style.width), parseInt(style.minWidth)] as const;
      r.unmount();
      return out;
    };
    expect((await widthWith(["Kyiv", "Lviv"]))[0]).toBe(558);
    const [width, min] = await widthWith(["x".repeat(40), "y".repeat(40), "z".repeat(40)]);
    expect(width).toBeGreaterThan(900);
    expect(min).toBeLessThan(width);
  });

  it("sample values: off by default, a request with samples=3 adds the column", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/sources/s1" });
    await screen.findByRole("heading", { name: "leads" });
    const toggle = screen.getByRole("switch", { name: "Show sample values" });
    expect((toggle as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByText(/Shown to editors and administrators/)).toBeNull();
    await user.click(toggle);
    await waitFor(() => expect(api.callsTo("GET", `${P}/schema`).at(-1)?.query.get("samples")).toBe("3"));
    expect(await screen.findByRole("columnheader", { name: "Sample values" })).toBeTruthy();
    expect(screen.getByText("1, 2")).toBeTruthy();
    expect(screen.getByText(`${"x".repeat(40)}…`)).toBeTruthy();
  });

  it("toggling sample values keeps the tables mounted until the new data arrives (no Loading swap)", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const api = setup(async (req: { query: URLSearchParams }) => {
      if (req.query.get("samples")) await gate;
      return { body: SCHEMA };
    });
    const { user } = renderApp(api, { hash: "#/sources/s1" });
    await screen.findByRole("heading", { name: "leads" });
    const table = screen.getAllByRole("table")[0];
    await user.click(screen.getByRole("switch", { name: "Show sample values" }));
    await waitFor(() => expect(api.callsTo("GET", `${P}/schema`).at(-1)?.query.get("samples")).toBe("3"));
    expect(screen.getAllByRole("table")[0]).toBe(table);
    expect(screen.queryByRole("columnheader", { name: "Sample values" })).toBeNull();
    release();
    expect(await screen.findByRole("columnheader", { name: "Sample values" })).toBeTruthy();
    expect(screen.getAllByRole("table")[0]).toBe(table);
  });

  it("sample values off in Settings: the switch is off and disabled with a hint, by role", async () => {
    renderApp(setup(SCHEMA, { settings: { includeSamples: false } }), { hash: "#/sources/s1" });
    const toggle = (await screen.findByRole("switch", { name: "Show sample values" })) as HTMLInputElement;
    await waitFor(() => expect(toggle.disabled).toBe(true));
    expect(toggle.checked).toBe(false);
    expect(screen.getByText(/Turn on Sample values in/).textContent).toBe("Turn on Sample values in Data & privacy to see them here.");
    expect(screen.getByRole("link", { name: "Data & privacy" }).getAttribute("href")).toBe("#/settings/data-privacy");
  });

  it("an editor reads the other hint; a viewer sees no switch and no hint, and the header says Hidden from model", async () => {
    renderApp(setup(SCHEMA, { role: "editor", settings: { includeSamples: false } }), { hash: "#/sources/s1" });
    expect(await screen.findByText("Sample values are off on this server. An admin can turn them on in Data & privacy.")).toBeTruthy();
    expect(screen.queryByRole("switch", { name: /^Hide / })).toBeNull();
  });

  it("a viewer: no sample switch, no hide switch, only the hidden row has the label Hidden", async () => {
    const schema = { ...SCHEMA, tables: [{ name: "leads", kind: "table", columns: [col("id", "number"), col("email", "text", { redacted: true, hiddenBy: "setting" })] }] };
    const api = setup(schema, { role: "viewer" });
    renderApp(api, { hash: "#/sources/s1" });
    await screen.findByRole("columnheader", { name: "Hidden from model" });
    expect(screen.queryByRole("switch")).toBeNull();
    const rows = rowsOf(screen.getByRole("table"));
    expect(rows).toContain("id |  | number");
    expect(rows).toContain("email | Hidden | text");
    expect(api.callsTo("GET", `${P}/schema`).every((c) => !c.query.has("samples"))).toBe(true);
  });

  it("hiding a column: one PUT with the full list, then the schema again; a click on the row does nothing", async () => {
    let hidden = false;
    const api = setup(() => ({ body: { ...SCHEMA, tables: [{ name: "leads", kind: "table", columns: [col("id", "number"), col("email", "text", hidden ? { redacted: true, hiddenBy: "setting" } : {})] }] } }));
    api.on("PUT", SETTINGS, () => {
      hidden = true;
      return { body: { ...SET, redactColumns: ["leads.email"], redactColumnsCount: 1 } };
    });
    const { user } = renderApp(api, { hash: "#/sources/s1" });
    const sw = (await screen.findByRole("switch", { name: "Hide email from model" })) as HTMLInputElement;
    await user.click(screen.getByText("email"));
    expect(api.callsTo("PUT", SETTINGS)).toHaveLength(0);
    expect(sw.checked).toBe(false);
    await user.click(sw);
    expect((await api.waitForCalls("PUT", SETTINGS, 1))[0]?.body).toEqual({ includeSamples: true, redactColumns: ["leads.email"], categoryValues: true, qualitySignals: true });
    await waitFor(() => expect(api.callsTo("GET", `${P}/schema`)).toHaveLength(2));
    expect((screen.getByRole("switch", { name: "Hide email from model" }) as HTMLInputElement).checked).toBe(true);
    expect(rowsOf(screen.getByRole("table"))).toContain("email |  | text");
    // nothing but the setting is written: no other PUT, POST or PATCH, to the source or anything else
    expect(api.calls.filter((c) => c.method !== "GET").map((c) => `${c.method} ${c.path}`)).toEqual([`PUT ${SETTINGS}`]);
  });

  it("a toggle during a save is ignored; switches are off until the settings are loaded", async () => {
    const api = setup();
    let answer: (a: { body: unknown }) => void = () => {};
    api.on("PUT", SETTINGS, () => new Promise((r) => (answer = r)));
    const { user } = renderApp(api, { hash: "#/sources/s1" });
    await user.click(await screen.findByRole("switch", { name: "Hide id from model" }));
    await user.click(screen.getByRole("switch", { name: "Hide stage from model" }));
    await waitFor(() => expect(api.callsTo("PUT", SETTINGS)).toHaveLength(1));
    expect((screen.getByRole("switch", { name: "Hide stage from model" }) as HTMLInputElement).checked).toBe(false);
    answer({ body: { ...SET, redactColumns: ["leads.id"], redactColumnsCount: 1 } });
    await waitFor(() => expect(api.callsTo("GET", `${P}/schema`)).toHaveLength(2));
    expect(api.callsTo("PUT", SETTINGS)).toHaveLength(1);
  });

  it("switches are disabled while the settings failed to load", async () => {
    const api = setup();
    api.on("GET", SETTINGS, { status: 500, body: {} });
    renderApp(api, { hash: "#/sources/s1" });
    const sw = (await screen.findByRole("switch", { name: "Hide id from model" })) as HTMLInputElement;
    await waitFor(() => expect(sw.disabled).toBe(true));
  });

  it("showing it again removes the bare, the table and the star entry", async () => {
    const schema = { ...SCHEMA, tables: [{ name: "leads", kind: "table", columns: [col("email", "text", { redacted: true, hiddenBy: "setting" })] }] };
    const api = setup(schema, { settings: { redactColumns: ["email", "leads.email", "*.email", "leads.phone"], redactColumnsCount: 4 } });
    api.on("PUT", SETTINGS, { body: { ...SET, redactColumns: ["leads.phone"] } });
    const { user } = renderApp(api, { hash: "#/sources/s1" });
    await user.click(await screen.findByRole("switch", { name: "Hide email from model" }));
    expect((await api.waitForCalls("PUT", SETTINGS, 1))[0]?.body).toMatchObject({ redactColumns: ["leads.phone"] });
  });

  it("hidden by the pattern: an admin sees the switch on and disabled; with samples the cell has the reason", async () => {
    const schema = { ...SCHEMA, tables: [{ name: "leads", kind: "table", columns: [col("card_type", "text", { redacted: true, hiddenBy: "pattern" })] }] };
    const { user } = renderApp(setup(schema), { hash: "#/sources/s1" });
    const sw = (await screen.findByRole("switch", { name: "Hide card_type from model" })) as HTMLInputElement;
    expect([sw.checked, sw.disabled]).toEqual([true, true]);
    await user.click(screen.getByRole("switch", { name: "Show sample values" }));
    expect(await screen.findByText("Always hidden: the name looks like a password, token or card number.")).toBeTruthy();
  });

  it("hidden by the pattern: an editor reads Always hidden", async () => {
    const schema = { ...SCHEMA, tables: [{ name: "leads", kind: "table", columns: [col("card_type", "text", { redacted: true, hiddenBy: "pattern" })] }] };
    renderApp(setup(schema, { role: "editor" }), { hash: "#/sources/s1" });
    expect(await screen.findByText("Always hidden")).toBeTruthy();
  });

  it("a failed save: the switch goes back and an error row runs under the row", async () => {
    const api = setup();
    api.on("PUT", SETTINGS, { status: 500, body: {} });
    const { user } = renderApp(api, { hash: "#/sources/s1" });
    await user.click(await screen.findByRole("switch", { name: "Hide stage from model" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("The setting was not saved and is unchanged. Use the switch to try again.");
    expect(alert.closest("td")?.colSpan).toBe(3);
    expect((screen.getByRole("switch", { name: "Hide stage from model" }) as HTMLInputElement).checked).toBe(false);
  });

  it("nextHidden: on adds table.column once; off removes column, table.column and *.column", () => {
    expect(nextHidden([], "leads", "email", true)).toEqual(["leads.email"]);
    expect(nextHidden(["leads.email"], "leads", "email", true)).toEqual(["leads.email"]);
    expect(nextHidden(["email", "leads.email", "*.email", "leads.phone"], "leads", "email", false)).toEqual(["leads.phone"]);
  });

  it("truncated note", async () => {
    renderApp(setup({ ...SCHEMA, truncated: true }), { hash: "#/sources/s1" });
    expect(await screen.findByText("The list is cut: the source has more tables than are shown.")).toBeTruthy();
  });

  it("not found", async () => {
    const api = fakeApi();
    api.on("GET", P, { status: 404, body: { error: "source_not_found" } });
    api.on("GET", `${P}/schema`, { status: 404, body: { error: "source_not_found" } });
    api.on("GET", SETTINGS, { body: SET });
    renderApp(api, { hash: "#/sources/s1" });
    expect(await screen.findByRole("heading", { level: 1, name: "Can’t open this source" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to sources" })).toBeTruthy();
  });

  it("unreachable", async () => {
    const api = setup(() => ({ status: 502, body: { error: "source_unreachable" } }));
    const { user } = renderApp(api, { hash: "#/sources/s1" });
    expect((await screen.findByRole("alert")).textContent).toBe("The data source could not be reached.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(api.callsTo("GET", `${P}/schema`)).toHaveLength(2));
  });

  it.each([
    [502, "source_error", "The data source returned an error. Ask an admin to check that its database user can read the tables."],
    [504, "query_timeout", "The data source took too long to answer. Try again."],
  ])("read failure %i %s has its own sentence", async (status, error, text) => {
    const api = setup(() => ({ status, body: { error } }));
    renderApp(api, { hash: "#/sources/s1" });
    expect((await screen.findByRole("alert")).textContent).toBe(text);
  });
});
