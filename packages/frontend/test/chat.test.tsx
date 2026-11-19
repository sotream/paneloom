import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { D, EMPTY_ID, emptyDashboardApi, fakeApi, renderApp, SRC, type Answer } from "./helpers.js";
import { answerAll, viewport } from "./canvas-helpers.js";

const real = window.matchMedia;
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
  await user.type(await box(), `${text}{Enter}`);
}

describe("a new dashboard", () => {
  it("creates the empty dashboard, shows the Ask AI panel with the source and suggestions, and focuses the box", async () => {
    const api = setup();
    api.on("GET", `/api/v1/sources/${SRC.id}/suggestions`, { body: { suggestions: ["Total leads", "Leads by stage"] } });
    renderApp(api, { hash: "#/dashboards/new" });
    const field = await box();
    expect((await api.waitForCalls("POST", "/api/v1/dashboards", 1))[0]?.body).toEqual({ sourceId: "s1", dashboard: { version: 2, title: "Untitled dashboard", widgets: [] } });
    expect(window.location.hash).toBe(`#/dashboards/${EMPTY_ID}`);
    await waitFor(() => expect(panel().getAttribute("data-state")).toBe("new"));
    expect(within(panel()).getByText("Describe the dashboard you want")).toBeTruthy();
    expect((within(panel()).getByLabelText("Data source") as HTMLSelectElement).value).toBe("s1");
    expect(await within(panel()).findByRole("button", { name: "Total leads" })).toBeTruthy();
    expect(screen.getByText(/This dashboard is empty/)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field));
    // a click on a suggestion fills the box
    await userEventClick("Leads by stage");
    expect(field.value).toBe("Leads by stage");
  });

  it("draws the empty panel: the heading, the line, then in the composer Data source, the select, the box and the note (no Source line, no ideas-on-the-canvas)", async () => {
    const api = setup();
    api.on("GET", `/api/v1/sources/${SRC.id}/suggestions`, { body: { suggestions: ["Total leads"] } });
    renderApp(api, { hash: "#/dashboards/new" });
    const field = await box();
    const aside = panel();
    const heading = await within(aside).findByText("Describe the dashboard you want");
    expect(heading.tagName).toBe("H3");
    expect(heading.className).toContain("pl-t-heading");
    const line = within(aside).getByText("Say what you want to see, in your own words. Paneloom picks the widgets and shows the query behind every number.");
    expect(line.className).toContain("pl-t-body");
    expect(aside.textContent).not.toMatch(/canvas/i);
    // the suggestions stay in the panel, under the line
    const ideas = await within(aside).findByRole("group", { name: "Suggestions" });
    expect(line.compareDocumentPosition(ideas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const footer = aside.querySelector(".pl-chat__footer") as HTMLElement;
    const select = within(footer).getByLabelText("Data source");
    expect(footer.contains(ideas)).toBe(false);
    expect(select.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(field.getAttribute("placeholder")).toBe("Describe the dashboard you want");
    expect(within(footer).queryByText(/^Source:/)).toBeNull();
    expect(footer.querySelector(".pl-msgbox__source")).toBeNull();
    expect(footer.querySelector(".pl-msgbox__caption")?.textContent).toBe("Visible to everyone with access to this dashboard.");
  });

  it("after the first message the composer says 'Source: <name>' and the note as two lines, and the select is gone", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    await waitFor(() => expect(panel().getAttribute("data-state")).not.toBe("new"));
    const footer = panel().querySelector(".pl-chat__footer") as HTMLElement;
    expect(within(footer).queryByLabelText("Data source")).toBeNull();
    expect([...footer.querySelectorAll(".pl-msgbox__lines > p")].map((l) => l.textContent)).toEqual(["Source: CRM", "Visible to everyone with access to this dashboard."]);
    expect(panel().querySelector(".chat-intro")).toBeNull();
  });

  it("preselects the last source used", async () => {
    window.localStorage.setItem("paneloom.chat.source", "s2");
    const api = setup({ sources: [SRC, { ...SRC, id: "s2", key: "sales", name: "Sales" }] });
    emptyDashboardApi(api, { sourceId: "s2" });
    renderApp(api, { hash: "#/dashboards/new" });
    await box();
    await waitFor(() => expect(api.callsTo("POST", "/api/v1/dashboards")[0]?.body).toMatchObject({ sourceId: "s2" }));
    const select = (await within(panel()).findByLabelText("Data source")) as HTMLSelectElement;
    await waitFor(() => expect(select.value).toBe("s2"));
  });

  it("changing the source of the empty dashboard moves the same dashboard: one PUT, no delete, no second create (decision E)", async () => {
    const api = setup({ sources: [SRC, { ...SRC, id: "s2", key: "sales", name: "Sales" }] });
    api.on("PUT", `/api/v1/dashboards/${EMPTY_ID}`, { body: { id: EMPTY_ID, sourceId: "s2", title: "Untitled dashboard", version: 2, updatedAt: at, dashboard: { version: 2, title: "Untitled dashboard", widgets: [] } } });
    api.on("GET", "/api/v1/sources/s2/suggestions", { body: { suggestions: ["Sales per month"] } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await box();
    await user.selectOptions(await within(panel()).findByLabelText("Data source"), "s2");
    expect((await api.waitForCalls("PUT", `/api/v1/dashboards/${EMPTY_ID}`, 1))[0]?.body).toEqual({ baseVersion: 1, dashboard: { version: 2, title: "Untitled dashboard", widgets: [] }, sourceId: "s2" });
    expect(await within(panel()).findByRole("button", { name: "Sales per month" })).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(1);
    expect(api.callsTo("DELETE", `/api/v1/dashboards/${EMPTY_ID}`)).toHaveLength(0);
    expect(window.localStorage.getItem("paneloom.chat.source")).toBe("s2");
    expect(window.location.hash).toBe(`#/dashboards/${EMPTY_ID}`);
  });

  it("an empty dashboard opened later still offers the source select; one with a widget shows the source as text (review item 3)", async () => {
    const two = [SRC, { ...SRC, id: "s2", key: "sales", name: "Sales" }];
    const empty = fakeApi();
    empty.on("GET", "/api/v1/sources", { body: { sources: two } });
    empty.on("GET", "/api/v1/dashboards/d9", { body: { id: "d9", sourceId: "s1", title: "Later", version: 3, updatedAt: at, dashboard: { version: 2, title: "Later", widgets: [] } } });
    empty.on("GET", "/api/v1/dashboards/d9/chat", { body: { version: 3, messages: [] } });
    empty.on("GET", "/api/v1/sources/s1/suggestions", { body: { suggestions: [] } });
    const first = renderApp(empty, { hash: "#/dashboards/d9" });
    expect((await within(await screen.findByRole("complementary", { name: "Ask AI" })).findByLabelText("Data source")) as HTMLSelectElement).toBeTruthy();
    first.unmount();

    const full = setup({ sources: two });
    full.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 2, updatedAt: at, dashboard: D } });
    full.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 2, messages: [] } });
    answerAll(full, "d1");
    renderApp(full, { hash: "#/dashboards/d1" });
    await screen.findByRole("log", { name: "Conversation" });
    expect(within(panel()).queryByLabelText("Data source")).toBeNull();
  });

  it("an empty dashboard that has had a widget (sourceLocked) shows the source as text: the UI does not offer what the server refuses", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { body: { sources: [SRC, { ...SRC, id: "s2", key: "sales", name: "Sales" }] } });
    api.on("GET", "/api/v1/dashboards/d9", { body: { id: "d9", sourceId: "s1", title: "Emptied", version: 5, updatedAt: at, sourceLocked: true, dashboard: { version: 2, title: "Emptied", widgets: [] } } });
    api.on("GET", "/api/v1/dashboards/d9/chat", { body: { version: 5, messages: [] } });
    api.on("GET", "/api/v1/sources/s1/suggestions", { body: { suggestions: [] } });
    renderApp(api, { hash: "#/dashboards/d9" });
    const aside = await screen.findByRole("complementary", { name: "Ask AI" });
    await within(aside).findByLabelText("Message to Ask AI");
    expect(within(aside).queryByLabelText("Data source")).toBeNull();
    expect(aside.querySelector(".pl-msgbox__source")?.textContent).toBe(`Source: ${SRC.name}`);
  });

  it("when the server says the source is locked the panel says so and keeps the old source", async () => {
    const api = setup({ sources: [SRC, { ...SRC, id: "s2", key: "sales", name: "Sales" }] });
    api.on("PUT", `/api/v1/dashboards/${EMPTY_ID}`, { status: 409, body: { error: "source_locked", message: "x" } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await box();
    const select = (await within(panel()).findByLabelText("Data source")) as HTMLSelectElement;
    await user.selectOptions(select, "s2");
    expect((await screen.findByRole("alert")).textContent).toBe("This dashboard has had a widget, so its source can no longer change.");
    expect(select.value).toBe("s1");
  });

  it("with no source it says to connect one and creates nothing", async () => {
    const api = setup({ sources: [] });
    renderApp(api, { hash: "#/dashboards/new" });
    expect(await screen.findByText(/Connect a data source first\./)).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
    expect(screen.queryByRole("complementary", { name: "Ask AI" })).toBeNull();
  });

  it("leaving without a message keeps the empty dashboard: it was created and nothing deleted", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await box();
    // the bar's link (the page also has the nested header's link back to Dashboards once the dashboard exists)
    await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Dashboards" }));
    await waitFor(() => expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(1));
    expect(api.callsTo("DELETE", `/api/v1/dashboards/${EMPTY_ID}`)).toHaveLength(0);
  });
});

async function userEventClick(name: string) {
  const { userEvent } = await import("@testing-library/user-event");
  await userEvent.setup().click(within(panel()).getByRole("button", { name }));
}

describe("one conversation builds and edits", () => {
  it("the first message builds: the widgets appear, the answer has steps, a summary and Undo, and the changed widgets are washed", async () => {
    const api = setup();
    api.on("POST", chat, { body: changesAnswer(2) });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    expect((await api.waitForCalls("POST", chat, 1))[0]?.body).toEqual({ message: "Leads by stage", baseVersion: 1 });
    const log = screen.getByRole("log", { name: "Conversation" });
    expect(await within(log).findByText("I added two widgets.")).toBeTruthy();
    expect(within(log).getByText("Leads by stage", { selector: ".pl-msg--user *, .pl-msg--user" })).toBeTruthy();
    expect(within(log).getAllByRole("listitem").map((li) => li.textContent)).toEqual(expect.arrayContaining(["Read your request, done", "Built and checked 2 widgets, done", "Saved version 2, done"]));
    expect(within(log).getByRole("list", { name: "Changes" }).textContent).toContain("AddedLeads");
    expect(panel().getAttribute("data-state")).toBe("idle");
    // the canvas has the dashboard and washes the changed widgets once they show data
    const leads = await screen.findByRole("region", { name: "Leads" });
    await within(leads).findByText("30");
    await waitFor(() => expect(leads.querySelector(".pl-shell__wash")).not.toBeNull());
    expect(screen.getByRole("region", { name: "Leads per month" }).querySelector(".pl-shell__wash")).toBeNull();
    expect((await box()).value).toBe("");
    expect(screen.queryByText(/This dashboard is empty/)).toBeNull();
  });

  it("while the model works the panel is thinking with a working step, then idle", async () => {
    const api = setup();
    let release!: (a: Answer) => void;
    api.on("POST", chat, () => new Promise<Answer>((r) => (release = r)));
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    await waitFor(() => expect(panel().getAttribute("data-state")).toBe("thinking"));
    expect(within(panel()).getByText("Reading your request")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => release({ body: changesAnswer(2) }));
    await waitFor(() => expect(panel().getAttribute("data-state")).toBe("idle"));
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
    expect((await api.waitForCalls("POST", `/api/v1/dashboards/${EMPTY_ID}/revert`, 1))[0]?.body).toEqual({ toVersion: 1 });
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
  it("lists the widgets with Apply; nothing is removed until Apply, which saves the dashboard without them", async () => {
    const api = setup();
    api.on("POST", chat, { body: changesAnswer(2) });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    await screen.findByRole("region", { name: "Leads" });
    api.on("POST", chat, { body: { status: "ok", outcome: "propose_remove", version: 2, user: userMsg("u2", "Remove the table"), assistant: { id: "a2", role: "assistant", text: "Remove these two?", at, outcome: "propose_remove", detail: { widgets: [{ id: "leads-total", title: "Leads" }, { id: "recent-leads", title: "Recent leads" }] } }, trace } });
    const rest = { ...D, widgets: D.widgets.filter((w) => w.id !== "leads-total" && w.id !== "recent-leads") };
    api.on("PUT", `/api/v1/dashboards/${EMPTY_ID}`, { body: { id: EMPTY_ID, sourceId: "s1", title: D.title, version: 3, updatedAt: at, dashboard: rest } });
    await send(user, "Remove the table");
    const apply = await within(panel()).findByRole("button", { name: "Apply" });
    expect(api.callsTo("PUT", `/api/v1/dashboards/${EMPTY_ID}`)).toHaveLength(0);
    expect(screen.getByRole("region", { name: "Recent leads" })).toBeTruthy();
    await user.click(apply);
    const put = (await api.waitForCalls("PUT", `/api/v1/dashboards/${EMPTY_ID}`, 1))[0]?.body as { baseVersion: number; dashboard: typeof D };
    expect(put.baseVersion).toBe(2);
    expect(put.dashboard.widgets.map((w) => w.id)).toEqual(rest.widgets.map((w) => w.id));
    expect(await within(panel()).findByText("Removed")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("region", { name: "Recent leads" })).toBeNull());
  });
});

describe("a stale or failed turn", () => {
  it("409 version_changed says the dashboard changed and Send again sends the same message on the new version", async () => {
    const api = setup();
    let calls = 0;
    api.on("POST", chat, () => (++calls === 1 ? { status: 409, body: { error: "version_changed", currentVersion: 4 } } : { body: changesAnswer(5) }));
    api.on("GET", `/api/v1/dashboards/${EMPTY_ID}`, { body: { id: EMPTY_ID, sourceId: "s1", title: "Untitled dashboard", version: 4, updatedAt: at, dashboard: { version: 2, title: "Untitled dashboard", widgets: [] } } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Leads by stage");
    expect(await within(panel()).findByText("The dashboard changed")).toBeTruthy();
    expect(panel().getAttribute("data-state")).toBe("error");
    await user.click(within(panel()).getByRole("button", { name: "Send again" }));
    await waitFor(() => expect(api.callsTo("POST", chat)).toHaveLength(2));
    expect((await api.waitForCalls("POST", chat, 2))[1]?.body).toEqual({ message: "Leads by stage", baseVersion: 4 });
    expect(await within(panel()).findByText("I added two widgets.")).toBeTruthy();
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

  it("an answer cut off by the token limit says so, with Retry", async () => {
    const api = setup();
    api.on("POST", chat, { body: { status: "failed", error: { code: "answer_cut_off" }, trace } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await send(user, "Everything about leads");
    expect(await within(panel()).findByText("The answer was too long for the model and was cut off. Ask for less, or one thing at a time.")).toBeTruthy();
    expect(within(panel()).getByRole("button", { name: "Retry" })).toBeTruthy();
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
    act(() => row.focus());
    expect(shell().classList.contains("pl-shell--peek")).toBe(true);
    expect(document.activeElement).toBe(row);
    expect(wash()).toBeNull();
    act(() => row.blur());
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

  it("under 1024 px the panel is a sheet opened by a button and closed on send", async () => {
    viewport(900);
    const api = setup();
    api.on("POST", chat, { body: changesAnswer(2) });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    // a new dashboard opens the sheet on its box
    const field = await box();
    expect(panel().getAttribute("data-sheet")).toBe("true");
    await user.type(field, "Leads by stage{Enter}");
    await waitFor(() => expect(screen.queryByRole("complementary", { name: "Ask AI" })).toBeNull());
    const button = await screen.findByRole("button", { name: /Ask AI/ });
    expect(await within(button.parentElement as HTMLElement).findByRole("img", { name: "New answer" })).toBeTruthy();
    await user.click(button);
    expect(await screen.findByRole("complementary", { name: "Ask AI" })).toBeTruthy();
    expect(screen.queryByRole("img", { name: "New answer" })).toBeNull();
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

  it("the log is a polite live region, the box is labelled, and the source and the visibility are said under it", async () => {
    const api = setup();
    renderApp(api, { hash: "#/dashboards/new" });
    const field = await box();
    const log = screen.getByRole("log", { name: "Conversation" });
    expect(log.getAttribute("aria-live")).toBe("polite");
    expect(field.getAttribute("aria-label")).toBe("Message to Ask AI");
    await within(panel()).findByText("Visible to everyone with access to this dashboard.");
    expect(within(panel()).getByText("Visible to everyone with access to this dashboard.")).toBeTruthy();
  });

  it("a new message is a live-region child and does not move focus", async () => {
    const api = setup();
    api.on("POST", chat, { body: changesAnswer(2) });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    const field = await box();
    await user.type(field, "Leads by stage{Enter}");
    await within(screen.getByRole("log")).findByText("I added two widgets.");
    expect(document.activeElement).toBe(field);
  });
});
