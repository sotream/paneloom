import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { copyTitle } from "../src/screens/dashboard-header.js";

const REC = { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: D };
const NOW = Date.parse("2026-10-03T10:00:00.000Z");

function setup(role = "editor") {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role, label: "Ada" } } });
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/dashboards/d1", { body: REC });
  for (const w of D.widgets) {
    api.on("POST", `/api/v1/dashboards/d1/widgets/${w.id}/run`, { body: { columns: [], rows: [], rowCount: 0, truncated: false, durationMs: 1, sql: "SELECT 1", params: [] } });
  }
  return api;
}

const open = async (user: ReturnType<typeof renderApp>["user"]) => {
  await user.click(await screen.findByRole("button", { name: "Dashboard actions" }));
};

describe("the dashboard page header", () => {
  it("has the back link, the title, the metadata row and the menu", async () => {
    renderApp(setup(), { hash: "#/dashboards/d1", now: () => NOW });
    const h1 = await screen.findByRole("heading", { level: 1, name: "CRM overview" });
    expect(within(screen.getByRole("main")).getByRole("link", { name: "Dashboards" }).getAttribute("href")).toBe("#/dashboards");
    const meta = h1.closest("main")!.querySelector(".pl-page-header__meta")!;
    expect(meta.textContent).toBe(`CRM · ${D.widgets.length} widgets · Updated 2 days ago`);
    // top to bottom: the link, the title with the ⋯ button at its right, the meta row (the nested page header)
    const order = [...h1.closest("main")!.querySelectorAll(".pl-page-header__back, h1, .pl-menu__button, .pl-page-header__meta")].map((e) => (e.tagName === "H1" ? "h1" : e.className.split(" ")[0]));
    expect(order).toEqual(["pl-page-header__back", "h1", "pl-icon-button", "pl-page-header__meta"]);
    expect(h1.closest(".pl-page-header")!.classList.contains("pl-page-header--nested")).toBe(true);
  });

  it("the menu, in order: Copy link, Copy for AI, Email report…, a divider, Rename, Duplicate, Version history, a divider, Delete dashboard", async () => {
    const { user } = renderApp(setup());
    window.location.hash = "#/dashboards/d1";
    await open(user);
    const items = screen.getAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual(["Copy link", "Copy for AI", "Email report…", "Rename", "Duplicate", "Version history", "Delete dashboard"]);
    expect(items[6]!.className).toContain("pl-menu-item--danger");
    const kids = [...screen.getByRole("menu").children].map((k) => (k.getAttribute("role") === "separator" ? "|" : k.textContent));
    expect(kids).toEqual(["Copy link", "Copy for AI", "Email report…", "|", "Rename", "Duplicate", "Version history", "|", "Delete dashboard"]);
  });

  it("a viewer's menu has Copy link and Copy for AI, a divider, and Version history: no Email report…, Rename, Duplicate or Delete", async () => {
    const { user } = renderApp(setup("viewer"), { hash: "#/dashboards/d1" });
    await open(user);
    const kids = [...screen.getByRole("menu").children].map((k) => (k.getAttribute("role") === "separator" ? "|" : k.textContent));
    expect(kids).toEqual(["Copy link", "Copy for AI", "|", "Version history"]);
  });

  it("Email report… opens the report dialog with this dashboard chosen; Dashboard is read-only, Name has its hint, Create report is disabled and nothing is sent", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [{ ...REC, id: "d0", title: "Another", level: "edit", layout: [{ x: 0, y: 0, w: 3, h: 2, type: "KpiCard" }], widgetCount: 1 }, { ...REC, level: "edit", layout: [{ x: 0, y: 0, w: 3, h: 2, type: "KpiCard" }], widgetCount: 4 }] } });
    api.on("GET", "/api/v1/webhooks", { body: { webhooks: [] } });
    api.on("GET", "/api/v1/settings", { body: { includeSamples: false, redactColumns: [], categoryValues: false, qualitySignals: true, model: { provider: "ollama", location: "local", target: "x", categories: {}, allowRemote: false, model: "m" }, jobs: { email: { available: true, allowedDomains: [] }, webhooks: { available: false, allowedHosts: [] }, minPeriodMinutes: 5 } } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Email report…" }));
    const dialog = await screen.findByRole("dialog", { name: "Email report" });
    const dash = within(dialog).getByLabelText("Dashboard") as HTMLInputElement;
    expect(dash.tagName).toBe("INPUT");
    expect(dash.readOnly).toBe(true);
    expect(dash.disabled).toBe(false);
    expect(dash.value).toBe(REC.title);
    expect(within(dialog).queryByRole("combobox", { name: "Dashboard" })).toBeNull();
    const name = within(dialog).getByLabelText("Name") as HTMLInputElement;
    expect(name.value).toBe("");
    expect(name.placeholder).toBe("e.g. Weekly sales summary");
    const create = within(dialog).getByRole("button", { name: "Create report" }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    await user.type(name, "  ");
    expect(create.disabled).toBe(true);
    expect(name.placeholder).toBe("e.g. Weekly sales summary");
    await user.type(name, "M");
    expect(create.disabled).toBe(false);
    expect(within(dialog).queryByRole("radio", { name: "All KPI cards" })).not.toBeNull();
    expect(within(dialog).queryByText("Preview email")).toBeNull();
    expect(api.calls.some((c) => c.method === "POST" && /\/reports/.test(c.path))).toBe(false);
  });

  it("Rename: Enter saves a new version with PUT, Escape cancels", async () => {
    const api = setup();
    api.on("PUT", "/api/v1/dashboards/d1", (c) => ({ body: { ...REC, version: 4, title: (c.body as { dashboard: { title: string } }).dashboard.title, dashboard: (c.body as { dashboard: unknown }).dashboard } }));
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const input = (await screen.findByLabelText("Dashboard title")) as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Dashboard title")).toBeNull();
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.clear(await screen.findByLabelText("Dashboard title"));
    await user.type(screen.getByLabelText("Dashboard title"), "Sales{Enter}");
    expect(await screen.findByRole("heading", { level: 1, name: "Sales" })).toBeTruthy();
    const call = (await api.waitForCalls("PUT", "/api/v1/dashboards/d1", 1))[0]!;
    expect(call.body).toMatchObject({ baseVersion: 3, dashboard: { title: "Sales" } });
  });

  it("Duplicate: stores a copy with the same source and content, titled '<title> (copy)', and opens it", async () => {
    const api = setup();
    api.on("POST", "/api/v1/dashboards", (c) => ({ status: 201, body: { ...REC, id: "d2", version: 1, title: (c.body as { dashboard: { title: string } }).dashboard.title } }));
    api.on("GET", "/api/v1/dashboards/d2", { body: { ...REC, id: "d2", version: 1, title: "CRM overview (copy)", dashboard: { ...D, title: "CRM overview (copy)" } } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Duplicate" }));
    await waitFor(() => expect(window.location.hash).toBe("#/dashboards/d2"));
    const call = (await api.waitForCalls("POST", "/api/v1/dashboards", 1))[0]!;
    expect(call.body).toEqual({ sourceId: "s1", dashboard: { ...D, title: "CRM overview (copy)" } });
    expect(await screen.findByRole("heading", { level: 1, name: "CRM overview (copy)" })).toBeTruthy();
  });

  it("the copy's title is cut to the title limit", () => {
    expect(copyTitle("a".repeat(120))).toBe(`${"a".repeat(113)} (copy)`);
    expect(copyTitle("Shop sales")).toBe("Shop sales (copy)");
  });

  it("Copy link says Copied in the item", async () => {
    const { user } = renderApp(setup(), { hash: "#/dashboards/d1" });
    let written = "";
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => void (written = t) } });
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Copy link" }));
    expect(await screen.findByRole("menuitem", { name: "Copied" })).toBeTruthy();
    expect(written).toMatch(/#\/dashboards\/d1$/);
  });

  const ENTRY = (version: number, reason: string, createdAt: string, extra: object = {}) => ({ version, reason, createdAt, widgetId: null, change: null, ...extra });
  /** A list in the designer's order: two versions today, one yesterday, one this year, one last year. */
  const MANY = [
    ENTRY(7, "save", "2026-10-03T08:00:00.000Z"),
    ENTRY(6, "edit", "2026-10-03T06:00:00.000Z", { request: "Sort by revenue" }),
    ENTRY(5, "revert", "2026-10-02T10:00:00.000Z"),
    ENTRY(4, "save", "2026-09-30T10:00:00.000Z", { widgetId: D.widgets[0]!.id, change: { widgetId: D.widgets[0]!.id, action: "undo", field: "title" } }),
    ENTRY(1, "create", "2025-11-15T10:00:00.000Z"),
  ];
  const openHistory = async (api: ReturnType<typeof setup>, versions: object[], access?: { level: string }) => {
    if (access) api.on("GET", "/api/v1/dashboards/d1", { body: { ...REC, access } });
    api.on("GET", "/api/v1/dashboards/d1/versions", { body: { versions } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1", now: () => NOW });
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Version history" }));
    return { user, d: await screen.findByRole("dialog", { name: "Version history" }) };
  };
  const rowsOf = (d: HTMLElement) => [...d.querySelectorAll(".pl-version-row")].map((r) => [r.querySelector(".pl-version-row__text")?.textContent, r.querySelector(".pl-version-row__end")?.textContent]);

  it("state A: one version is the current row, with no Restore and no footer, and focus on Close", async () => {
    const { d } = await openHistory(setup(), [ENTRY(1, "create", "2026-10-03T08:00:00.000Z")]);
    expect(within(d).getByRole("heading", { level: 3 }).textContent).toBe("Today");
    expect(rowsOf(d)).toEqual([["Created", "Current"]]);
    expect(within(d).queryByRole("button", { name: "Restore" })).toBeNull();
    expect(within(d).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Close"]);
    expect(d.querySelector(".pl-dialog__footer")).toBeNull();
    expect(document.activeElement).toBe(within(d).getByRole("button", { name: "Close" }));
  });

  it("state B: groups by day newest first, the first row is current, the others have Restore; the scrim closes it", async () => {
    const { user, d } = await openHistory(setup(), MANY);
    expect(within(d).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Today", "Yesterday", "30 Sep", "15 Nov 2025"]);
    expect(rowsOf(d)).toEqual([
      ["Saved", "Current"],
      ['Refined: "Sort by revenue"', "Restore"],
      ["Restored an earlier version", "Restore"],
      ['Undid "Title"', "Restore"],
      ["Created", "Restore"],
    ]);
    expect([...d.querySelectorAll(".pl-version-row__meta")].map((m) => m.textContent)).toEqual([expect.stringMatching(/^\d\d:\d\d$/), expect.stringMatching(/^AI · \d\d:\d\d$/), expect.stringMatching(/^\d\d:\d\d$/), expect.stringMatching(/^\d\d:\d\d$/), expect.stringMatching(/^\d\d:\d\d$/)]);
    const scrim = d.parentElement as HTMLElement;
    await user.pointer([{ keys: "[MouseLeft>]", target: scrim }, { keys: "[/MouseLeft]", target: scrim }]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("state C: Restore sends the revert at once (no confirmation); that button reads Restoring… and the others are disabled; Escape closes", async () => {
    const api = setup();
    let release!: () => void;
    api.on("POST", "/api/v1/dashboards/d1/revert", () => new Promise((r) => { release = () => r({ body: { ...REC, version: 8 } }); }));
    const { user, d } = await openHistory(api, MANY);
    await user.click(within(d).getAllByRole("button", { name: "Restore" })[1]!);
    expect((await api.waitForCalls("POST", "/api/v1/dashboards/d1/revert", 1))[0]?.body).toEqual({ toVersion: 5 });
    const buttons = within(d).getAllByRole("button").filter((b) => b.closest(".pl-version-row")) as HTMLButtonElement[];
    expect(buttons.map((b) => [b.textContent, b.disabled])).toEqual([["Restore", true], ["Restoring…", true], ["Restore", true], ["Restore", true]]);
    expect(screen.getByRole("dialog", { name: "Version history" })).toBeTruthy();
    release();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a restore that works shows the new current row at the top and enables the buttons", async () => {
    const api = setup();
    api.on("POST", "/api/v1/dashboards/d1/revert", { body: { ...REC, version: 8 } });
    const { user, d } = await openHistory(api, MANY);
    api.on("GET", "/api/v1/dashboards/d1/versions", { body: { versions: [ENTRY(8, "revert", "2026-10-03T10:00:00.000Z"), ...MANY.map((e) => e)] } });
    await user.click(within(d).getAllByRole("button", { name: "Restore" })[0]!);
    await waitFor(() => expect(rowsOf(d)[0]).toEqual(["Restored an earlier version", "Current"]));
    expect(within(d).queryByText("Couldn’t restore this version")).toBeNull();
    expect((within(d).getAllByRole("button", { name: "Restore" }) as HTMLButtonElement[]).every((b) => !b.disabled)).toBe(true);
  });

  it("state F: the restored row reads Restored in place of the button, and focus goes to Close", async () => {
    const api = setup();
    api.on("POST", "/api/v1/dashboards/d1/revert", { body: { ...REC, version: 8 } });
    const { user, d } = await openHistory(api, MANY);
    api.on("GET", "/api/v1/dashboards/d1/versions", { body: { versions: [ENTRY(8, "revert", "2026-10-03T10:00:00.000Z", { restoredFrom: { version: 5, createdAt: "2026-10-02T10:00:00.000Z" }, restoredUnchanged: true }), ...MANY.map((e) => e)] } });
    await user.click(within(d).getAllByRole("button", { name: "Restore" })[1]!);
    await waitFor(() => expect(rowsOf(d)[0]?.[1]).toBe("Current"));
    expect(rowsOf(d).filter((r) => r[1] === "Restored")).toHaveLength(1);
    await waitFor(() => expect(document.activeElement).toBe(within(d).getByRole("button", { name: "Close" })));
  });

  it("state D: a failed restore puts the error Notice first in the body, keeps the list usable, and the next restore removes it", async () => {
    const api = setup();
    api.on("POST", "/api/v1/dashboards/d1/revert", { status: 500, body: { error: "x" } });
    const { user, d } = await openHistory(api, MANY);
    await user.click(within(d).getAllByRole("button", { name: "Restore" })[0]!);
    const body = d.querySelector(".pl-dialog__body")!;
    await waitFor(() => expect(body.firstElementChild?.textContent).toContain("Couldn’t restore this version"));
    expect(body.firstElementChild?.textContent).toContain("The dashboard wasn’t changed. Check your connection and try again.");
    expect((within(d).getAllByRole("button", { name: "Restore" }) as HTMLButtonElement[]).every((b) => !b.disabled)).toBe(true);
    api.on("POST", "/api/v1/dashboards/d1/revert", () => new Promise(() => {}));
    await user.click(within(d).getAllByRole("button", { name: "Restore" })[0]!);
    await waitFor(() => expect(within(d).queryByText("Couldn’t restore this version")).toBeNull());
  });

  it("rows show who and when, and a revert says which version it restored", async () => {
    const { d } = await openHistory(setup(), [
      ENTRY(5, "revert", "2026-10-03T09:00:00.000Z", { actor: { you: true, label: "Ada" }, restoredFrom: { version: 2, createdAt: "2025-11-15T10:00:00.000Z" } }),
      ENTRY(4, "save", "2026-10-03T08:00:00.000Z", { actor: { you: false, label: "Ana" } }),
      ENTRY(3, "save", "2026-10-03T07:00:00.000Z", { actor: null }),
      ENTRY(2, "edit", "2026-10-03T06:00:00.000Z", { actor: { you: true, label: "Ada" }, request: "x" }),
      ENTRY(1, "revert", "2026-10-03T05:00:00.000Z", { actor: null, restoredFrom: null }),
    ]);
    const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
    expect([...d.querySelectorAll(".pl-version-row__meta")].map((m) => m.textContent)).toEqual([`You · ${time("2026-10-03T09:00:00.000Z")}`, `Ana · ${time("2026-10-03T08:00:00.000Z")}`, time("2026-10-03T07:00:00.000Z"), `AI · ${time("2026-10-03T06:00:00.000Z")}`, time("2026-10-03T05:00:00.000Z")]);
    expect(rowsOf(d).map((r) => r[0])).toEqual([`Restored the version from 15 Nov 2025, ${time("2025-11-15T10:00:00.000Z")}`, "Saved", "Saved", 'Refined: "x"', "Restored an earlier version"]);
  });

  it("a holder below edit sees no Restore; Current stays and every row keeps its right area", async () => {
    const { d } = await openHistory(setup("viewer"), MANY, { level: "view" });
    expect(within(d).queryByRole("button", { name: "Restore" })).toBeNull();
    expect(rowsOf(d).map((r) => r[1])).toEqual(["Current", "", "", "", ""]);
    expect(d.querySelectorAll(".pl-version-row__end")).toHaveLength(5);
  });

  it("a holder of edit has Restore", async () => {
    const { d } = await openHistory(setup(), MANY, { level: "edit" });
    expect(within(d).getAllByRole("button", { name: "Restore" })).toHaveLength(4);
  });

  it("a phone: a dialog of type list with one-line rows (the 375 px box is measured by the layout check)", async () => {
    window.innerWidth = 375;
    const { d } = await openHistory(setup(), MANY);
    expect(d.getAttribute("data-type")).toBe("list");
    expect(d.querySelectorAll(".pl-version-row__text")).toHaveLength(5);
  });

  it("Delete dashboard asks, deletes and goes to the list", async () => {
    const api = setup();
    api.on("DELETE", "/api/v1/dashboards/d1", { status: 204 });
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Delete dashboard" }));
    const d = screen.getByRole("alertdialog", { name: "Delete “CRM overview”?" });
    expect(document.getElementById(d.getAttribute("aria-describedby")!)!.textContent).toBe("The dashboard and its version history will be deleted. This can’t be undone.");
    expect(within(d).getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual(["Close", "Cancel", "Delete dashboard"]);
    expect(document.activeElement).toBe(within(d).getByRole("button", { name: "Cancel" }));
    await user.click(within(d).getByRole("button", { name: "Delete dashboard" }));
    await waitFor(() => expect(window.location.hash).toBe("#/dashboards"));
    await waitFor(() => expect(api.callsTo("DELETE", "/api/v1/dashboards/d1")).toHaveLength(1));
  });
});

describe("Copy for AI on the dashboard", () => {
  const OPEN = "Help me understand and check this dashboard. The query and schema of each widget are below; no data is included.";
  const STAGE = { id: "stage-filter", component: "Filter", props: { label: "Stage", control: "select" }, query: { source: "crm", table: "leads", measures: [], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 }, layout: { col: 0, row: 7, w: 3, h: 1 } };
  const copyPath = (id: string) => `/api/v1/dashboards/d1/widgets/${id}/copy`;
  const titleOfWidget = (w: (typeof D.widgets)[number]) => (w.props as { title: string }).title;
  const texts = (w: (typeof D.widgets)[number], filters: string[]) => ({
    forAi: "unused",
    sql: "SELECT 1",
    parts: { opening: OPEN, requests: ["Request: Leads per month"], filters, widget: `Widget: ${titleOfWidget(w)}\nSQL:\nSELECT 1\n\nSource: CRM\n\nSchema:\ntable leads`, source: "CRM", schema: "table leads" },
  });
  /** The widgets of the dashboard, with a Stage filter; each copy answers, or fails with a status; `gate` holds the answers back. */
  function serve(opts: { fail?: Record<string, number>; gate?: Promise<void>; role?: string } = {}) {
    const api = setup(opts.role);
    api.on("GET", "/api/v1/dashboards/d1", { body: { ...REC, dashboard: { ...D, widgets: [...D.widgets, STAGE] } } });
    api.on("POST", "/api/v1/dashboards/d1/widgets/stage-filter/run", { body: { columns: [{ alias: "stage", kind: "dimension", type: "text" }], rows: [{ stage: "won" }, { stage: "lost" }], rowCount: 2, truncated: false, durationMs: 1, sql: "x", params: [] } });
    for (const w of D.widgets) {
      api.on("POST", copyPath(w.id), async (call) => {
        await opts.gate;
        const status = opts.fail?.[w.id];
        if (status) return { status, body: { error: "boom", message: "connect failed for the source, details withheld-in-test" } };
        const chosen = (call.body as { filters?: { value: string }[] } | undefined)?.filters ?? [];
        return { body: texts(w, chosen.length > 0 ? [`Stage is ${chosen[0]!.value}`] : []) };
      });
    }
    return api;
  }
  /** A clipboard with `writeText` only (no `ClipboardItem`, as in jsdom): the text lands in `out.text`. */
  function textClipboard() {
    const out = { text: undefined as string | undefined, writes: 0 };
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => void ((out.text = t), out.writes++) } });
    return out;
  }
  afterEach(() => vi.unstubAllGlobals());

  it("says the title, the opening and the request once, 'No filters applied', then each widget, in order", async () => {
    const { user } = renderApp(serve(), { hash: "#/dashboards/d1" });
    const out = textClipboard();
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Copy for AI" }));
    expect(await screen.findByRole("menuitem", { name: "Copied" })).toBeTruthy();
    const t = out.text!;
    expect(t.split("\n")[0]).toBe("Dashboard: CRM overview");
    expect(t.split(OPEN)).toHaveLength(2);
    expect(t.split("Request: Leads per month")).toHaveLength(2);
    expect(t).toContain("\nNo filters applied\n");
    const blocks = t.split("\n\n---\n\n");
    expect(blocks).toHaveLength(D.widgets.length);
    expect(blocks.map((b) => /Widget: (.*)/.exec(b)![1])).toEqual(D.widgets.map(titleOfWidget));
    expect(blocks[0]).toContain("No filters applied\n\nSource: CRM\n\nSchema:\ntable leads\n\nWidget: Leads");
    expect(t.split("Source: CRM")).toHaveLength(2);
    expect(t).not.toContain("Filter widget");
  });

  it("says the chosen filter once, as the server applied it, and sends it the way the inspector does", async () => {
    const api = serve();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const out = textClipboard();
    const f = await screen.findByRole("group", { name: "Filters" });
    await user.click(await within(f).findByRole("combobox", { name: "Stage" }));
    await user.click(await screen.findByRole("option", { name: "won" }));
    await within(f).findByText(/Applies to/);
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Copy for AI" }));
    await screen.findByRole("menuitem", { name: "Copied" });
    for (const w of D.widgets) expect(api.callsTo("POST", copyPath(w.id)).at(-1)!.body).toEqual({ filters: [{ filterId: "stage-filter", value: "won" }] });
    const t = out.text!;
    expect(t.split("Stage is won")).toHaveLength(2);
    expect(t).toContain("Filters (chosen by the person viewing the dashboard, not part of the widgets): Stage is won");
    expect(t).not.toContain("No filters applied");
  });

  it("says 'Filters chosen but not applied to any widget' when the server applied none", async () => {
    const api = serve();
    for (const w of D.widgets) api.on("POST", copyPath(w.id), { body: texts(w, []) });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    const out = textClipboard();
    const f = await screen.findByRole("group", { name: "Filters" });
    await user.click(await within(f).findByRole("combobox", { name: "Stage" }));
    await user.click(await screen.findByRole("option", { name: "won" }));
    await within(f).findByText(/Applies to/);
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Copy for AI" }));
    await screen.findByRole("menuitem", { name: "Copied" });
    expect(out.text!).toContain("Filters chosen but not applied to any widget: Stage is won");
    expect(out.text!).not.toContain("No filters applied");
  });

  it("a failed widget is a one-line note with a class of reason and no secret; the rest is copied", async () => {
    const { user } = renderApp(serve({ fail: { "leads-per-month": 500, "recent-leads": 422 } }), { hash: "#/dashboards/d1" });
    const out = textClipboard();
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Copy for AI" }));
    expect(await screen.findByRole("menuitem", { name: "Copied" })).toBeTruthy();
    const t = out.text!;
    expect(t).toContain('Widget "Leads per month": could not be copied (server error)');
    expect(t).toContain('Widget "Recent leads": could not be copied (query rejected)');
    expect(t).toContain("Widget: Leads\n");
    expect(t).not.toContain("withheld-in-test");
    expect(t).not.toContain("boom");
  });

  it("says 'Couldn’t copy' and writes nothing when every widget failed", async () => {
    const { user } = renderApp(serve({ fail: Object.fromEntries(D.widgets.map((w) => [w.id, 500])) }), { hash: "#/dashboards/d1" });
    const out = textClipboard();
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Copy for AI" }));
    expect(await screen.findByRole("menuitem", { name: "Couldn’t copy" })).toBeTruthy();
    expect(out.writes).toBe(0);
  });

  it("starts the write in the click, with a promise of the text, when ClipboardItem exists (Safari)", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    class Item {
      constructor(readonly items: Record<string, Promise<Blob>>) {}
    }
    vi.stubGlobal("ClipboardItem", Item);
    const written: Item[] = [];
    // like a browser: the write is done when the blob is
    const write = vi.fn(async (items: Item[]) => {
      written.push(...items);
      await Promise.all(items.map((i) => i.items["text/plain"]));
    });
    const { user } = renderApp(serve({ gate }), { hash: "#/dashboards/d1" });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { write, writeText: vi.fn() } });
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Copy for AI" }));
    // the answers are still held back, and the write has begun
    expect(write).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("menuitem", { name: "Copy for AI" })).toBeTruthy();
    release();
    expect(await screen.findByRole("menuitem", { name: "Copied" })).toBeTruthy();
    const blob = await written[0]!.items["text/plain"]!;
    expect(blob.type).toBe("text/plain");
    const text = await new Promise<string>((r) => {
      const fr = new FileReader();
      fr.onload = () => r(String(fr.result));
      fr.readAsText(blob);
    });
    expect(text).toContain("Dashboard: CRM overview");
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });

  it("falls back to writeText without ClipboardItem; the menu stays open and the label goes back", async () => {
    expect(typeof ClipboardItem).toBe("undefined");
    const { user } = renderApp(serve(), { hash: "#/dashboards/d1" });
    const out = textClipboard();
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Copy for AI" }));
    expect(await screen.findByRole("menuitem", { name: "Copied" })).toBeTruthy();
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(out.writes).toBe(1);
    expect(await screen.findByRole("menuitem", { name: "Copy for AI" }, { timeout: 3500 })).toBeTruthy();
  });

  it("a viewer can use it", async () => {
    const { user } = renderApp(serve(), { hash: "#/dashboards/d1" });
    const out = textClipboard();
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Copy for AI" }));
    await screen.findByRole("menuitem", { name: "Copied" });
    expect(out.text).toContain("Dashboard: CRM overview");
  });
});
