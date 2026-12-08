import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { RUN, viewport } from "./canvas-helpers.js";

beforeEach(() => viewport(1440));
afterEach(() => window.localStorage.clear());

const Y = new Date().getFullYear();
const KPI = { x: 0, y: 0, w: 3, h: 2, type: "KpiCard" };
const LINE = { x: 0, y: 2, w: 6, h: 4, type: "LineChart" };
const at = (month: string, day: string, time = "12:00") => `${Y}-${month}-${day}T${time}:00.000Z`;
const row = (id: string, title: string, o: { layout?: object[]; updatedAt?: string; sourceId?: string; level?: string } = {}) => ({
  id, sourceId: o.sourceId ?? "s1", title, version: 1, updatedAt: o.updatedAt ?? at("03", "04"), restricted: false, level: o.level ?? "edit", layout: o.layout ?? [KPI], widgetCount: 1,
});
const JOBS = { email: { available: true, allowedDomains: [] }, webhooks: { available: true, allowedHosts: ["hooks.example.test"] }, minPeriodMinutes: 5 };
const OFF = { email: { available: false, allowedDomains: [] }, webhooks: { available: true, allowedHosts: [] }, minPeriodMinutes: 5 };
const REC = { id: "d1", sourceId: "s1", title: "Sales overview", version: 3, updatedAt: at("03", "04"), dashboard: D };
const two = (gone = false): Dashboard => {
  const kpi = D.widgets.find((w) => w.component === "KpiCard")!;
  const more = [{ ...kpi, id: "revenue" }, { ...kpi, id: "refunds" }, ...(gone ? [] : [{ ...kpi, id: "gone" }])];
  return { ...D, widgets: [...D.widgets.filter((w) => w.component !== "KpiCard"), kpi, ...more] } as Dashboard;
};
const report = (o: Record<string, unknown> = {}) => ({
  id: "r1", name: "Monday KPIs", enabled: true, disabledReason: null, dashboardId: "d1", widgetIds: null, schedule: { frequency: "daily", time: "08:30" }, timezone: "Europe/Kyiv",
  recipients: ["ops@example.test"], webhookIds: [], state: "ok", stateSince: "", lastRunAt: null, lastStatus: null, lastErrorClass: null, nextRunAt: null, createdAt: "", updatedAt: "", warnings: [],
  dashboardTitle: "Sales overview", cards: 1, lastRun: null, ...o,
});

function setup(o: { role?: string; dashboards?: object[]; reports?: unknown[]; webhooks?: unknown[]; jobs?: unknown; dashboard?: Dashboard } = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: o.role ?? "editor", label: "Ada" } } });
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC, { ...SRC, id: "s2", name: "Shop DB" }] } });
  api.on("GET", "/api/v1/dashboards", { body: { dashboards: o.dashboards ?? [row("d1", "Sales overview")] } });
  api.on("GET", "/api/v1/dashboards/d1", { body: { ...REC, dashboard: o.dashboard ?? D } });
  api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 3, messages: [] } });
  for (const id of Object.keys(RUN)) api.on("POST", `/api/v1/dashboards/d1/widgets/${id}/run`, { body: RUN[id] });
  api.on("GET", "/api/v1/alerts", { body: { alerts: [], next: null } });
  api.on("GET", "/api/v1/reports", { body: { reports: o.reports ?? [], next: null } });
  api.on("GET", "/api/v1/webhooks", { body: { webhooks: o.webhooks ?? [] } });
  api.on("GET", "/api/v1/settings", { body: { includeSamples: false, redactColumns: [], categoryValues: false, qualitySignals: true, model: { provider: "ollama", location: "local", target: "x", categories: {}, allowRemote: false, model: "m" }, jobs: o.jobs ?? JOBS } });
  return api;
}
const newReport = async (api: ReturnType<typeof setup>) => {
  const r = renderApp(api, { hash: "#/alerts/reports" });
  await r.user.click(await screen.findByRole("button", { name: "New report" }));
  return { ...r, dialog: await screen.findByRole("dialog", { name: "Email report" }) };
};
const editReport = async (api: ReturnType<typeof setup>) => {
  const r = renderApp(api, { hash: "#/alerts/reports" });
  await r.user.click(await within(await screen.findByRole("table", { name: "Reports" })).findByRole("button", { name: "Monday KPIs" }));
  return { ...r, dialog: await screen.findByRole("dialog", { name: "Edit report" }) };
};
const fromMenu = async (api: ReturnType<typeof setup>) => {
  const r = renderApp(api, { hash: "#/dashboards/d1" });
  await r.user.click(await screen.findByRole("button", { name: "Dashboard actions" }));
  await r.user.click(screen.getByRole("menuitem", { name: "Email report…" }));
  return { ...r, dialog: await screen.findByRole("dialog", { name: "Email report" }) };
};
const trigger = (d: HTMLElement) => within(d).getByRole("button", { name: /^Dashboard/ });
const NOTHING = "Nothing can send this report";

describe("the Dashboard select", () => {
  it("lists the editable dashboards with a KPI card, newest change first, with source and date, and the pinned line", async () => {
    const api = setup({
      dashboards: [
        row("a", "Sales", { updatedAt: at("03", "04") }),
        row("b", "Ops", { updatedAt: at("03", "06"), sourceId: "s2" }),
        row("c", "Charts only", { layout: [LINE] }),
        row("d", "Board", { level: "view" }),
      ],
    });
    const { user, dialog } = await newReport(api);
    expect(trigger(dialog).textContent).toBe("Ops · Shop DB");
    await user.click(trigger(dialog));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["OpsShop DB · 6 Mar", "SalesCRM · 4 Mar"]);
    expect(screen.getByText("Dashboards without KPI cards aren't listed.")).toBeTruthy();
    await user.type(screen.getByRole("combobox", { name: "Search dashboards" }), "zzz");
    expect(screen.getByText("No dashboard with KPI cards matches “zzz”.")).toBeTruthy();
    expect(screen.getByText("Dashboards without KPI cards aren't listed.")).toBeTruthy();
    expect(api.calls.filter((c) => /\/dashboards\/[^/]+$/.test(c.path) && c.method === "GET").length).toBeLessThanOrEqual(1); // only the chosen dashboard is read, no row is opened
    expect(api.callsTo("GET", "/api/v1/dashboards")).toHaveLength(1);
    expect(api.callsTo("GET", "/api/v1/sources")).toHaveLength(1);
  });

  it("the same name twice stays; identical rows show the time, in the row and the trigger", async () => {
    const api = setup({ dashboards: [row("a", "Sales overview", { updatedAt: at("03", "04", "16:05") }), row("b", "Sales overview", { updatedAt: at("03", "04", "14:30") }), row("c", "Ops", { updatedAt: at("03", "04", "10:00") })] });
    const { user, dialog } = await newReport(api);
    await user.click(trigger(dialog));
    const names = screen.getAllByRole("option").map((o) => o.textContent!);
    expect(names).toHaveLength(3);
    expect(names.filter((n) => /^Sales overviewCRM · 4 Mar, \d\d:\d\d$/.test(n))).toHaveLength(2);
    expect(names).toContain("OpsCRM · 4 Mar");
    await user.click(screen.getAllByRole("option")[0]!);
    expect(trigger(dialog).textContent).toMatch(/^Sales overview · CRM · 4 Mar, \d\d:\d\d$/);
  });

  it("search finds a row by its source and its date, and not by its hidden id", async () => {
    const api = setup({ dashboards: [row("zq9", "Sales", { sourceId: "s2", updatedAt: at("03", "04") }), row("b", "Ops", { updatedAt: at("05", "20") })] });
    const { user, dialog } = await newReport(api);
    await user.click(trigger(dialog));
    const box = screen.getByRole("combobox", { name: "Search dashboards" });
    const names = () => screen.queryAllByRole("option").map((o) => o.textContent!);
    await user.type(box, "Shop DB");
    expect(names()).toEqual([expect.stringMatching(/^Sales/)]);
    await user.clear(box);
    await user.type(box, "20 May");
    expect(names()).toEqual([expect.stringMatching(/^Ops/)]);
    await user.clear(box);
    await user.type(box, "zq9");
    expect(names()).toEqual([]);
  });

  it("another year writes the year", async () => {
    const api = setup({ dashboards: [row("a", "Old", { updatedAt: `${Y - 1}-03-04T12:00:00.000Z` })] });
    const { user, dialog } = await newReport(api);
    await user.click(trigger(dialog));
    expect(screen.getAllByRole("option")[0]!.textContent).toBe(`OldCRM · 4 Mar ${Y - 1}`);
  });

  it("with no dashboard that has a KPI card: read-only, no menu, the line in place of the cards, Create disabled", async () => {
    const api = setup({ dashboards: [row("c", "Charts only", { layout: [LINE] })] });
    const { user, dialog } = await newReport(api);
    const field = within(dialog).getByLabelText("Dashboard") as HTMLInputElement;
    expect(field.tagName).toBe("INPUT");
    expect(field.readOnly).toBe(true);
    expect(field.value).toBe("No dashboards with KPI cards");
    await user.click(field);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(within(dialog).getByText("None of the dashboards you can edit has a KPI card. Add one to a dashboard first.")).toBeTruthy();
    expect(within(dialog.querySelector("form")!).queryByRole("radio", { name: "All KPI cards" })).toBeNull();
    await user.type(within(dialog).getByLabelText("Name"), "Weekly");
    expect((within(dialog).getByRole("button", { name: "Create report" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("from the dashboard menu the Dashboard is read-only", async () => {
    const { dialog } = await fromMenu(setup());
    const field = within(dialog).getByLabelText("Dashboard") as HTMLInputElement;
    expect(field.readOnly).toBe(true);
    expect(field.value).toBe("Sales overview");
  });
});

describe("the cards of a dashboard with no KPI card", () => {
  const charts = { ...D, widgets: D.widgets.filter((w) => w.component !== "KpiCard") } as Dashboard;

  it("keeps Email report… enabled; the dialog explains and Create is disabled", async () => {
    const api = setup({ dashboard: charts });
    const r = renderApp(api, { hash: "#/dashboards/d1" });
    await r.user.click(await screen.findByRole("button", { name: "Dashboard actions" }));
    const item = screen.getByRole("menuitem", { name: "Email report…" });
    expect(item.getAttribute("aria-disabled")).toBeNull();
    await r.user.click(item);
    const dialog = await screen.findByRole("dialog", { name: "Email report" });
    await r.user.type(within(dialog).getByLabelText("Name"), "Weekly");
    expect(await within(dialog).findByText("This dashboard has no KPI cards. Add one to email this dashboard.")).toBeTruthy();
    expect(within(dialog).queryByRole("radio", { name: "Choose cards" })).toBeNull();
    expect((within(dialog).getByRole("button", { name: "Create report" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("a saved report that lost its last card shows the line and saves as usual", async () => {
    const api = setup({ dashboard: charts, reports: [report()] });
    api.on("PATCH", "/api/v1/reports/r1", { body: report({ name: "Monday KPIs x" }) });
    const { user, dialog } = await editReport(api);
    expect(await within(dialog).findByText("This dashboard has no KPI cards. Add one to email this dashboard.")).toBeTruthy();
    await user.type(within(dialog).getByLabelText("Name"), "x");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    const [call] = await api.waitForCalls("PATCH", "/api/v1/reports/r1");
    expect(call!.body).toEqual({ name: "Monday KPIsx" });
  });

  it("a report in the no_widgets error shows only the error Notice", async () => {
    const api = setup({ dashboard: charts, reports: [report({ state: "error", lastErrorClass: "no_widgets" })] });
    const { dialog } = await editReport(api);
    expect(within(dialog).getByText("This dashboard has no KPI cards left for the report.")).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    expect(within(dialog).queryByText("This dashboard has no KPI cards. Add one to email this dashboard.")).toBeNull();
  });

  it("drops a deleted card before saving and lists only KPI cards", async () => {
    const api = setup({ dashboard: two(true), reports: [report({ widgetIds: ["leads-total", "gone", "revenue"] })] });
    api.on("PATCH", "/api/v1/reports/r1", { body: report() });
    const { user, dialog } = await editReport(api);
    const boxes = await within(dialog).findAllByRole("checkbox");
    expect(boxes).toHaveLength(3); // leads-total, revenue, refunds; no chart, no deleted card
    await user.click(boxes[2]!);
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    const [call] = await api.waitForCalls("PATCH", "/api/v1/reports/r1");
    expect(call!.body).toEqual({ widgetIds: ["leads-total", "revenue", "refunds"] });
  });
});

describe("when nothing can send the report", () => {
  const TITLE_NEW = "A report can't be sent yet";

  it("admin, new: the Notice comes first with a link, no Email or Webhooks, Create says why and does nothing", async () => {
    const api = setup({ role: "admin", jobs: OFF });
    api.on("POST", "/api/v1/reports", { status: 201, body: report() });
    const { user, dialog } = await newReport(api);
    const body = dialog.querySelector(".pl-dialog__body, form")!;
    expect(body.textContent!.startsWith(TITLE_NEW)).toBe(true);
    const link = within(dialog).getByRole("link", { name: "Settings → Webhooks" });
    expect(link.getAttribute("href")).toBe("#/settings/webhooks");
    expect(within(dialog).queryByPlaceholderText("Add email address")).toBeNull();
    expect(within(dialog).queryByText("Webhooks")).toBeNull();
    await user.type(within(dialog).getByLabelText("Name"), "Weekly");
    const create = within(dialog).getByRole("button", { name: "Create report" });
    expect(create.getAttribute("aria-disabled")).toBe("true");
    expect((create as HTMLButtonElement).disabled).toBe(false);
    await user.hover(create);
    expect(await screen.findByText(NOTHING, {}, { timeout: 2000 })).toBeTruthy();
    await user.click(create);
    await user.keyboard("{Enter}");
    expect(api.callsTo("POST", "/api/v1/reports")).toHaveLength(0);
  });

  it("editor, saved: the saved title and the editor text without a link; the tooltip shows on keyboard focus", async () => {
    const api = setup({ jobs: OFF, reports: [report()] });
    const { user, dialog } = await editReport(api);
    expect(within(dialog).getByText("This report can't be sent")).toBeTruthy();
    expect(within(dialog).getByText("Email isn't set up on this server and there are no webhooks. Ask an admin to set up email or add a webhook.")).toBeTruthy();
    expect(within(dialog).queryByRole("link", { name: "Settings → Webhooks" })).toBeNull();
    const save = within(dialog).getByRole("button", { name: "Save" });
    expect(save.getAttribute("aria-disabled")).toBe("true");
    save.focus();
    expect(await screen.findByText(NOTHING)).toBeTruthy();
    await user.click(save);
    expect(api.callsTo("PATCH", "/api/v1/reports/r1")).toHaveLength(0);
  });

  it("Send test is disabled the same way and Preview email stays enabled", async () => {
    const api = setup({ jobs: OFF, reports: [report()] });
    api.on("POST", "/api/v1/reports/r1/run", { body: { status: "ok", items: [], subject: "S", text: "T" } });
    const { user, dialog } = await editReport(api);
    const test = within(dialog).getByRole("button", { name: "Send test" });
    expect(test.getAttribute("aria-disabled")).toBe("true");
    await user.click(test);
    expect(api.callsTo("POST", "/api/v1/reports/r1/test")).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Preview email" }));
    expect(await within(dialog).findByText(/Subject: S/)).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/reports/r1/run")).toHaveLength(1);
  });

  it("the Notice goes first, the per-channel warnings are hidden, the paused Notice stays", async () => {
    const api = setup({ jobs: OFF, reports: [report({ enabled: false, disabledReason: "access_lost", warnings: [{ channel: "email" }] })] });
    const { dialog } = await editReport(api);
    const notices = [...dialog.querySelectorAll(".pl-notice")].map((n) => n.textContent!);
    expect(notices).toHaveLength(2);
    expect(notices[0]).toMatch(/^This report can't be sent/);
    expect(notices[1]).toMatch(/^Paused because/);
  });

  it("one channel left: no Notice, and Create follows the Name rule", async () => {
    const api = setup({ jobs: OFF, webhooks: [{ id: "w1", name: "Ops", host: "hooks.example.test", createdAt: "", updatedAt: "" }] });
    const { user, dialog } = await newReport(api);
    expect(within(dialog).queryByText(TITLE_NEW)).toBeNull();
    expect(within(dialog).getByText("Ops")).toBeTruthy();
    await user.type(within(dialog).getByLabelText("Name"), "R");
    expect(within(dialog).getByRole("button", { name: "Create report" }).getAttribute("aria-disabled")).toBeNull();
  });

  it("with email on and nothing chosen the error is shown and no request is sent", async () => {
    const api = setup();
    api.on("POST", "/api/v1/reports", { status: 201, body: report() });
    const { user, dialog } = await newReport(api);
    await user.type(within(dialog).getByLabelText("Name"), "R");
    await user.click(within(dialog).getByRole("button", { name: "Create report" }));
    expect(await within(dialog).findByText("Add at least one address or one webhook.")).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/reports")).toHaveLength(0);
  });
});
