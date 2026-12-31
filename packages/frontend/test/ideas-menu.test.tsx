import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ideaRows, matches, tokenAt } from "../src/chat/ideas-menu.js";
import { forgetDraftMemory } from "../src/new-dashboard.js";
import { answerAll, viewport } from "./canvas-helpers.js";
import { EMPTY_ID, emptyDashboardApi, fakeApi, renderApp, SRC } from "./helpers.js";

// The ideas menu of the message field (ask-ai-ideas-menu, #1194): "/" in the field lists the source's ideas; a pick puts the request in the field and sends nothing.
const IDEAS = [
  { text: "Total amount", type: "KpiCard" },
  { text: "Total quantity", type: "KpiCard" },
  { text: "Amount per month", type: "LineChart" },
  { text: "Amount by status", type: "BarChart" },
  { text: "Latest orders", type: "DataTable" },
];

describe("tokenAt, matches, ideaRows", () => {
  it("a slash starts a token only at the start or after whitespace, and the query ends at the caret", () => {
    expect(tokenAt("/", 1)).toEqual({ start: 0, end: 1, query: "" });
    expect(tokenAt("Show /re", 8)).toEqual({ start: 5, end: 8, query: "re" });
    expect(tokenAt("Show\n/", 6)?.start).toBe(5);
    expect(tokenAt("revenue/cost", 12)).toBeUndefined();
    expect(tokenAt("http://x", 8)).toBeUndefined();
    expect(tokenAt("/rev ", 5)).toBeUndefined();
    expect(tokenAt("/re v", 3)).toEqual({ start: 0, end: 3, query: "re" });
  });
  it("a query starts a word, with case and accents ignored", () => {
    expect(matches("Revenue per month", "rev")).toBe(true);
    expect(matches("Revenue per month", "MONTH")).toBe(true);
    expect(matches("Revenue per month", "evenue")).toBe(false);
    expect(matches("Amount by status", "mount")).toBe(false);
    expect(matches("Café per month", "cafe")).toBe(true);
    expect(matches("Anything", "")).toBe(true);
  });
  it("no query: sections in order, empty ones left out; a query: one flat list in the same order", () => {
    const i = IDEAS as never;
    expect(ideaRows(i, "").sections.map((s) => s.label)).toEqual(["Numbers", "Trends", "Breakdowns", "Tables"]);
    expect(ideaRows(IDEAS.filter((x) => x.type !== "LineChart") as never, "").sections.map((s) => s.label)).toEqual(["Numbers", "Breakdowns", "Tables"]);
    const flat = ideaRows(i, "am");
    expect(flat.sections).toHaveLength(1);
    expect(flat.flat.map((x) => x.text)).toEqual(["Total amount", "Amount per month", "Amount by status"]);
    expect(ideaRows(i, "xyz").sections).toEqual([]);
  });
});

const real = window.matchMedia;
beforeEach(() => {
  forgetDraftMemory();
  window.localStorage.clear();
  viewport(1440);
});
afterEach(() => {
  cleanup();
  window.matchMedia = real;
  vi.restoreAllMocks();
});

function start(ideas: unknown[] = IDEAS) {
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  emptyDashboardApi(api);
  answerAll(api, EMPTY_ID);
  // the default answer is at most four, one per type; `all=true` is the whole list
  api.on("GET", `/api/v1/sources/${SRC.id}/suggestions`, (call) => ({ body: { suggestions: call.query.get("all") === "true" ? ideas : ideas.slice(0, 2) } }));
  const app = renderApp(api, { hash: "#/dashboards/new" });
  const field = () => screen.findByLabelText("Describe the dashboard you want") as Promise<HTMLTextAreaElement>;
  return { api, ...app, field };
}
const sendButton = () => screen.getByRole("button", { name: "Send" });

describe("the ideas menu on the start screen", () => {
  it('"/" opens the sections, the first row is active and named by the field, Send waits, one read, no send', async () => {
    const { api, user, field } = start();
    const f = await field();
    await user.type(f, "/");
    const list = await screen.findByRole("listbox", { name: "Ideas" });
    expect(within(list).getAllByRole("group").map((g) => g.getAttribute("aria-labelledby") && document.getElementById(g.getAttribute("aria-labelledby")!)?.textContent)).toEqual(["Numbers", "Trends", "Breakdowns", "Tables"]);
    const options = within(list).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(IDEAS.map((i) => i.text));
    expect(options.filter((o) => o.getAttribute("aria-selected") === "true")).toEqual([options[0]]);
    expect([f.getAttribute("aria-activedescendant"), f.getAttribute("aria-controls"), f.getAttribute("aria-autocomplete"), f.getAttribute("aria-haspopup")]).toEqual([options[0]!.id, list.id, "list", "listbox"]);
    expect(f.getAttribute("role")).toBeNull();
    expect(sendButton().getAttribute("aria-disabled")).toBe("true");
    await user.click(sendButton());
    expect(screen.queryByRole("listbox")).not.toBeNull();
    expect(api.calls.filter((c) => c.path.endsWith("/suggestions") && c.query.get("all") === "true")).toHaveLength(1);
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
  });

  it("arrows wrap, Enter picks the active row, the caret is after it, nothing is sent and the menu is closed", async () => {
    const { api, user, field } = start();
    const f = await field();
    await user.type(f, "/");
    await screen.findByRole("listbox");
    await user.keyboard("{ArrowUp}");
    expect(f.getAttribute("aria-activedescendant")).toBe(screen.getByRole("option", { name: "Latest orders" }).id);
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(f.getAttribute("aria-activedescendant")).toBe(screen.getByRole("option", { name: "Total quantity" }).id);
    await user.keyboard("{Enter}");
    expect(f.value).toBe("Total quantity");
    expect(f.selectionStart).toBe("Total quantity".length);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(f);
    expect(sendButton().getAttribute("aria-disabled")).toBeNull();
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
  });

  it("opening again starts on the first row, not the one active before", async () => {
    const { user, field } = start();
    const f = await field();
    await user.type(f, "/");
    await screen.findByRole("listbox");
    await user.keyboard("{ArrowDown}{ArrowDown}{Escape}");
    await user.clear(f);
    await user.type(f, "/");
    const [first] = within(await screen.findByRole("listbox")).getAllByRole("option");
    expect(f.getAttribute("aria-activedescendant")).toBe(first!.id);
  });

  it("a query is one flat list; text before and after the token stays; a click picks", async () => {
    const { user, field } = start();
    const f = await field();
    await user.type(f, "Add  and sort");
    f.setSelectionRange(4, 4);
    await user.type(f, "/am", { initialSelectionStart: 4, initialSelectionEnd: 4 });
    const list = await screen.findByRole("listbox");
    expect(within(list).queryAllByRole("group")).toHaveLength(0);
    expect(within(list).getAllByRole("option").map((o) => o.textContent)).toEqual(["Total amount", "Amount per month", "Amount by status"]);
    await user.click(screen.getByRole("option", { name: "Amount per month" }));
    expect(f.value).toBe("Add Amount per month and sort");
    expect(f.selectionStart).toBe("Add Amount per month".length);
    expect(document.activeElement).toBe(f);
  });

  it("no match is a message, no listbox; Send is active and Enter sends the text as typed", async () => {
    const { api, user, field } = start();
    const f = await field();
    await user.type(f, "/xyz");
    expect(await screen.findByText("No ideas match “xyz”. Enter sends it as typed.")).toBeTruthy();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(f.getAttribute("aria-activedescendant")).toBeNull();
    expect(sendButton().getAttribute("aria-disabled")).toBeNull();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(1));
  });

  it("Escape closes it and keeps the text and the closing for that token; a space ends the query", async () => {
    const { user, field } = start();
    const f = await field();
    await user.type(f, "/to");
    await screen.findByRole("listbox");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.type(f, "t");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(f.value).toBe("/tot");
    expect(sendButton().getAttribute("aria-disabled")).toBeNull();
    await user.clear(f);
    await user.type(f, "/tot");
    await screen.findByRole("listbox");
    await user.type(f, " ");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("a slash inside a word or a pasted one opens nothing", async () => {
    const { user, field } = start();
    const f = await field();
    await user.type(f, "revenue/cost");
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.clear(f);
    await user.click(f);
    await user.paste("/rev");
    expect(f.value).toBe("/rev");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("the Ideas button types the slash (after a space when a word comes before) and opens the menu with focus in the field", async () => {
    const { user, field } = start();
    const f = await field();
    await user.type(f, "Show");
    await user.click(screen.getByRole("button", { name: "Ideas" }));
    expect(f.value).toBe("Show /");
    expect(await screen.findByRole("listbox", { name: "Ideas" })).toBeTruthy();
    expect(document.activeElement).toBe(f);
    await user.click(screen.getByRole("button", { name: "Ideas" }));
    expect(f.value).toBe("Show /");
  });

  it("a source with no idea says so, with no error", async () => {
    const { user, field } = start([]);
    const f = await field();
    await user.type(f, "/");
    expect(await screen.findByText("No ideas for this source. Enter sends it as typed.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.keyDown(f, { key: "Escape" });
  });
});

describe("the panel", () => {
  const at = "2026-11-16T10:00:00.000Z";
  const stored = { id: "d9", sourceId: SRC.id, title: "Later", version: 3, updatedAt: at, dashboard: { version: 2, title: "Later", widgets: [] }, sourceLocked: false };
  const ask = { id: "m1", role: "user", text: "Revenue", at };
  const open = (answer: Record<string, unknown>) => {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    api.on("GET", "/api/v1/dashboards/d9", { body: stored });
    api.on("GET", "/api/v1/dashboards/d9/chat", { body: { version: 3, messages: [ask, { id: "m2", role: "assistant", at, ...answer }] } });
    api.on("GET", `/api/v1/sources/${SRC.id}/suggestions`, { body: { suggestions: IDEAS.slice(0, 4) } });
    answerAll(api, "d9");
    return { api, ...renderApp(api, { hash: "#/dashboards/d9" }) };
  };

  it("a question with no options offers three ideas and More ideas; the button opens the menu and sends nothing", async () => {
    const { api, user } = open({ text: "Which column?", outcome: "clarify", detail: { options: [] } });
    const group = await screen.findByRole("group", { name: "Answers" });
    await waitFor(() => expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual(["Total amount", "Total quantity", "Amount per month", "More ideas"]));
    await user.click(within(group).getByRole("button", { name: "More ideas" }));
    const field = (await screen.findByLabelText("Message to Ask AI")) as HTMLTextAreaElement;
    expect(field.value).toBe("/");
    expect(await screen.findByRole("listbox", { name: "Ideas" })).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/dashboards/d9/chat")).toHaveLength(0);
  });

  it("the Ideas button stays while the AI waits for an answer", async () => {
    open({ text: "Which column?", outcome: "clarify", detail: { options: ["city"] } });
    await screen.findByRole("group", { name: "Answers" });
    expect(screen.getByRole("button", { name: "Ideas" })).toBeTruthy();
  });

  it("the model's own options win: no idea and no More ideas", async () => {
    open({ text: "Which column?", outcome: "clarify", detail: { options: ["city", "channel"] } });
    const group = await screen.findByRole("group", { name: "Answers" });
    expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual(["city", "channel"]);
  });

  it("the placeholder names the menu", async () => {
    open({ text: "Hello.", outcome: "message" });
    expect(((await screen.findByLabelText("Message to Ask AI")) as HTMLTextAreaElement).placeholder).toBe("Ask for a change, or type / for ideas");
  });
});

describe("Tab", () => {
  it("a token closed by Tab stays closed after a blur, a refocus and more typing", async () => {
    const { user, field } = start();
    const f = await field();
    await user.type(f, "/to");
    await screen.findByRole("listbox");
    await user.tab();
    f.focus();
    await user.keyboard("t");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("closes the menu, keeps the text and moves focus on", async () => {
    const { user, field } = start();
    const f = await field();
    await user.type(f, "/to");
    await screen.findByRole("listbox");
    await user.tab();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(f.value).toBe("/to");
    expect(document.activeElement).not.toBe(f);
  });
});

describe("a failed read and a paste that changes nothing", () => {
  it("the failure shows the empty message for that open and the next open reads again", async () => {
    const { api, user, field } = start();
    let n = 0;
    api.on("GET", `/api/v1/sources/${SRC.id}/suggestions`, (call) => (call.query.get("all") === "true" && n++ === 0 ? { status: 500, body: { error: { code: "x", message: "x" } } } : { body: { suggestions: IDEAS } }));
    const f = await field();
    await user.type(f, "/");
    expect(await screen.findByText("No ideas for this source. Enter sends it as typed.")).toBeTruthy();
    await user.keyboard("{Escape}");
    await user.clear(f);
    await user.type(f, "/");
    expect(await screen.findByRole("listbox", { name: "Ideas" })).toBeTruthy();
    expect(n).toBe(2);
  });

  it("a paste of the text already there does not shut the next typed slash", async () => {
    const { user, field } = start();
    const f = await field();
    await user.click(f);
    await user.paste("");
    await user.type(f, "/");
    expect(await screen.findByRole("listbox")).toBeTruthy();
  });
});
