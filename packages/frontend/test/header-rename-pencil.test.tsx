import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { viewport } from "./canvas-helpers.js";
import { forgetDraftMemory } from "../src/new-dashboard.js";

const REC = { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: D };
const CARD_REC = { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "x", dashboard: { version: 2, title: "CRM overview", widgets: [] } };
const DASHBOARDS = [{ id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-02T10:00:00.000Z", widgetCount: 0, layout: [] }];

beforeEach(() => viewport(1440));
afterEach(() => {
  window.localStorage.clear();
  forgetDraftMemory();
});

function setup(o: { role?: string; level?: string; dashboards?: boolean } = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: o.role ?? "editor", label: "Ada" } } });
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/dashboards/d1", { body: o.level ? { ...REC, access: { mode: "restricted", level: o.level } } : REC });
  api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 3, messages: [] } });
  for (const w of D.widgets) api.on("POST", `/api/v1/dashboards/d1/widgets/${w.id}/run`, { body: { columns: [], rows: [], rowCount: 0, truncated: false, durationMs: 1, sql: "SELECT 1", params: [] } });
  api.on("PUT", "/api/v1/dashboards/d1", (c) => ({ body: { ...REC, version: 4, dashboard: (c.body as { dashboard: unknown }).dashboard } }));
  if (o.dashboards) {
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: DASHBOARDS } });
    api.on("GET", "/api/v1/dashboards/d1", { body: CARD_REC });
  }
  return api;
}

const titleInput = () => screen.getByLabelText("Dashboard title") as HTMLInputElement;

describe("the header's pencil button", () => {
  it("is an always-visible button named and tooltipped 'Rename dashboard', right of the title and before the ⋯ button", async () => {
    renderApp(setup(), { hash: "#/dashboards/d1" });
    const pencil = await screen.findByRole("button", { name: "Rename dashboard" });
    expect(pencil.querySelector(".pl-gesture--pencil")).toBeTruthy();
    // the pencil is the header's titleAction: right after the title, before the side row with the menu
    const h1 = screen.getByRole("heading", { level: 1, name: "CRM overview" });
    const kids = [...h1.parentElement!.children];
    const at = (el: Element) => kids.findIndex((k) => k.contains(el));
    expect(at(pencil)).toBe(at(h1) + 1);
    expect(pencil.closest(".pl-page-header__side")).toBeNull();
    const menu = screen.getByRole("button", { name: "Dashboard actions" });
    expect(at(menu)).toBeGreaterThan(at(pencil));
    expect(menu.closest(".pl-page-header__side")).toBeTruthy();
  });

  it("is shown for an editor, and not for a viewer or a view-level dashboard", async () => {
    const editor = renderApp(setup(), { hash: "#/dashboards/d1" });
    await screen.findByRole("button", { name: "Rename dashboard" });
    editor.unmount();

    const viewer = renderApp(setup({ role: "viewer" }), { hash: "#/dashboards/d1" });
    await screen.findByRole("heading", { level: 1, name: "CRM overview" });
    expect(screen.queryByRole("button", { name: "Rename dashboard" })).toBeNull();
    viewer.unmount();

    renderApp(setup({ level: "view" }), { hash: "#/dashboards/d1" });
    await screen.findByRole("heading", { level: 1, name: "CRM overview" });
    expect(screen.queryByRole("button", { name: "Rename dashboard" })).toBeNull();
  });

  it("opens the same field as the menu's Rename, all text selected, and hides itself while open", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    const input = titleInput();
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, "CRM overview".length]);
    expect(screen.queryByRole("button", { name: "Rename dashboard" })).toBeNull();
  });

  it("Enter saves one new version with PUT, then focus is on the title", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.keyboard("Sales{Enter}");
    expect(await screen.findByRole("heading", { level: 1, name: "Sales" })).toBeTruthy();
    const calls = await api.waitForCalls("PUT", "/api/v1/dashboards/d1", 1);
    expect(calls[0]!.body).toMatchObject({ baseVersion: 3, dashboard: { title: "Sales" } });
    await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"));
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(1);
  });

  it("leaving the field saves, and Enter followed by the blur it causes saves once", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.keyboard("Sales");
    await user.tab();
    await waitFor(() => expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(1));
    expect(await screen.findByRole("heading", { level: 1, name: "Sales" })).toBeTruthy();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(1);
  });

  it("Escape cancels: nothing is saved and the title is the previous one", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.keyboard("Sales{Escape}");
    expect(screen.queryByLabelText("Dashboard title")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "CRM overview" })).toBeTruthy();
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
  });

  it("an empty or an unchanged value saves nothing, on Enter and on leaving the field", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.clear(titleInput());
    await user.keyboard("{Enter}");
    expect(screen.getByRole("heading", { level: 1, name: "CRM overview" })).toBeTruthy();
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.keyboard("{Enter}");
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.tab();
    expect(screen.queryByLabelText("Dashboard title")).toBeNull();
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
  });

  it("the menu's Rename opens the same field with all the text selected", async () => {
    const { user } = renderApp(setup(), { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Dashboard actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const input = titleInput();
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, "CRM overview".length]);
  });
});

describe("the header on a narrow width", () => {
  it("the title is one line with an ellipsis and the pencil and ⋯ buttons sit in the side row that does not shrink", async () => {
    viewport(360);
    renderApp(setup(), { hash: "#/dashboards/d1" });
    const h1 = await screen.findByRole("heading", { level: 1, name: "CRM overview" });
    expect(h1.closest(".pl-page-header--nested")).toBeTruthy();
    expect(h1.className).toContain("pl-page-header__title");
    expect(screen.getByRole("button", { name: "Rename dashboard" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Dashboard actions" }).closest(".pl-page-header__side")).toBeTruthy();
  });
});

describe("the pencil on a draft", () => {
  it("shows the title as text, the pencil opens the field empty with the placeholder, and sends nothing", async () => {
    const api = setup();
    api.on("POST", "/api/v1/dashboards", { body: { id: "x", version: 1, title: "x", dashboard: D } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    const h1 = await screen.findByRole("heading", { level: 1, name: "Untitled dashboard" });
    expect(screen.queryByLabelText("Dashboard title")).toBeNull();
    expect(h1.className).toContain("pl-page-header__title--subtle");
    await user.click(screen.getByRole("button", { name: "Rename dashboard" }));
    expect(titleInput().placeholder).toBe("Untitled dashboard");
    expect(titleInput().value).toBe("");
    await user.type(titleInput(), "Sales{Enter}");
    // a typed title: a click on the title reopens the field with the text selected
    await user.click(await screen.findByRole("heading", { level: 1, name: "Sales" }));
    const input = titleInput();
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, "Sales".length]);
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Dashboard actions" })).toBeNull();
  });
});

describe("a click on the title", () => {
  it("opens the rename field with all the text selected for an editor", async () => {
    const { user } = renderApp(setup(), { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("heading", { level: 1, name: "CRM overview" }));
    const input = titleInput();
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, "CRM overview".length]);
  });

  it("opens nothing for a viewer", async () => {
    const { user } = renderApp(setup({ role: "viewer" }), { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("heading", { level: 1, name: "CRM overview" }));
    expect(screen.queryByLabelText("Dashboard title")).toBeNull();
  });
});

describe("the dashboard card's Rename", () => {
  it("leaving the field saves one PUT with the typed title", async () => {
    const api = setup({ dashboards: true });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.clear(await screen.findByLabelText("Dashboard title"));
    await user.type(screen.getByLabelText("Dashboard title"), "Sales");
    await user.tab();
    expect(await screen.findByRole("link", { name: "Sales" })).toBeTruthy();
    await waitFor(() => expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(1));
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")[0]!.body).toMatchObject({ baseVersion: 3, dashboard: { title: "Sales" } });
  });

  it("an empty or unchanged value on leaving the field sends no PUT", async () => {
    const api = setup({ dashboards: true });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.clear(await screen.findByLabelText("Dashboard title"));
    await user.tab();
    expect(await screen.findByRole("link", { name: "CRM overview" })).toBeTruthy();
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
  });
});

const pause = (ms = 50) => act(async () => {
  await new Promise((r) => setTimeout(r, ms));
});

describe("review fixes: focus, IME, window focus, retry, in-flight cards", () => {
  it("leaving the header field for another button keeps the focus there after the save", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.keyboard("Sales");
    await user.tab();
    const other = document.activeElement as HTMLElement;
    expect(other).not.toBe(document.body);
    await api.waitForCalls("PUT", "/api/v1/dashboards/d1", 1);
    expect(await screen.findByRole("heading", { level: 1, name: "Sales" })).toBeTruthy();
    await pause();
    expect(document.activeElement).toBe(other);
  });

  it("Enter and Escape move the focus to the heading", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"));
  });

  it("an Enter that ends an IME composition neither saves nor closes the field", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    fireEvent.keyDown(titleInput(), { key: "Enter", keyCode: 229 });
    fireEvent.keyDown(titleInput(), { key: "Enter", isComposing: true });
    expect(titleInput()).toBeTruthy();
    await pause();
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
  });

  it("leaving the field while the window has no focus (alt-tab) keeps it open and saves nothing", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.keyboard("Sales");
    const focus = vi.spyOn(document, "hasFocus").mockReturnValue(false);
    act(() => titleInput().blur());
    focus.mockRestore();
    expect(titleInput()).toBeTruthy();
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
  });

  it("a failed save from Enter puts the focus back in the field so the user can retry", async () => {
    const api = setup();
    api.on("PUT", "/api/v1/dashboards/d1", { status: 500, body: { error: "boom" } });
    const { user } = renderApp(api, { hash: "#/dashboards/d1" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.keyboard("Sales{Enter}");
    await api.waitForCalls("PUT", "/api/v1/dashboards/d1", 1);
    await waitFor(() => expect(document.activeElement).toBe(titleInput()));
    expect(titleInput().value).toBe("Sales");
  });

  it("the title is one heading with the full text in its title attribute (for the ellipsis)", async () => {
    renderApp(setup(), { hash: "#/dashboards/d1" });
    const h1 = await screen.findByRole("heading", { level: 1, name: "CRM overview" });
    expect(h1.getAttribute("title")).toBe("CRM overview");
  });
});

const TWO = [
  { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-02T10:00:00.000Z", widgetCount: 0, layout: [] },
  { id: "d2", sourceId: "s1", title: "Pipeline", version: 1, updatedAt: "2026-10-01T09:30:00.000Z", widgetCount: 0, layout: [] },
];

function cardSetup() {
  const api = fakeApi();
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: "editor", label: "Ada" } } });
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/dashboards", { body: { dashboards: TWO } });
  api.on("GET", "/api/v1/dashboards/d1", { body: CARD_REC });
  api.on("GET", "/api/v1/dashboards/d2", { body: { ...CARD_REC, id: "d2", title: "Pipeline" } });
  api.on("PUT", "/api/v1/dashboards/d1", (c) => ({ body: { ...CARD_REC, version: 4, dashboard: (c.body as { dashboard: unknown }).dashboard } }));
  return api;
}

const renameCard = async (user: ReturnType<typeof renderApp>["user"], name: string) => {
  await user.click(await screen.findByRole("button", { name: `Actions for ${name}` }));
  await user.click(screen.getByRole("menuitem", { name: "Rename" }));
};

describe("review fixes on the dashboard card", () => {
  it("leaving the card field for another control keeps the focus there after the save", async () => {
    const api = cardSetup();
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await renameCard(user, "CRM overview");
    await user.clear(await screen.findByLabelText("Dashboard title"));
    await user.type(screen.getByLabelText("Dashboard title"), "Sales");
    await user.tab();
    const other = document.activeElement as HTMLElement;
    expect(other).not.toBe(document.body);
    await api.waitForCalls("PUT", "/api/v1/dashboards/d1", 1);
    expect(await screen.findByRole("link", { name: "Sales" })).toBeTruthy();
    await pause();
    expect(document.activeElement).toBe(other);
  });

  it("an Enter that ends an IME composition neither saves nor closes the card field", async () => {
    const api = cardSetup();
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await renameCard(user, "CRM overview");
    fireEvent.keyDown(await screen.findByLabelText("Dashboard title"), { key: "Enter", isComposing: true });
    expect(screen.getByLabelText("Dashboard title")).toBeTruthy();
    await pause();
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
  });

  it("leaving the card field while the window has no focus saves nothing", async () => {
    const api = cardSetup();
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await renameCard(user, "CRM overview");
    await user.clear(await screen.findByLabelText("Dashboard title"));
    await user.type(screen.getByLabelText("Dashboard title"), "Sales");
    const focus = vi.spyOn(document, "hasFocus").mockReturnValue(false);
    act(() => screen.getByLabelText("Dashboard title").blur());
    focus.mockRestore();
    expect(screen.getByLabelText("Dashboard title")).toBeTruthy();
    expect(api.callsTo("PUT", "/api/v1/dashboards/d1")).toHaveLength(0);
  });

  it("a rename that finishes after another card's field opened leaves that field open with its text", async () => {
    const api = cardSetup();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    api.on("PUT", "/api/v1/dashboards/d1", async (c) => {
      await gate;
      return { body: { ...CARD_REC, version: 4, dashboard: (c.body as { dashboard: unknown }).dashboard } };
    });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await renameCard(user, "CRM overview");
    await user.clear(await screen.findByLabelText("Dashboard title"));
    await user.type(screen.getByLabelText("Dashboard title"), "Sales{Enter}");
    await api.waitForCalls("PUT", "/api/v1/dashboards/d1", 1);
    await renameCard(user, "Pipeline");
    const field = screen.getByLabelText("Dashboard title") as HTMLInputElement;
    expect(field.value).toBe("Pipeline");
    release();
    await pause();
    expect(screen.getByLabelText("Dashboard title")).toBe(field);
    expect(field.value).toBe("Pipeline");
  });
});

describe("nothing moves by itself on the dashboard page (seen on slow CI machines)", () => {
  it("a focus moved right after Enter in the title is kept: the heading takes it only when nothing has focus", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: "editor", label: "Ada" } } });
    api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    const field = await screen.findByRole("textbox", { name: "Describe the dashboard you want" });
    await user.click(screen.getByRole("button", { name: "Rename dashboard" }));
    fireEvent.change(titleInput(), { target: { value: "Sales" } });
    fireEvent.keyDown(titleInput(), { key: "Enter" });
    field.focus();
    await act(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    expect(document.activeElement).toBe(field);
  });

  it("a dashboard loaded before the sources has no 'Loading sources...' above its widgets", async () => {
    const api = setup();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    api.on("GET", "/api/v1/sources", async () => {
      await gate;
      return { body: { sources: [SRC] } };
    });
    renderApp(api, { hash: "#/dashboards/d1" });
    await waitFor(() => expect(document.querySelector("section.widget[data-widget-id]")).toBeTruthy());
    expect(screen.queryByText("Loading sources...")).toBeNull();
    expect(screen.queryByLabelText("Loading sources...")).toBeNull();
    // the row under the title is there and empty: a widget count shown now would move when the source's name comes before it
    const row = document.querySelector(".pl-page-header__meta")!.textContent!;
    expect(row).toContain("\u00a0");
    expect(row).not.toMatch(/\d+ widget/);
    await act(async () => release());
    await waitFor(() => expect(document.querySelector(".pl-page-header__meta")!.textContent).toMatch(new RegExp(`${SRC.name} · \\d+ widget`)));
  });

  it("when the sources cannot be loaded the row shows the rest without the name", async () => {
    const api = setup();
    api.on("GET", "/api/v1/sources", { status: 500, body: { error: "x" } });
    renderApp(api, { hash: "#/dashboards/d1" });
    await waitFor(() => expect(document.querySelector(".pl-page-header__meta")?.textContent).toMatch(/\d+ widget/));
  });
});
