import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { D, EMPTY_ID, emptyDashboardApi, fakeApi, renderApp, SRC, type Answer } from "./helpers.js";
import { answerAll, viewport } from "./canvas-helpers.js";
import { forgetDraftMemory } from "../src/new-dashboard.js";

const real = window.matchMedia;
// the tab's memory of a draft is a module variable: each test starts without one
beforeEach(() => forgetDraftMemory());
beforeEach(() => {
  window.localStorage.clear(); // each test starts with no stored source or collapsed state
  viewport(1440);
});
afterEach(() => {
  window.matchMedia = real;
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const chat = `/api/v1/dashboards/${EMPTY_ID}/chat`;
const box = () => screen.findByLabelText("Message to Ask AI") as Promise<HTMLTextAreaElement>;
const panel = () => screen.getByRole("complementary", { name: "Ask AI" });
const trace = { model: "m", promptIds: ["chat@1"] };
const at = "2026-11-16T10:00:00.000Z";

const userMsg = (id: string, text: string, widgetId?: string) => ({ id, role: "user", text, at, ...(widgetId && { widgetId }) });
const added = [
  { id: "leads-total", action: "added", title: "Leads" },
  { id: "leads-by-stage", action: "added", title: "Leads by stage" },
];
const changesAnswer = (version: number, text = "I added two widgets.") => ({
  status: "ok",
  outcome: "changes",
  version,
  user: userMsg("u1", "Leads by stage"),
  assistant: { id: "a1", role: "assistant", text, at, outcome: "changes", version, detail: { changes: added } },
  dashboard: D,
  trace,
});

function setup(o: { sources?: (typeof SRC)[] } = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources: o.sources ?? [SRC] } });
  emptyDashboardApi(api);
  answerAll(api, EMPTY_ID);
  return api;
}

async function send(user: ReturnType<typeof renderApp>["user"], text: string) {
  await user.type(await anyBox(), `${text}{Enter}`);
}

type U = ReturnType<typeof renderApp>["user"];

// the draft's field is the start screen's, named by its heading; after the first request the panel's box takes over
const START = "Describe the dashboard you want";
const anyBox = () =>
  waitFor(() => {
    const e = (screen.queryByLabelText(START) ?? screen.queryByLabelText("Message to Ask AI")) as HTMLTextAreaElement | null;
    if (!e) throw new Error("no field");
    return e;
  });
const startBox = () => screen.findByLabelText(START) as Promise<HTMLTextAreaElement>;
const triggerOf = (name?: string | RegExp) => screen.getByRole("button", { name: name ?? /^Data source/ });
const pickSource = async (user: U, name: string) => {
  await user.click(await screen.findByRole("button", { name: /^Data source/ }));
  await user.click(await screen.findByRole("option", { name: new RegExp(`^${name} `) }));
};
const listedSources = async (user: U) => {
  await user.click(await screen.findByRole("button", { name: /^Data source/ }));
  return (await screen.findAllByRole("option")).flatMap((o) => o.querySelector(".pl-option__name")?.textContent ?? []);
};

const ME = (role: string) => ({ body: { ok: true, version: "1", actor: { kind: "user", role, label: "Ada" }, csrf: "csrf-1" } });
const TWO = [SRC, { ...SRC, id: "s2", key: "sales", name: "Sales", createdAt: "2026-11-01T10:00:00.000Z" }]; // Sales is the most recently added
const stored = (over: Record<string, unknown> = {}) => ({ id: "d9", sourceId: "s1", title: "Later", version: 3, updatedAt: at, dashboard: { version: 2, title: "Later", widgets: [] }, ...over });

describe("the start screen of a draft", () => {
  it("a draft shows the start screen: no panel, no toggle, no meta line, the field with its source trigger and the ideas", async () => {
    const api = setup();
    api.on("GET", `/api/v1/sources/${SRC.id}/suggestions`, { body: { suggestions: [{ text: "Total leads", type: "KpiCard" }, { text: "Leads by stage", type: "BarChart" }] } });
    renderApp(api, { hash: "#/dashboards/new" });
    const field = await startBox();
    expect(screen.getByRole("heading", { level: 2, name: START })).toBeTruthy();
    expect(screen.getByText("Paneloom picks the widgets and shows the query behind every number.")).toBeTruthy();
    expect(screen.queryByRole("complementary", { name: "Ask AI" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Open Ask AI" })).toBeNull();
    expect(screen.queryByText(/building the first widgets/)).toBeNull();
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
    expect(window.location.hash).toBe("#/dashboards/new");
    expect(field.readOnly).toBe(false);
    expect(field.placeholder).toBe("Describe the dashboard you want, or type / for ideas");
    await waitFor(() => expect(document.activeElement).toBe(field));
    // the trigger is inside the field, and names the source
    expect(triggerOf("Data source CRM").isConnected).toBe(true);
    expect(field.closest(".pl-msgbox")?.contains(triggerOf())).toBe(true);
    const ideas = await screen.findByRole("group", { name: "Ideas" });
    expect(within(ideas).getAllByRole("button").map((b) => b.getAttribute("title") ?? b.textContent)).toEqual(["Total leads", "Leads by stage"]);
    // no old copy
    expect(screen.queryByText("Choose a source")).toBeNull();
    expect(screen.queryByText("This dashboard is saved with your first request.")).toBeNull();
    expect(screen.queryByText("Visible to everyone with access to this dashboard.")).toBeNull();
    expect(screen.queryByText(/copy pending/)).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Untitled dashboard" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Dashboard actions" })).toBeNull();
    expect(screen.queryByText(/^draft$|^unsaved$/i)).toBeNull();
  });

  it("one illustration on the canvas (the column's art), none in a panel", async () => {
    const api = setup();
    renderApp(api, { hash: "#/dashboards/new" });
    await startBox();
    // jsdom does not measure the stylesheet's 324 px: the structure is checked
    expect(document.querySelectorAll(".pl-illustration")).toHaveLength(1);
    expect(document.querySelector(".start > .start__art > .pl-illustration svg")).not.toBeNull();
    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("an idea card fills the field, puts the caret at its end and sends nothing", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    const field = await startBox();
    await user.type(field, "old words");
    await user.click(await screen.findByRole("button", { name: "Total leads" }));
    expect(field.value).toBe("Total leads");
    await waitFor(() => expect(document.activeElement).toBe(field));
    await waitFor(() => expect(field.selectionStart).toBe("Total leads".length));
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
    expect(api.callsTo("POST", chat)).toHaveLength(0);
  });

  it("with no suggestion (the request fails) there is no card, and the rest stays", async () => {
    const api = setup();
    api.on("GET", `/api/v1/sources/${SRC.id}/suggestions`, { status: 500, body: { error: "x" } });
    renderApp(api, { hash: "#/dashboards/new" });
    await startBox();
    await api.waitForCalls("GET", `/api/v1/sources/${SRC.id}/suggestions`, 1);
    expect(screen.queryByRole("group", { name: "Ideas" })).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: START })).toBeTruthy();
  });

  it("the first request switches to the panel layout at once: the message, the working step, the meta line, an empty focused box, no start screen", async () => {
    const api = setup();
    api.on("POST", "/api/v1/dashboards", () => new Promise<never>(() => {})); // the store never answers
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await user.type(await startBox(), "Revenue per month{Enter}");
    const aside = await screen.findByRole("complementary", { name: "Ask AI" });
    expect(within(aside).getByText("Revenue per month", { selector: ".pl-msg--user *, .pl-msg--user" })).toBeTruthy();
    expect(within(aside).getByText("Working on your request")).toBeTruthy();
    expect(within(aside).queryByText("Reading your request")).toBeNull();
    expect(screen.queryByRole("heading", { name: START })).toBeNull();
    expect(screen.queryByLabelText(START)).toBeNull();
    expect(document.querySelector(".start")).toBeNull();
    expect(document.querySelectorAll(".pl-illustration")).toHaveLength(0); // an empty canvas: no art, no line, no skeleton
    expect(screen.getByText((_, e) => e?.tagName === "P" && e.textContent === "CRM · building the first widgets")).toBeTruthy();
    const field = (await box()) as HTMLTextAreaElement;
    expect(field.value).toBe("");
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(window.location.hash).toBe("#/dashboards/new");
    // no illustration, heading, suggestions, picker or source line in the panel
    expect(aside.querySelector(".pl-illustration")).toBeNull();
    expect(within(aside).queryByLabelText("Data source")).toBeNull();
    expect(within(aside).queryByText(/^Source:/)).toBeNull();
    expect(aside.querySelector(".pl-chip__title")).toBeNull();
  });

  it("a refused store returns the text to the panel box, with the error and Retry; the address stays", async () => {
    const api = setup();
    api.on("POST", "/api/v1/dashboards", { status: 500, body: { error: "x" } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await user.type(await startBox(), "Revenue per month{Enter}");
    expect((await screen.findByRole("alert")).textContent).toBeTruthy();
    const field = await box();
    await waitFor(() => expect(field.value).toBe("Revenue per month"));
    expect(within(panel()).getByRole("button", { name: "Retry" })).toBeTruthy();
    expect(window.location.hash).toBe("#/dashboards/new");
    expect(api.callsTo("POST", chat)).toHaveLength(0);
  });

  it("a refused store does not overwrite what the person typed in the panel box meanwhile", async () => {
    const api = setup();
    let fail!: () => void;
    api.on("POST", "/api/v1/dashboards", () => new Promise((r) => (fail = () => r({ status: 500, body: { error: "x" } }))));
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await user.type(await startBox(), "Revenue per month{Enter}");
    await user.type(await box(), "Orders by status");
    await api.waitForCalls("POST", "/api/v1/dashboards", 1);
    await act(async () => fail());
    await screen.findByRole("alert");
    expect((await box()).value).toBe("Orders by status");
  });

  it("the first request stores the dashboard once as Untitled dashboard, moves the address, sends the message and remembers the source", async () => {
    const api = setup();
    api.on("POST", chat, { body: changesAnswer(2) });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    expect(window.localStorage.getItem("paneloom.newDashboard.source")).toBeNull(); // opening a draft writes nothing
    await user.type(await startBox(), "Leads by stage{Enter}");
    expect((await api.waitForCalls("POST", "/api/v1/dashboards", 1))[0]?.body).toEqual({ sourceId: "s1", dashboard: { version: 2, title: "Untitled dashboard", widgets: [] } });
    expect((await api.waitForCalls("POST", chat, 1))[0]?.body).toEqual({ message: "Leads by stage", baseVersion: 1 });
    expect(await screen.findByText("I added two widgets.")).toBeTruthy();
    expect(window.location.hash).toBe(`#/dashboards/${EMPTY_ID}`);
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(1);
    expect(window.localStorage.getItem("paneloom.newDashboard.source")).toBe("s1");
    expect(window.localStorage.getItem("paneloom.chat.source")).toBeNull();
  });

  it("one POST per draft: a second Enter while the first request is stored sends nothing", async () => {
    const api = setup();
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    api.on("POST", "/api/v1/dashboards", async () => {
      await gate;
      return { status: 201, body: { id: EMPTY_ID, sourceId: SRC.id, title: "Untitled dashboard", version: 1, updatedAt: at, dashboard: { version: 2, title: "Untitled dashboard", widgets: [] } } };
    });
    api.on("POST", chat, { body: changesAnswer(2) });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await user.type(await startBox(), "Leads by stage{Enter}{Enter}");
    await api.waitForCalls("POST", "/api/v1/dashboards", 1);
    release();
    await waitFor(() => expect(window.location.hash).toBe(`#/dashboards/${EMPTY_ID}`));
    await api.waitForCalls("POST", chat, 1);
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(1);
  });

  it("StrictMode: the first request still posts the message to the stored dashboard", async () => {
    const api = setup();
    api.on("POST", chat, { body: changesAnswer(2) });
    const { user } = renderApp(api, { hash: "#/dashboards/new", strict: true });
    await send(user, "Leads by stage");
    expect((await api.waitForCalls("POST", chat, 1))[0]?.body).toEqual({ message: "Leads by stage", baseVersion: 1 });
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(1);
    expect(await screen.findByText("I added two widgets.")).toBeTruthy();
  });

  it("leaving while the store is in flight: no address change, and the message still goes to the stored dashboard", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    api.on("POST", chat, { body: changesAnswer(2) });
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    api.on("POST", "/api/v1/dashboards", async () => {
      await gate;
      return { status: 201, body: { id: EMPTY_ID, sourceId: SRC.id, title: "Untitled dashboard", version: 1, updatedAt: at, dashboard: { version: 2, title: "Untitled dashboard", widgets: [] } } };
    });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    await api.waitForCalls("POST", "/api/v1/dashboards", 1);
    await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Dashboards" }));
    await screen.findByRole("heading", { name: "Dashboards" });
    release();
    await api.waitForCalls("POST", chat, 1);
    expect((await api.waitForCalls("POST", "/api/v1/dashboards", 1))[0]?.body).toMatchObject({ sourceId: "s1" });
    expect(window.location.hash).toBe("#/dashboards");
  });

  it("leaving a draft stores nothing; the typed message is in the next draft of this tab", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await user.type(await startBox(), "Churn per month");
    await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Dashboards" }));
    await screen.findByRole("heading", { name: "Build your first dashboard" });
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
    await user.click(screen.getAllByRole("link", { name: "New dashboard" })[0]!);
    await waitFor(async () => expect((await startBox()).value).toBe("Churn per month"));
    expect(window.localStorage.getItem("paneloom.chat.title")).toBeNull();
    expect(window.localStorage.getItem("paneloom.newDashboard.source")).toBeNull();
  });
});

describe("the source of a draft", () => {
  it("the only source is chosen", async () => {
    renderApp(setup(), { hash: "#/dashboards/new" });
    await startBox();
    expect(triggerOf("Data source CRM")).toBeTruthy();
  });

  it("several sources, none remembered: the most recently added is chosen (not the first by name), the picker lists by name, nothing is sent", async () => {
    const api = setup({ sources: TWO });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    const field = await startBox();
    expect(triggerOf("Data source Sales")).toBeTruthy();
    expect(screen.queryByText("Choose a source")).toBeNull();
    expect(field.readOnly).toBe(false);
    expect(await listedSources(user)).toEqual(["CRM", "Sales"]);
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
  });

  it("the source remembered in this browser wins over the most recently added", async () => {
    window.localStorage.setItem("paneloom.newDashboard.source", "s1");
    renderApp(setup({ sources: TWO }), { hash: "#/dashboards/new" });
    await startBox();
    expect(triggerOf("Data source CRM")).toBeTruthy();
  });

  it("a remembered source that is gone is ignored, and the old key is neither read nor written", async () => {
    window.localStorage.setItem("paneloom.newDashboard.source", "gone");
    window.localStorage.setItem("paneloom.chat.source", "s1");
    renderApp(setup({ sources: TWO }), { hash: "#/dashboards/new" });
    await startBox();
    expect(triggerOf("Data source Sales")).toBeTruthy();
    expect(window.localStorage.getItem("paneloom.chat.source")).toBe("s1");
    expect(window.localStorage.getItem("paneloom.newDashboard.source")).toBe("gone");
  });

  it("choosing another source changes only the source: the text stays, nothing is stored or remembered", async () => {
    const api = setup({ sources: TWO });
    api.on("GET", "/api/v1/sources/s2/suggestions", { body: { suggestions: [{ text: "Sales per month", type: "LineChart" }] } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    const field = await startBox();
    await user.type(field, "Revenue per month");
    await pickSource(user, "CRM");
    await waitFor(() => expect(triggerOf("Data source CRM")).toBeTruthy());
    expect(field.value).toBe("Revenue per month");
    expect(await screen.findByRole("button", { name: "Total leads" })).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
    expect(window.localStorage.getItem("paneloom.newDashboard.source")).toBeNull();
  });

  it("New dashboard pressed on the draft keeps its chosen source and message (three sources)", async () => {
    const api = setup({ sources: [SRC, { ...SRC, id: "s2", key: "sales", name: "Sales", createdAt: "2026-11-01T10:00:00.000Z" }, { ...SRC, id: "s3", key: "ops", name: "Ops", createdAt: "2026-10-15T10:00:00.000Z" }] });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await startBox();
    await pickSource(user, "Ops");
    await user.type(await startBox(), "Stock");
    await user.click(screen.getByRole("link", { name: "New dashboard" }));
    expect(window.location.hash).toBe("#/dashboards/new");
    expect(triggerOf("Data source Ops")).toBeTruthy();
    expect((await startBox()).value).toBe("Stock");
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
  });
});

describe("the data step", () => {
  it("an admin with no source sees two cards and no field; each opens its dialog over the page", async () => {
    const api = setup({ sources: [] });
    api.on("GET", "/api/v1/session", ME("admin"));
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    expect(await screen.findByRole("heading", { level: 2, name: "Start with your data" })).toBeTruthy();
    expect(screen.getByText("A dashboard is built on one source. Add one, then describe what you want to see.")).toBeTruthy();
    expect(screen.queryByLabelText("Message to Ask AI")).toBeNull();
    expect(screen.queryByLabelText(START)).toBeNull();
    expect(screen.queryByRole("complementary", { name: "Ask AI" })).toBeNull();
    expect(screen.getByRole("button", { name: /^Upload a CSV file/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Connect a database/ })).toBeTruthy();
    expect(screen.getByText("Comma, semicolon or tab separated, up to 50 MB.")).toBeTruthy();
    expect(screen.getByText("PostgreSQL or MySQL, read-only. Paneloom never writes to it.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^(Upload a CSV file|Connect a database)/ })).toHaveLength(2);
    expect(document.querySelectorAll(".pl-illustration")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: /^Upload a CSV file/ }));
    expect(await screen.findByRole("dialog", { name: "Upload CSV" })).toBeTruthy();
    expect(window.location.hash).toBe("#/dashboards/new");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: /^Connect a database/ }));
    expect(await screen.findByRole("dialog", { name: "Connect PostgreSQL" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Connect a database/ })));
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
  });

  it("an editor with no source sees the line for an admin, no card and no field", async () => {
    const api = setup({ sources: [] });
    api.on("GET", "/api/v1/session", ME("editor"));
    renderApp(api, { hash: "#/dashboards/new" });
    expect(await screen.findByText("A dashboard is built on one source. Ask an admin to connect a database or upload a CSV file.")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Start with your data" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^(Upload a CSV file|Connect a database)/ })).toBeNull();
    expect(screen.queryByLabelText(START)).toBeNull();
    expect(screen.queryByLabelText("Message to Ask AI")).toBeNull();
  });
});

describe("a stored dashboard with no widget", () => {
  const open = (api: ReturnType<typeof fakeApi>, over: Record<string, unknown> = {}, messages: unknown[] = []) => {
    api.on("GET", "/api/v1/dashboards/d9", { body: stored(over) });
    api.on("GET", "/api/v1/dashboards/d9/chat", { body: { version: 3, messages } });
    answerAll(api, "d9");
    return renderApp(api, { hash: "#/dashboards/d9" });
  };
  const talk = [userMsg("m1", "Leads by stage"), { id: "m2", role: "assistant", text: "I added two widgets.", at, outcome: "changes", version: 2, detail: { changes: added } }];

  it("after a reload the ideas are there when the answer first paints", async () => {
    const api = setup();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    api.on("GET", `/api/v1/sources/${SRC.id}/suggestions`, async () => {
      await gate;
      return { body: { suggestions: [{ text: "Total leads", type: "KpiCard" }, { text: "Leads by stage", type: "BarChart" }] } };
    });
    const answer = { id: "m2", role: "assistant", text: "It has leads and stages.", at, outcome: "message" };
    open(api, {}, [userMsg("m1", "What data this source has?"), answer]);
    await api.waitForCalls("GET", "/api/v1/dashboards/d9/chat", 1);
    // the chat is loaded and the suggestions are not: the answer waits
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText("It has leads and stages.")).toBeNull();
    release();
    await screen.findByText("It has leads and stages.");
    // the same paint: the buttons are already there
    expect(within(panel()).getByRole("button", { name: "Total leads" })).toBeTruthy();
    expect(within(panel()).getByRole("button", { name: "Leads by stage" })).toBeTruthy();
  });

  it("never had a turn: the start screen with the title and the actions of a stored dashboard, no panel; choosing the other source is one PUT", async () => {
    const api = setup({ sources: TWO });
    api.on("PUT", "/api/v1/dashboards/d9", { body: { id: "d9", sourceId: "s2", title: "Later", version: 4, updatedAt: at, dashboard: { version: 2, title: "Later", widgets: [] } } });
    api.on("GET", "/api/v1/sources/s2/suggestions", { body: { suggestions: [{ text: "Sales per month", type: "LineChart" }] } });
    const { user } = open(api);
    await startBox();
    expect(screen.queryByRole("complementary", { name: "Ask AI" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Open Ask AI" })).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Later" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Dashboard actions" })).toBeTruthy();
    expect(triggerOf("Data source CRM")).toBeTruthy();
    await pickSource(user, "Sales");
    expect((await api.waitForCalls("PUT", "/api/v1/dashboards/d9", 1))[0]?.body).toEqual({ baseVersion: 3, layoutRevision: 0, dashboard: { version: 2, title: "Later", widgets: [] }, sourceId: "s2" });
    expect(await screen.findByRole("button", { name: "Sales per month" })).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
    expect(api.callsTo("DELETE", "/api/v1/dashboards/d9")).toHaveLength(0);
    expect(window.location.hash).toBe("#/dashboards/d9");
  });

  it("when the server says the source is locked the screen says so and keeps the old source", async () => {
    const api = setup({ sources: TWO });
    api.on("PUT", "/api/v1/dashboards/d9", { status: 409, body: { error: "source_locked", message: "x" } });
    const { user } = open(api);
    await startBox();
    await pickSource(user, "Sales");
    expect((await screen.findByRole("alert")).textContent).toBe("This dashboard has had a widget, so its source can no longer change.");
    expect(triggerOf("Data source CRM")).toBeTruthy();
  });

  it("a locked source is shown as text, with no trigger to open", async () => {
    const api = setup({ sources: TWO });
    open(api, { sourceLocked: true });
    await startBox();
    expect(screen.queryByRole("button", { name: /^Data source/ })).toBeNull();
    expect(screen.getByText("CRM")).toBeTruthy();
  });

  it("emptied again with its conversation: the panel, and on the canvas the ideas; no source select", async () => {
    const api = setup({ sources: TWO });
    open(api, { sourceLocked: true, version: 5 }, talk);
    expect(await screen.findByRole("heading", { level: 2, name: "Start from an idea" })).toBeTruthy();
    expect(screen.getByText("Pick one to put it in the Ask AI field, then change it as you like.")).toBeTruthy();
    expect(within(await screen.findByRole("group", { name: "Ideas" })).getAllByRole("button").length).toBeGreaterThan(0);
    expect(within(panel()).getByText("I added two widgets.")).toBeTruthy();
    expect(screen.queryByLabelText(START)).toBeNull();
    expect(screen.queryByRole("button", { name: /^Data source/ })).toBeNull();
    expect(document.querySelectorAll(".pl-illustration")).toHaveLength(1); // the canvas's; none in the panel
    expect(panel().querySelector(".pl-illustration")).toBeNull();
  });

  it("a card on the canvas puts its text in the panel box and sends nothing", async () => {
    const api = setup();
    const { user } = open(api, { sourceLocked: true }, talk);
    await user.click(await screen.findByRole("button", { name: "Total leads" }));
    const field = (await box()) as HTMLTextAreaElement;
    expect(field.value).toBe("Total leads");
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(api.callsTo("POST", "/api/v1/dashboards/d9/chat")).toHaveLength(0);
  });

  it("a card opens the collapsed panel", async () => {
    window.localStorage.setItem("paneloom.chat.collapsed", "1");
    const api = setup();
    const { user } = open(api, { sourceLocked: true }, talk);
    await screen.findByRole("button", { name: "Open Ask AI" });
    await user.click(await screen.findByRole("button", { name: "Total leads" }));
    const field = (await box()) as HTMLTextAreaElement;
    expect(field.value).toBe("Total leads");
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(screen.queryByRole("button", { name: "Open Ask AI" })).toBeNull();
    expect(api.callsTo("POST", "/api/v1/dashboards/d9/chat")).toHaveLength(0);
  });

  it("a viewer with a conversation sees the line and the panel with no box; with none only the canvas", async () => {
    const api = setup();
    api.on("GET", "/api/v1/session", ME("viewer"));
    const first = open(api, { sourceLocked: true }, talk);
    expect(await screen.findByText("This dashboard is empty.")).toBeTruthy();
    expect(within(panel()).getByText("You can view this conversation but can’t send messages.")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Ideas" })).toBeNull();
    expect(screen.queryByLabelText("Message to Ask AI")).toBeNull();
    first.unmount();

    const bare = setup();
    bare.on("GET", "/api/v1/session", ME("viewer"));
    open(bare);
    expect(await screen.findByText("This dashboard is empty.")).toBeTruthy();
    expect(screen.queryByRole("complementary", { name: "Ask AI" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Open Ask AI" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Ask AI/ })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("group", { name: "Ideas" })).toBeNull();
  });
});

describe("one conversation builds and edits", () => {
  it("the first message builds: the widgets appear, the answer has change rows, the actions line and Undo, and no steps, and the changed widgets are washed", async () => {
    const api = setup();
    api.on("POST", chat, { body: changesAnswer(2) });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    expect((await api.waitForCalls("POST", chat, 1))[0]?.body).toEqual({ message: "Leads by stage", baseVersion: 1 });
    const log = screen.getByRole("log", { name: "Conversation" });
    expect(await within(log).findByText("I added two widgets.")).toBeTruthy();
    expect(within(log).getByText("Leads by stage", { selector: ".pl-msg--user *, .pl-msg--user" })).toBeTruthy();
    expect(log.querySelector(".pl-steps")).toBeNull();
    expect(within(log).getByRole("list", { name: "Changes" }).textContent).toContain("Leadsadded");
    expect(within(log).getByRole("button", { name: "Version 2" })).toBeTruthy();
    expect(panel().getAttribute("data-state")).toBe("idle");
    // the canvas has the dashboard and washes the changed widgets once they show data
    const leads = await screen.findByRole("region", { name: "Leads" });
    await within(leads).findByText("30");
    await waitFor(() => expect(leads.querySelector(".pl-shell__wash")).not.toBeNull());
    expect(screen.getByRole("region", { name: "Leads per month" }).querySelector(".pl-shell__wash")).toBeNull();
    expect((await box()).value).toBe("");
    expect(screen.queryByText(/This dashboard is empty/)).toBeNull();
  });

  it.each([[false, 1], [true, 0]])("scrolls to the answer's change unless the person scrolled meanwhile (%s)", async (moved, calls) => {
    const had = HTMLElement.prototype.scrollIntoView;
    const spy = vi.fn();
    HTMLElement.prototype.scrollIntoView = spy;
    try {
      const api = setup();
      let release!: (a: Answer) => void;
      api.on("POST", chat, () => new Promise<Answer>((r) => (release = r)));
      const { user } = renderApp(api, { hash: "#/dashboards/new" });
      await send(user, "Leads by stage");
      await waitFor(() => expect(panel().getAttribute("data-state")).toBe("thinking"));
      if (moved) fireEvent.scroll(window);
      await act(async () => release({ body: changesAnswer(2) }));
      await screen.findByRole("region", { name: "Leads" });
      expect(spy.mock.contexts.filter((el) => (el as HTMLElement).matches(".widget"))).toHaveLength(calls);
    } finally {
      HTMLElement.prototype.scrollIntoView = had;
    }
  });

  it("while the model works the panel is thinking with a working step, then idle", async () => {
    const api = setup();
    let release!: (a: Answer) => void;
    api.on("POST", chat, () => new Promise<Answer>((r) => (release = r)));
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    await waitFor(() => expect(panel().getAttribute("data-state")).toBe("thinking"));
    expect(within(panel()).getByText("Working on your request")).toBeTruthy();
    // the send button is Stop while a turn runs; the working line has the three dots and no step list
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    expect(panel().querySelectorAll(".pl-dots > i")).toHaveLength(3);
    expect(panel().querySelector(".pl-steps")).toBeNull();
    await act(async () => release({ body: changesAnswer(2) }));
    await waitFor(() => expect(panel().getAttribute("data-state")).toBe("idle"));
    expect(screen.getByRole("button", { name: "Send" })).toBeTruthy();
  });

  it("a reload shows the stored messages and answers", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 2, updatedAt: at, dashboard: D } });
    api.on("GET", "/api/v1/dashboards/d1/chat", {
      body: {
        version: 2,
        messages: [userMsg("m1", "Leads by stage"), { id: "m2", role: "assistant", text: "I added two widgets.", at, outcome: "changes", version: 2, detail: { changes: added } }, { ...userMsg("m3", "Thanks"), actor: { you: false, label: "Grace" } }, { id: "m4", role: "assistant", text: "You are welcome.", at, outcome: "message" }],
      },
    });
    answerAll(api, "d1");
    renderApp(api, { hash: "#/dashboards/d1" });
    const log = await screen.findByRole("log", { name: "Conversation" });
    expect(await within(log).findByText("You are welcome.")).toBeTruthy();
    expect(within(log).getByText("I added two widgets.")).toBeTruthy();
    expect(within(log).getByText("Grace")).toBeTruthy();
    // stored messages do not play the entrance
    expect(log.querySelector(".pl-msg--enter")).toBeNull();
    expect(panel().getAttribute("data-state")).toBe("idle");
  });

  it("a clarifying question shows its options; the chosen one is posted as a normal message", async () => {
    const api = setup();
    api.on("POST", chat, (call) => {
      const m = (call.body as { message: string }).message;
      if (m === "Revenue by region")
        return { body: { status: "ok", outcome: "clarify", version: 1, user: userMsg("u1", m), assistant: { id: "a1", role: "assistant", text: "There is no “region” column. Which one did you mean?", at, outcome: "clarify", detail: { options: ["city", "channel"] } }, trace } };
      return { body: { ...changesAnswer(2), user: userMsg("u2", m), assistant: { ...changesAnswer(2).assistant, id: "a2" } } };
    });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Revenue by region");
    expect(await within(panel()).findByRole("button", { name: "city" })).toBeTruthy();
    await user.click(within(panel()).getByRole("button", { name: "channel" }));
    await waitFor(() => expect(api.callsTo("POST", chat)).toHaveLength(2));
    expect((await api.waitForCalls("POST", chat, 2))[1]?.body).toEqual({ message: "channel", baseVersion: 1 });
    // answered: the buttons are gone
    await waitFor(() => expect(within(panel()).queryByRole("button", { name: "city" })).toBeNull());
  });

  it("answers that cover different rows say what they cover; a pick posts the answer alone", async () => {
    const api = setup();
    const coverage = [{ rows: 2096, total: 3044, from: "2026-01-01", until: "2026-08-31" }, { rows: 3044, total: 3044, mixed: true }];
    api.on("POST", chat, (call) => {
      const m = (call.body as { message: string }).message;
      if (m === "Total sales")
        return { body: { status: "ok", outcome: "clarify", version: 1, user: userMsg("u1", m), assistant: { id: "a1", role: "assistant", text: "Which basis?", at, outcome: "clarify", detail: { options: ["Only amounts without VAT", "Add them as stored"], coverage } }, trace } };
      return { body: { ...changesAnswer(2), user: userMsg("u2", m), assistant: { ...changesAnswer(2).assistant, id: "a2" } } };
    });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Total sales");
    expect(await within(panel()).findByRole("button", { name: "Add them as stored All 3,044 rows, mixed" })).toBeTruthy();
    await user.click(within(panel()).getByRole("button", { name: "Only amounts without VAT 2,096 of 3,044 rows, Jan–Aug" }));
    expect((await api.waitForCalls("POST", chat, 2))[1]?.body).toEqual({ message: "Only amounts without VAT", baseVersion: 1 });
  });

  it("a text answer is just text", async () => {
    const api = setup();
    api.on("POST", chat, { body: { status: "ok", outcome: "message", version: 1, user: userMsg("u1", "Send an email"), assistant: { id: "a1", role: "assistant", text: "I cannot send email.", at, outcome: "message" }, trace } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Send an email");
    expect(await within(panel()).findByText("I cannot send email.")).toBeTruthy();
    expect(within(panel()).queryByRole("button", { name: "Undo" })).toBeNull();
  });
});

describe("undo of a turn", () => {
  it("goes back to the version before the turn, and the button is gone", async () => {
    const api = setup();
    api.on("POST", chat, { body: changesAnswer(2) });
    const before = { ...D, widgets: [] };
    api.on("POST", `/api/v1/dashboards/${EMPTY_ID}/revert`, { body: { id: EMPTY_ID, sourceId: "s1", title: "x", version: 3, updatedAt: at, dashboard: before } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    await user.click(await within(panel()).findByRole("button", { name: "Undo" }));
    expect((await api.waitForCalls("POST", `/api/v1/dashboards/${EMPTY_ID}/revert`, 1))[0]?.body).toEqual({ toVersion: 1, undoTurn: true });
    expect(await within(panel()).findByText("Undone")).toBeTruthy();
    expect(within(panel()).queryByRole("button", { name: "Undo" })).toBeNull();
    await waitFor(() => expect(screen.queryByRole("region", { name: "Leads" })).toBeNull());
  });

  it("is offered only while the dashboard is at the version the turn stored", async () => {
    const api = setup();
    api.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 4, updatedAt: at, dashboard: D } });
    api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 4, messages: [userMsg("m1", "x"), { id: "m2", role: "assistant", text: "Added.", at, outcome: "changes", version: 2, detail: { changes: added } }] } });
    answerAll(api, "d1");
    renderApp(api, { hash: "#/dashboards/d1" });
    expect(await within(await screen.findByRole("log")).findByText("Added.")).toBeTruthy();
    expect(within(panel()).queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("says when it could not be undone", async () => {
    const api = setup();
    api.on("POST", chat, { body: changesAnswer(2) });
    api.on("POST", `/api/v1/dashboards/${EMPTY_ID}/revert`, { status: 500, body: { error: "x" } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    await user.click(await within(panel()).findByRole("button", { name: "Undo" }));
    expect(await within(panel()).findByText("The change could not be undone.")).toBeTruthy();
    expect(within(panel()).getByRole("button", { name: "Undo" })).toBeTruthy();
  });
});

describe("removal", () => {
  it("lists the widgets with the button Remove 2 widgets; nothing is removed until it is pressed, which saves the dashboard without them", async () => {
    const api = setup();
    api.on("POST", chat, { body: changesAnswer(2) });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    await screen.findByRole("region", { name: "Leads" });
    api.on("POST", chat, { body: { status: "ok", outcome: "propose_remove", version: 2, user: userMsg("u2", "Remove the table"), assistant: { id: "a2", role: "assistant", text: "Remove these two?", at, outcome: "propose_remove", detail: { widgets: [{ id: "leads-total", title: "Leads" }, { id: "recent-leads", title: "Recent leads" }] } }, trace } });
    const rest = { ...D, widgets: D.widgets.filter((w) => w.id !== "leads-total" && w.id !== "recent-leads") };
    api.on("PUT", `/api/v1/dashboards/${EMPTY_ID}`, { body: { id: EMPTY_ID, sourceId: "s1", title: D.title, version: 3, updatedAt: at, dashboard: rest } });
    await send(user, "Remove the table");
    const apply = await within(panel()).findByRole("button", { name: "Remove 2 widgets" });
    expect(api.callsTo("PUT", `/api/v1/dashboards/${EMPTY_ID}`)).toHaveLength(0);
    expect(screen.getByRole("region", { name: "Recent leads" })).toBeTruthy();
    await user.click(apply);
    const put = (await api.waitForCalls("PUT", `/api/v1/dashboards/${EMPTY_ID}`, 1))[0]?.body as { baseVersion: number; dashboard: typeof D; appliesMessageId: string };
    expect(put.baseVersion).toBe(2);
    expect(put.appliesMessageId).toBe("a2");
    expect(put.dashboard.widgets.map((w) => w.id)).toEqual(rest.widgets.map((w) => w.id));
    expect(await within(panel()).findAllByText("removed")).toHaveLength(2);
    expect(within(panel()).queryByRole("button", { name: "Remove 2 widgets" })).toBeNull();
    expect(within(panel()).getByRole("button", { name: "Version 3" })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("region", { name: "Recent leads" })).toBeNull());
  });
});

describe("a stale or failed turn", () => {
  it("409 version_changed loads the new version, puts the request back and sends nothing until Send again, which sends the bubble's request on the new version", async () => {
    const api = setup();
    let calls = 0;
    api.on("POST", chat, () => (++calls === 1 ? { status: 409, body: { error: "version_changed", currentVersion: 4 } } : { body: changesAnswer(5) }));
    api.on("GET", `/api/v1/dashboards/${EMPTY_ID}`, { body: { id: EMPTY_ID, sourceId: "s1", title: "Untitled dashboard", version: 4, updatedAt: at, dashboard: { version: 2, title: "Untitled dashboard", widgets: [] } } });
    const { user } = renderApp(api, { hash: `#/dashboards/${EMPTY_ID}` });
    await send(user, "Leads by stage");
    expect(await within(panel()).findByText("The dashboard changed meanwhile, so your message was not sent. It’s back in the field.")).toBeTruthy();
    expect(panel().getAttribute("data-state")).toBe("error");
    expect(api.callsTo("GET", `/api/v1/dashboards/${EMPTY_ID}`).length).toBeGreaterThan(0); // the new version is loaded first
    await waitFor(() => expect((screen.getByLabelText("Message to Ask AI") as HTMLTextAreaElement).value).toBe("Leads by stage"));
    expect(api.callsTo("POST", chat)).toHaveLength(1); // nothing is sent again by itself
    expect(within(panel()).queryByRole("button", { name: "Retry" })).toBeNull();
    // the field was edited: Send again still sends the request of the bubble and leaves the field alone
    await user.type(await box(), " by month");
    await user.click(within(panel()).getByRole("button", { name: "Send again" }));
    expect((await api.waitForCalls("POST", chat, 2))[1]?.body).toEqual({ message: "Leads by stage", baseVersion: 4 });
    expect(await within(panel()).findByText("I added two widgets.")).toBeTruthy();
    expect((await box()).value).toBe("Leads by stage by month");
    // the message is shown once
    expect(within(panel()).getAllByText("Leads by stage", { selector: ".pl-msg--user, .pl-msg--user *" })).toHaveLength(1);
  });

  it("a failed answer (nothing stored) offers Retry, which sends the same message again", async () => {
    const api = setup();
    let calls = 0;
    api.on("POST", chat, () => (++calls === 1 ? { body: { status: "failed", error: { code: "provider_timeout" }, trace } } : { body: changesAnswer(2) }));
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    expect(await within(panel()).findByText("The model took too long to answer.")).toBeTruthy();
    await user.click(within(panel()).getByRole("button", { name: "Retry" }));
    expect(await within(panel()).findByText("I added two widgets.")).toBeTruthy();
    expect(api.callsTo("POST", chat).map((c) => c.body)).toEqual([{ message: "Leads by stage", baseVersion: 1 }, { message: "Leads by stage", baseVersion: 1 }]);
  });

  it("an answer cut off by the token limit says so, with no Retry, and the request is back in the field", async () => {
    const api = setup();
    api.on("POST", chat, { body: { status: "failed", error: { code: "answer_cut_off" }, trace } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Everything about leads");
    expect(await within(panel()).findByText("The answer was too long for the model and was cut off. Ask for less, or one thing at a time.")).toBeTruthy();
    expect(within(panel()).queryByRole("button", { name: "Retry" })).toBeNull();
    expect(panel().querySelector(".pl-ended__icon")).not.toBeNull();
    await waitFor(() => expect((screen.getByLabelText("Message to Ask AI") as HTMLTextAreaElement).value).toBe("Everything about leads"));
  });

  it.each([
    [{ code: "provider_http_error", status: 401 }, "The model refused its API key. It may have expired or been revoked. An admin needs to set a new key on the server. Nothing was changed.", false],
    [{ code: "provider_http_error", status: 429 }, "The model provider is limiting requests right now. Wait a minute and try again. Nothing was changed.", true],
    [{ code: "provider_http_error", status: 529 }, "The model provider is having trouble. Try again in a few minutes. Nothing was changed.", true],
    [{ code: "provider_bad_response" }, "The model provider is having trouble. Try again in a few minutes. Nothing was changed.", true],
    [{ code: "provider_http_error", status: 402 }, "The model provider refused the request (HTTP 402). An admin can check the provider account and key. Nothing was changed.", false],
    [{ code: "model_not_found" }, "The model set on the server isn't available. An admin needs to check the model name. Nothing was changed.", false],
    [{ code: "invalid_config" }, "The model isn't set up correctly on the server. An admin needs to check its settings. Nothing was changed.", false],
  ] as const)("a failed answer %j shows its cause's text, Retry only where it can help", async (error, text, retry) => {
    const api = setup();
    api.on("POST", chat, { body: { status: "failed", error, trace } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    expect(await within(panel()).findByText(text)).toBeTruthy();
    expect(within(panel()).queryByText(/say it another way/)).toBeNull();
    expect(panel().querySelector(".pl-ended__icon")).not.toBeNull();
    expect(!!within(panel()).queryByRole("button", { name: "Retry" })).toBe(retry);
    await waitFor(() => expect((screen.getByLabelText("Message to Ask AI") as HTMLTextAreaElement).value).toBe("Leads by stage"));
  });

  it("Retry only where trying again can help: provider_unreachable and a 5xx have it; widget_not_found and a rejected query do not", async () => {
    for (const [answer, text, retry] of [
      [{ body: { status: "failed", error: { code: "provider_unreachable" }, trace } }, /could not be reached/, true],
      [{ status: 503, body: { error: "unavailable" } }, "Something went wrong. Try again.", true],
      [{ status: 404, body: { error: "widget_not_found" } }, "That widget no longer exists.", false],
      [{ status: 422, body: { error: "query_rejected" } }, "Something went wrong. Try again.", false],
    ] as const) {
      const api = setup();
      api.on("POST", chat, answer);
      const { user, unmount } = renderApp(api, { hash: "#/dashboards/new" });
      await send(user, "Leads by stage");
      expect(await within(panel()).findByText(text)).toBeTruthy();
      expect(within(panel()).queryByRole("button", { name: "Retry" }) !== null, String(text)).toBe(retry);
      unmount();
      cleanup();
    }
  });

  it("remote_not_allowed links Settings for an admin only, with no Retry", async () => {
    const api = setup();
    api.on("POST", chat, { body: { status: "failed", error: { code: "remote_not_allowed" }, trace } });
    api.on("GET", "/api/v1/session", { body: { kind: "user", role: "editor", label: "Ed" } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    await within(panel()).findByText(/Ask an admin to allow remote models\./);
    expect(within(panel()).queryByRole("link", { name: "Settings" })).toBeNull();
    expect(within(panel()).queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("Stop aborts the request, shows Stopped with Retry, puts the request back with the cursor at its end, and Retry sends the bubble's request", async () => {
    const api = setup();
    let calls = 0;
    api.on("POST", chat, () => (++calls === 1 ? new Promise<Answer>(() => {}) : { body: changesAnswer(2) }));
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    const first = (await api.waitForCalls("POST", chat, 1))[0]!;
    await user.click(await screen.findByRole("button", { name: "Stop" }));
    expect(first.signal?.aborted).toBe(true);
    expect(await within(panel()).findByText("Stopped. Nothing changed.")).toBeTruthy();
    expect(panel().querySelector(".pl-ended__icon")).toBeNull();
    expect(panel().getAttribute("data-state")).toBe("idle");
    expect(within(panel()).getByText("Leads by stage", { selector: ".pl-msg--user, .pl-msg--user *" })).toBeTruthy(); // the bubble stays
    const field = await box();
    await waitFor(() => expect(field.value).toBe("Leads by stage"));
    await waitFor(() => expect(field.selectionStart).toBe("Leads by stage".length));
    // edited meanwhile: Retry sends the bubble's request, the field keeps its text
    await user.type(field, " by month");
    await user.click(within(panel()).getByRole("button", { name: "Retry" }));
    expect((await api.waitForCalls("POST", chat, 2))[1]?.body).toEqual({ message: "Leads by stage", baseVersion: 1 });
    expect(await within(panel()).findByText("I added two widgets.")).toBeTruthy();
    expect((await box()).value).toBe("Leads by stage by month");
  });

  it("what was typed while it ran is not overwritten by the stopped request", async () => {
    const api = setup();
    api.on("POST", chat, () => new Promise<Answer>(() => {}));
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    await user.type(await box(), "and by month{Enter}");
    expect((await box()).value).toBe("and by month"); // Enter does nothing while it works
    expect(api.callsTo("POST", chat)).toHaveLength(1);
    await user.click(await screen.findByRole("button", { name: "Stop" }));
    await within(panel()).findByText("Stopped. Nothing changed.");
    expect((await box()).value).toBe("and by month");
  });

  it("Stop after the server stored the version: the reload shows the stored answer in place of Stopped, and the request does not come back", async () => {
    const api = setup();
    api.on("POST", chat, () => new Promise<Answer>(() => {}));
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    await api.waitForCalls("POST", chat, 1);
    api.on("GET", chat, { body: { version: 2, messages: [userMsg("m1", "Leads by stage"), { id: "m2", role: "assistant", text: "I added two widgets.", at, outcome: "changes", version: 2, detail: { changes: added } }] } });
    api.on("GET", `/api/v1/dashboards/${EMPTY_ID}`, { body: { id: EMPTY_ID, sourceId: "s1", title: "Untitled dashboard", version: 2, updatedAt: at, dashboard: D } });
    await user.click(await screen.findByRole("button", { name: "Stop" }));
    expect(await within(panel()).findByText("I added two widgets.")).toBeTruthy();
    await waitFor(() => expect(within(panel()).queryByText("Stopped. Nothing changed.")).toBeNull());
    expect((await box()).value).toBe("");
  });

  it("a failed first store brings the text back and stores no dashboard; Retry is offered for a 5xx", async () => {
    const api = setup();
    api.on("POST", "/api/v1/dashboards", { status: 500, body: { error: "x" } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await user.type(await startBox(), "Revenue per month{Enter}");
    await within(panel()).findByRole("button", { name: "Retry" });
    await waitFor(async () => expect((await box()).value).toBe("Revenue per month"));
    expect(api.callsTo("POST", chat)).toHaveLength(0);
  });

  it("the local-model line shows from 10 s for the provider ollama only, and the counter from 5 s", async () => {
    for (const [provider, local] of [["ollama", true], ["anthropic", false]] as const) {
      const api = setup();
      api.on("GET", "/api/v1/settings", { body: { model: { provider } } });
      api.on("POST", chat, () => new Promise<Answer>(() => {}));
      // the clock runs on with real time, so the app and the test's waits still work; the jumps below add to it
      vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setInterval", "clearInterval", "Date"] });
      try {
        const { user, unmount } = renderApp(api, { hash: "#/dashboards/new" });
        await send(user, "Leads by stage");
        await api.waitForCalls("GET", "/api/v1/settings", 1);
        await within(panel()).findByText("Working on your request");
        expect(panel().querySelector(".pl-working__count")).toBeNull();
        await act(async () => void vi.advanceTimersByTime(6000));
        expect(panel().querySelector(".pl-working__count")).not.toBeNull();
        expect(panel().querySelector(".pl-working__local")).toBeNull();
        await act(async () => void vi.advanceTimersByTime(5000));
        expect(panel().querySelector(".pl-working__local") !== null, provider).toBe(local);
        unmount();
        cleanup();
      } finally {
        vi.useRealTimers();
      }
    }
  });

  it("a late reload after Stop does not clear the turn that Retry started meanwhile", async () => {
    const api = setup();
    api.on("POST", chat, () => new Promise<Answer>(() => {}));
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    await api.waitForCalls("POST", chat, 1);
    let release!: (a: Answer) => void;
    api.on("GET", chat, () => new Promise<Answer>((r) => (release = r)));
    await user.click(await screen.findByRole("button", { name: "Stop" }));
    await user.click(await within(panel()).findByRole("button", { name: "Retry" }));
    await api.waitForCalls("POST", chat, 2);
    await act(async () => release({ body: { version: 2, messages: [userMsg("m1", "Leads by stage"), { id: "m2", role: "assistant", text: "Stored.", at, outcome: "message" }] } }));
    expect(panel().getAttribute("data-state")).toBe("thinking");
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy();
  });

  it("Stop is aria-disabled with the tooltip Saving the dashboard while the first dashboard is stored, then becomes active", async () => {
    const api = setup();
    let store!: (a: Answer) => void;
    api.on("POST", "/api/v1/dashboards", () => new Promise<Answer>((r) => (store = r)));
    api.on("POST", chat, () => new Promise<Answer>(() => {}));
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await user.type(await startBox(), "Revenue per month{Enter}");
    const stop = await screen.findByRole("button", { name: "Stop" });
    expect(stop.getAttribute("aria-disabled")).toBe("true");
    expect(stop.hasAttribute("disabled")).toBe(false);
    await user.hover(stop);
    expect(await screen.findByText("Saving the dashboard")).toBeTruthy();
    await user.click(stop);
    expect(within(panel()).queryByText("Stopped. Nothing changed.")).toBeNull();
    await act(async () => store({ body: { id: EMPTY_ID, sourceId: "s1", title: "Untitled dashboard", version: 1, updatedAt: at, dashboard: { version: 2, title: "Untitled dashboard", widgets: [] } } }));
    const sent = (await api.waitForCalls("POST", chat, 1))[0]!;
    expect(sent.signal?.aborted).toBe(false);
    expect(panel().getAttribute("data-state")).toBe("thinking");
    const active = screen.getByRole("button", { name: "Stop" });
    expect(active.hasAttribute("aria-disabled")).toBe(false);
    await user.click(active);
    expect(sent.signal?.aborted).toBe(true);
  });

  it("a 200 with an unreadable body is treated like a network failure: Retry", async () => {
    const api = setup();
    api.on("POST", chat, { file: "not json" });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    expect(await within(panel()).findByRole("button", { name: "Retry" })).toBeTruthy();
  });

  it("Undo is unavailable while a turn runs, with the tooltip Wait for the answer", async () => {
    const api = setup();
    let calls = 0;
    api.on("POST", chat, () => (++calls === 1 ? { body: changesAnswer(2) } : new Promise<Answer>(() => {})));
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    const undo = await within(panel()).findByRole("button", { name: "Undo" });
    expect(undo.getAttribute("aria-disabled")).toBe("false");
    await send(user, "Add a table");
    await waitFor(() => expect(panel().getAttribute("data-state")).toBe("thinking"));
    const waiting = within(panel()).getByRole("button", { name: "Undo" });
    expect(waiting.getAttribute("aria-disabled")).toBe("true");
    act(() => waiting.focus());
    expect((await screen.findByRole("tooltip")).textContent).toBe("Wait for the answer");
  });

  it("a network error is a sentence and Retry, never the raw error", async () => {
    const api = setup();
    api.on("POST", chat, { status: 500, body: { error: "boom" } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    expect(await within(panel()).findByText("Something went wrong. Try again.")).toBeTruthy();
    expect(within(panel()).getByRole("button", { name: "Retry" })).toBeTruthy();
  });
});

describe("the selected widget", () => {
  async function built() {
    const api = setup();
    api.on("POST", chat, { body: changesAnswer(2) });
    const r = renderApp(api, { hash: "#/dashboards/new" });
    await send(r.user, "Leads by stage");
    const leads = await screen.findByRole("region", { name: "Leads" });
    await within(leads).findByText("30");
    return { api, ...r, leads };
  }

  it("a click on the widget's body shows the chip and a message is limited to that widget; the chip clears", async () => {
    const { api, user } = await built();
    await user.click(within(screen.getByRole("region", { name: "Leads by stage" })).getByRole("heading", { level: 2 }));
    expect(within(panel()).getByText("Leads by stage", { selector: ".pl-chip__title" })).toBeTruthy();
    expect((await box()).placeholder).toBe("Describe a change to this widget");
    api.on("POST", chat, { body: { ...changesAnswer(3), user: userMsg("u2", "Use the average", "leads-by-stage") } });
    await send(user, "Use the average");
    await waitFor(() => expect(api.callsTo("POST", chat)).toHaveLength(2));
    expect((await api.waitForCalls("POST", chat, 2))[1]?.body).toEqual({ message: "Use the average", baseVersion: 2, widgetId: "leads-by-stage" });
    await user.click(within(panel()).getByRole("button", { name: "Clear selected widget Leads by stage" }));
    expect(within(panel()).queryByText("Leads by stage", { selector: ".pl-chip__title" })).toBeNull();
    await send(user, "Add a table");
    await waitFor(() => expect(api.callsTo("POST", chat)).toHaveLength(3));
    expect((await api.waitForCalls("POST", chat, 3))[2]?.body).toEqual({ message: "Add a table", baseVersion: 3 });
  });

  const marked = (name: string) => screen.getByRole("region", { name }).querySelector("[data-selected]")?.getAttribute("data-selected");
  const chip = () => within(panel()).queryByText("Leads", { selector: ".pl-chip__title" });

  it("the selection and the chip are one state: the chip's x clears the card's selection and closes the inspector", async () => {
    const { user } = await built();
    await user.click(screen.getByRole("button", { name: "Show query for Leads" }));
    expect(marked("Leads")).toBe("true");
    expect(screen.getByRole("complementary", { name: "Leads" })).toBeTruthy();
    await user.click(within(panel()).getByRole("button", { name: "Clear selected widget Leads" }));
    expect(chip()).toBeNull();
    expect(marked("Leads")).toBe("false");
    await waitFor(() => expect(screen.queryByRole("complementary", { name: "Leads" })).toBeNull());
  });

  it("a click on the empty canvas clears it", async () => {
    const { user, container } = await built();
    await user.click(within(screen.getByRole("region", { name: "Leads" })).getByRole("heading", { level: 2 }));
    expect(chip()).toBeTruthy();
    expect(marked("Leads")).toBe("true");
    await user.click(container.querySelector(".canvas-grid") as HTMLElement);
    expect(chip()).toBeNull();
    expect(marked("Leads")).toBe("false");
  });

  it("Esc clears it", async () => {
    const { user } = await built();
    await user.click(within(screen.getByRole("region", { name: "Leads" })).getByRole("heading", { level: 2 }));
    expect(chip()).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(chip()).toBeNull();
    expect(marked("Leads")).toBe("false");
  });

  it("Show query and Edit scope the widget too", async () => {
    const { user } = await built();
    await user.click(screen.getByRole("button", { name: "Show query for Leads per month" }));
    expect(within(panel()).getByText("Leads per month", { selector: ".pl-chip__title" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Edit Leads" }));
    expect(within(panel()).getByText("Leads", { selector: ".pl-chip__title" })).toBeTruthy();
  });

  it("a scope whose widget is gone is dropped", async () => {
    const { api, user } = await built();
    await user.click(within(screen.getByRole("region", { name: "Leads" })).getByRole("heading", { level: 2 }));
    expect(within(panel()).getByText("Leads", { selector: ".pl-chip__title" })).toBeTruthy();
    api.on("POST", chat, { body: { ...changesAnswer(3), user: userMsg("u2", "x"), assistant: { ...changesAnswer(3).assistant, id: "a2" }, dashboard: { ...D, widgets: D.widgets.filter((w) => w.id !== "leads-total") } } });
    await send(user, "Remove the first card");
    await waitFor(() => expect(screen.queryByRole("region", { name: "Leads" })).toBeNull());
    expect(within(panel()).queryByText("Leads", { selector: ".pl-chip__title" })).toBeNull();
  });

  it("hovering or focusing a summary row puts that widget in peek, never the wash; leaving removes it", async () => {
    const { user } = await built();
    const row = within(panel()).getByText("Leads by stage", { selector: ".pl-summary__title" }).closest("li")!;
    const region = () => screen.getByRole("region", { name: "Leads by stage" });
    const shell = () => region().querySelector<HTMLElement>(".pl-shell")!;
    const wash = () => region().querySelector<HTMLElement>(".pl-shell__wash");
    await waitFor(() => expect(wash()?.getAttribute("data-phase")).toBe("in"));
    // the turn's own wash ends first
    for (const type of ["animationend", "webkitAnimationEnd"]) fireEvent(wash()!, new Event(type, { bubbles: true }));
    // held HIGHLIGHT_HOLD_MS (1200 ms, real timers here), then out
    await waitFor(() => expect(wash()?.getAttribute("data-phase")).toBe("out"), { timeout: 3000 });
    for (const type of ["animationend", "webkitAnimationEnd"]) fireEvent(wash() ?? document.body, new Event(type, { bubbles: true }));
    await waitFor(() => expect(wash()).toBeNull());
    expect(shell().classList.contains("pl-shell--peek")).toBe(false);
    await user.hover(row);
    expect(shell().classList.contains("pl-shell--peek")).toBe(true);
    expect(wash()).toBeNull();
    await user.unhover(row);
    expect(shell().classList.contains("pl-shell--peek")).toBe(false);
    act(() => row.querySelector("button")!.focus());
    expect(shell().classList.contains("pl-shell--peek")).toBe(true);
    expect(document.activeElement).toBe(row.querySelector("button"));
    expect(wash()).toBeNull();
    act(() => row.querySelector("button")!.blur());
    expect(shell().classList.contains("pl-shell--peek")).toBe(false);
  });

  it("'Change' on an assumption of the Query tab puts its sentence in the box and scopes the widget", async () => {
    const api = setup();
    const w = JSON.parse(JSON.stringify(D)) as typeof D;
    (w.widgets[0] as { assumptions?: string[] }).assumptions = ["Counts all leads."];
    api.on("POST", chat, { body: { ...changesAnswer(2), dashboard: w } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    const leads = await screen.findByRole("region", { name: "Leads" });
    await within(leads).findByText("30");
    await user.click(screen.getByRole("button", { name: "Show query for Leads" }));
    await user.click(await screen.findByRole("button", { name: "Change: Counts all leads." }));
    await waitFor(() => expect((screen.getByLabelText("Message to Ask AI") as HTMLTextAreaElement).value).toBe('Change this: "Counts all leads.". Instead: '));
    expect(within(panel()).getByText("Leads", { selector: ".pl-chip__title" })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Message to Ask AI")));
  });
});

describe("collapse", () => {
  it("collapses to the strip, remembers it, opens again, and shows a dot for an answer that came while collapsed", async () => {
    const api = setup();
    let release!: (a: Answer) => void;
    api.on("POST", chat, () => new Promise<Answer>((r) => (release = r)));
    const { user, unmount } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    await user.click(within(panel()).getByRole("button", { name: "Collapse Ask AI" }));
    expect(window.localStorage.getItem("paneloom.chat.collapsed")).toBe("1");
    const open = screen.getByRole("button", { name: "Open Ask AI" });
    expect(open.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("img", { name: "New answer" })).toBeNull();
    await act(async () => release({ body: changesAnswer(2) }));
    const dot = await screen.findByRole("img", { name: "New answer" });
    // the dot sits in the strip with the "Open Ask AI" button, to be placed at its top right corner
    expect(dot.parentElement?.contains(open)).toBe(true);
    expect(dot.className).toBe("pl-chat__unread");
    await user.click(open);
    expect(screen.queryByRole("img", { name: "New answer" })).toBeNull();
    expect(window.localStorage.getItem("paneloom.chat.collapsed")).toBe("0");
    unmount();
  });

  it("starts collapsed when the browser remembers it", async () => {
    window.localStorage.setItem("paneloom.chat.collapsed", "1");
    const api = setup();
    api.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 1, updatedAt: at, dashboard: D } });
    api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 1, messages: [] } });
    answerAll(api, "d1");
    renderApp(api, { hash: "#/dashboards/d1" });
    expect(await screen.findByRole("button", { name: "Open Ask AI" })).toBeTruthy();
  });

  it("works when storage is blocked", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const api = setup();
    api.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 1, updatedAt: at, dashboard: D } });
    api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 1, messages: [] } });
    answerAll(api, "d1");
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Collapse Ask AI" }));
    expect(screen.getByRole("button", { name: "Open Ask AI" })).toBeTruthy();
  });
});

describe("layout rules", () => {
  async function open(width: number, collapsed = false) {
    viewport(width);
    if (collapsed) window.localStorage.setItem("paneloom.chat.collapsed", "1");
    const api = setup();
    api.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 1, updatedAt: at, dashboard: D } });
    api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 1, messages: [] } });
    answerAll(api, "d1");
    const r = renderApp(api, { hash: "#/dashboards/d1" });
    await within(await screen.findByRole("region", { name: "Leads" })).findByText("30");
    await r.user.click(screen.getByRole("button", { name: "Show query for Leads" }));
    return r;
  }

  it("at 1387 px with the panel open the inspector floats over the canvas, and the canvas keeps its width", async () => {
    await open(1387);
    expect(screen.getByRole("complementary", { name: "Leads" }).className).toContain("pl-inspector--overlay");
    expect(document.querySelector(".canvas-layout--push")).toBeNull();
  });

  it("from 1388 px with the panel open the inspector sits beside the canvas (review item 6: the canvas keeps 600 px)", async () => {
    await open(1388);
    expect(screen.getByRole("complementary", { name: "Leads" }).className).toContain("pl-inspector--push");
    expect(document.querySelector(".canvas-layout--push")).not.toBeNull();
  });

  it("collapsed the inspector sits beside the canvas from 1096 px and floats below", async () => {
    await open(1096, true);
    expect(screen.getByRole("complementary", { name: "Leads" }).className).toContain("pl-inspector--push");
    cleanup();
    await open(1095, true);
    expect(screen.getByRole("complementary", { name: "Leads" }).className).toContain("pl-inspector--overlay");
  });

  it("beside the canvas the selected widget is scrolled into view once the layout has settled, with block nearest; the panel stays open", async () => {
    const spy = vi.fn();
    const had = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = spy;
    try {
      await open(1440);
      await waitFor(() => expect(spy).toHaveBeenCalledWith({ block: "nearest" }));
      expect(spy.mock.contexts[0]).toBe(document.querySelector('[data-widget-id="leads-total"]'));
      expect(screen.getByRole("complementary", { name: "Ask AI" })).toBeTruthy();
    } finally {
      HTMLElement.prototype.scrollIntoView = had;
    }
  });

  it("at 1800 px with the panel open it sits beside the canvas", async () => {
    await open(1800);
    expect(screen.getByRole("complementary", { name: "Leads" }).className).toContain("pl-inspector--push");
  });

  it("under 1024 px the draft has no sheet button; the first request opens the sheet on its box", async () => {
    viewport(900);
    const api = setup();
    api.on("POST", chat, { body: changesAnswer(2) });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await startBox();
    expect(screen.queryByRole("complementary", { name: "Ask AI" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Ask AI/ })).toBeNull();
    await send(user, "Leads by stage");
    expect((await screen.findByRole("complementary", { name: "Ask AI" })).getAttribute("data-sheet")).toBe("true");
    expect(await within(panel()).findByText("I added two widgets.")).toBeTruthy();
  });
});

describe("roles and accessibility", () => {
  it("a viewer reads the conversation but has no box", async () => {
    const api = setup();
    api.on("GET", "/api/v1/session", { body: { ok: true, version: "1", actor: { kind: "user", role: "viewer", label: "V" } } });
    api.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 1, updatedAt: at, dashboard: D } });
    api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 1, messages: [userMsg("m1", "hi"), { id: "m2", role: "assistant", text: "hello", at, outcome: "message" }] } });
    answerAll(api, "d1");
    renderApp(api, { hash: "#/dashboards/d1" });
    expect(await within(await screen.findByRole("log")).findByText("hello")).toBeTruthy();
    expect(screen.queryByLabelText("Message to Ask AI")).toBeNull();
    expect(within(panel()).getByText("You can view this conversation but can’t send messages.")).toBeTruthy();
  });

  it("the log is a polite live region, the box is labelled, and the visibility is said under it (no source line)", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    const field = await box();
    const log = screen.getByRole("log", { name: "Conversation" });
    expect(log.getAttribute("aria-live")).toBe("polite");
    expect(field.getAttribute("aria-label")).toBe("Message to Ask AI");
    expect(await within(panel()).findByText("Visible to everyone with access to this dashboard.")).toBeTruthy();
    expect(within(panel()).queryByText(/^Source:/)).toBeNull();
  });

  it("a new message is a live-region child and focus stays in the panel box", async () => {
    const api = setup();
    api.on("POST", chat, { body: changesAnswer(2) });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    const field = await box();
    await within(screen.getByRole("log")).findByText("I added two widgets.");
    expect(document.activeElement).toBe(field);
  });
});

describe("the Ask AI sheet", () => {
  it("closing it gives the focus back to the Ask AI button, by Escape and by the close button", async () => {
    viewport(400);
    const api = setup();
    api.on("GET", `/api/v1/dashboards/${EMPTY_ID}/chat`, { body: { version: 1, messages: [{ id: "m1", role: "user", text: "revenue", createdAt: "2026-11-16T10:00:00.000Z" }] } });
    const { user } = renderApp(api, { hash: `#/dashboards/${EMPTY_ID}` });
    for (const close of [() => user.keyboard("{Escape}"), () => user.click(screen.getByRole("button", { name: "Close Ask AI" }))]) {
      await user.click(await screen.findByRole("button", { name: "Ask AI" }));
      await close();
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Ask AI" })));
    }
  });
});
