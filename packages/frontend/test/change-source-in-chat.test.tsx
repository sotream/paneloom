import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeApi, never, renderApp, SRC } from "./helpers.js";
import { answerAll, viewport } from "./canvas-helpers.js";
import { forgetDraftMemory } from "../src/new-dashboard.js";

// change-source-in-chat (#930): the row and the button under the latest answer, and the clearing rule of the start screen.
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
  window.localStorage.clear();
});

const at = "2026-11-16T10:00:00.000Z";
const TWO = [SRC, { ...SRC, id: "s2", key: "sales", name: "Sales", createdAt: "2026-11-01T10:00:00.000Z" }];
const empty = { version: 2, title: "Later", widgets: [] };
const record = (over: Record<string, unknown> = {}) => ({ id: "d9", sourceId: "s1", title: "Later", version: 3, updatedAt: at, dashboard: empty, sourceLocked: false, ...over });
const ask = { id: "m1", role: "user", text: "Revenue by region", at };
const question = { id: "m2", role: "assistant", text: "Which column?", at, outcome: "clarify", detail: { options: ["city", "channel"] } };
const plain = { id: "m2", role: "assistant", text: "There is no such data.", at, outcome: "message" };

function open(messages: unknown[], o: { over?: Record<string, unknown>; sources?: unknown[]; cleared?: boolean } = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources: o.sources ?? TWO } });
  api.on("GET", "/api/v1/dashboards/d9", { body: record(o.over) });
  api.on("GET", "/api/v1/dashboards/d9/chat", { body: { version: 3, messages } });
  api.on("GET", "/api/v1/sources/s1/suggestions", { body: { suggestions: [{ text: "Crm idea", type: "KpiCard" }] } });
  api.on("GET", "/api/v1/sources/s2/suggestions", { body: { suggestions: [{ text: "Sales idea", type: "KpiCard" }] } });
  api.on("POST", "/api/v1/dashboards/d9/source", { body: { ...record({ sourceId: "s2" }), chatCleared: o.cleared === true } });
  answerAll(api, "d9");
  return { api, ...renderApp(api, { hash: "#/dashboards/d9" }) };
}
const changeButton = () => screen.findByRole("button", { name: "Change source" });
const pick = async (user: ReturnType<typeof renderApp>["user"], name: string) => {
  await user.click(await changeButton());
  await user.click(await screen.findByRole("option", { name: new RegExp(`^${name} `) }));
};
const box = () => screen.findByLabelText("Message to Ask AI") as Promise<HTMLTextAreaElement>;

describe("a source change in the chat", () => {
  it("shows the button, and no source name beside it, under a question's options; choosing another source keeps the chat, drops the options and puts the request back", async () => {
    const { api, user } = open([ask, question]);
    expect(await screen.findByRole("link", { name: "CRM" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "city" })).toBeTruthy();
    await pick(user, "Sales");
    expect((await api.waitForCalls("POST", "/api/v1/dashboards/d9/source", 1))[0]?.body).toEqual({ baseVersion: 3, sourceId: "s2" });
    expect(await screen.findByRole("link", { name: "Sales" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "city" })).toBeNull();
    expect(screen.getByText("Which column?")).toBeTruthy();
    await waitFor(async () => expect(((await box()) as HTMLTextAreaElement).value).toBe("Revenue by region"));
    // the new source's idea is on the canvas card and, the question having no options now, under the question too (ideas-menu "Ideas under a clarifying question")
    expect((await screen.findAllByRole("button", { name: "Sales idea" })).length).toBe(2);
    expect(screen.getByRole("button", { name: "More ideas" })).toBeTruthy();
    // nothing is sent and no version is saved
    expect(api.callsTo("POST", "/api/v1/dashboards/d9/chat")).toHaveLength(0);
    expect(api.callsTo("PUT", "/api/v1/dashboards/d9")).toHaveLength(0);
  });

  it("the button stands alone, with a chevron", async () => {
    open([ask, question]);
    const button = await screen.findByRole("button", { name: "Change source" });
    expect(button.querySelector(".pl-searchable__chevron")).toBeTruthy();
    expect(button.closest(".pl-source-line")?.textContent).not.toContain("CRM");
  });

  it("is under a plain text too, and does not put the request back when the box has text", async () => {
    const { user } = open([ask, plain]);
    expect(await screen.findByRole("link", { name: "CRM" })).toBeTruthy();
    await user.type(await box(), "Orders by status");
    await pick(user, "Sales");
    expect(await screen.findByRole("link", { name: "Sales" })).toBeTruthy();
    expect(((await box()) as HTMLTextAreaElement).value).toBe("Orders by status");
  });

  it("is not shown after changes, once the dashboard has had a widget, or with one source for a non-admin", async () => {
    const changes = { id: "m2", role: "assistant", text: "Done.", at, outcome: "changes", version: 2, detail: { changes: [] } };
    const a = open([ask, changes]);
    await box();
    expect(screen.queryByRole("button", { name: "Change source" })).toBeNull();
    a.unmount();
    const b = open([ask, plain], { over: { sourceLocked: true } });
    await screen.findByText("There is no such data.");
    expect(screen.queryByRole("button", { name: "Change source" })).toBeNull();
    b.unmount();
  });

  it("shows the server's refusal and keeps the old source and the options", async () => {
    const { api, user } = open([ask, question]);
    api.on("POST", "/api/v1/dashboards/d9/source", { status: 409, body: { error: "source_locked", message: "x" } });
    await screen.findByRole("link", { name: "CRM" });
    await pick(user, "Sales");
    expect(await screen.findByText("This dashboard has had a widget, so its source can no longer change.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "CRM" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "city" })).toBeTruthy();
  });

  it("a restricted old source clears the chat: the start screen shows with the request in its field", async () => {
    const { user } = open([ask, question], { cleared: true });
    await screen.findByRole("link", { name: "CRM" });
    // no render between the click and the start screen shows the panel layout's canvas ("Start from an idea")
    let flashed = false;
    const watch = new MutationObserver(() => {
      // the panel layout with an emptied chat (the canvas of ideas beside a panel with no message) is the flash
      if (screen.queryByText("Start from an idea") && !screen.queryByText("Which column?")) flashed = true;
    });
    watch.observe(document.body, { childList: true, subtree: true });
    await pick(user, "Sales");
    const field = (await screen.findByLabelText("Describe the dashboard you want")) as HTMLTextAreaElement;
    expect(field.value).toBe("Revenue by region");
    watch.disconnect();
    expect(flashed).toBe(false);
    expect(screen.queryByRole("complementary", { name: "Ask AI" })).toBeNull();
    expect(within(document.body).getByRole("button", { name: "Data source Sales" })).toBeTruthy();
  });
});

describe("the start screen clears an unedited idea on a source change", () => {
  const draft = async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { body: { sources: TWO } });
    api.on("GET", "/api/v1/sources/s1/suggestions", { body: { suggestions: [{ text: "Crm idea", type: "KpiCard" }] } });
    api.on("GET", "/api/v1/sources/s2/suggestions", { body: { suggestions: [{ text: "Sales idea", type: "KpiCard" }] } });
    const r = renderApp(api, { hash: "#/dashboards/new" });
    const field = (await screen.findByLabelText("Describe the dashboard you want")) as HTMLTextAreaElement;
    return { ...r, field };
  };
  const choose = async (user: ReturnType<typeof renderApp>["user"], name: string) => {
    await user.click(await screen.findByRole("button", { name: /^Data source/ }));
    await user.click(await screen.findByRole("option", { name: new RegExp(`^${name} `) }));
  };

  it("clears an idea that was not edited", async () => {
    const { user, field } = await draft();
    await choose(user, "CRM");
    await user.click(await screen.findByRole("button", { name: "Crm idea" }));
    expect(field.value).toBe("Crm idea");
    await choose(user, "Sales");
    expect(field.value).toBe("");
  });

  it("keeps an idea that was edited, and typed text", async () => {
    const { user, field } = await draft();
    await choose(user, "CRM");
    await user.click(await screen.findByRole("button", { name: "Crm idea" }));
    await user.type(field, " by region");
    await choose(user, "Sales");
    expect(field.value).toBe("Crm idea by region");
  });
});

describe("the working row reserves the Source line (#1067)", () => {
  const working = async (over: Record<string, unknown> = {}) => {
    const { api, user, ...rest } = open([ask, plain], { over });
    api.on("POST", "/api/v1/dashboards/d9/chat", never);
    await user.type(await box(), "Orders by status");
    await user.click(await screen.findByRole("button", { name: "Send" }));
    await screen.findByText("Working on your request");
    return { api, user, ...rest };
  };

  it("holds an empty aria-hidden box in the working row while a turn works", async () => {
    await working();
    const reserve = document.querySelector(".chat-source-reserve");
    expect(reserve?.getAttribute("aria-hidden")).toBe("true");
    expect(reserve?.textContent).toBe("");
  });

  it("has none when the source is locked", async () => {
    await working({ sourceLocked: true });
    expect(document.querySelector(".chat-source-reserve")).toBeNull();
  });
});

describe("the canvas while the AI waits for an answer", () => {
  const WAITING = "Answer in Ask AI, and your first widget will appear here.";

  it("shows one line and no idea card while a question is unanswered, also while the answer is worked on", async () => {
    const { api, user } = open([ask, question]);
    expect(await screen.findByText(WAITING)).toBeTruthy();
    expect(screen.queryByText("Start from an idea")).toBeNull();
    expect(screen.queryByRole("group", { name: "Ideas" })).toBeNull();
    api.on("POST", "/api/v1/dashboards/d9/chat", never);
    await user.click(screen.getByRole("button", { name: "city" }));
    await screen.findByText("Working on your request");
    expect(screen.getByText(WAITING)).toBeTruthy();
  });

  it("ends when a source change removes the question's options", async () => {
    const { user } = open([ask, question]);
    await screen.findByText(WAITING);
    await pick(user, "Sales");
    expect(await screen.findByRole("heading", { name: "Start from an idea" })).toBeTruthy();
    expect(screen.queryByText(WAITING)).toBeNull();
  });

  it("is not shown after a text answer", async () => {
    open([ask, plain]);
    expect(await screen.findByRole("heading", { name: "Start from an idea" })).toBeTruthy();
    expect(screen.queryByText(WAITING)).toBeNull();
  });
});
