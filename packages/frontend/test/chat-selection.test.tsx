import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC, D } from "./helpers.js";
import { answerAll, viewport } from "./canvas-helpers.js";
import { forgetDraftMemory } from "../src/new-dashboard.js";
import { modelFailureOf, selectionLine } from "../src/chat/model.js";
import type { Selection } from "../src/types.js";

beforeEach(() => {
  forgetDraftMemory();
  window.localStorage.clear();
  viewport(1440);
});
afterEach(cleanup);

const at = "2026-11-16T10:00:00.000Z";
const T7 = ["orders", "customers", "regions", "addresses", "cards", "products", "categories"];
const HINT = "Tip for admins: on a database this size, create views for the main questions and give Paneloom's read-only user access to those views only. Fewer, clearer tables give better answers. See “Large databases” in the Paneloom docs.";
const LINE7 = "Looked at 7 of 184 tables: orders, customers, regions and 4 more. To use another table, name it in your message.";

describe("the line of tables looked at", () => {
  it("the three texts, the cut after three names, and no line without tables", () => {
    expect(selectionLine({ via: "model", tables: T7, total: 184 })).toBe(LINE7);
    expect(selectionLine({ via: "model", tables: ["a", "b", "c"], total: 90 })).toBe("Looked at 3 of 90 tables: a, b, c. To use another table, name it in your message.");
    expect(selectionLine({ via: "filter", tables: ["a", "b"], total: 90 })).toBe("Looked at 2 of 90 tables, matched by name: a, b. To use another table, name it in your message.");
    expect(selectionLine({ via: "order", tables: ["a", "b"], total: 90 })).toBe("Looked at the first 2 of 90 tables. Name the table you mean in your message.");
    expect(selectionLine(undefined)).toBeNull();
    expect(selectionLine({ via: "model", tables: [], total: 90 })).toBeNull();
  });
});

async function show(role: string | null, selection: Selection | undefined, more: Record<string, unknown> = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  if (role) api.on("GET", "/api/v1/session", { body: { ok: true, version: "1", actor: { kind: "user", role, label: "Ada" }, csrf: "c" } });
  api.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 2, updatedAt: at, dashboard: D } });
  api.on("GET", "/api/v1/dashboards/d1/chat", {
    body: { version: 2, messages: [{ id: "m2", role: "assistant", text: "Here it is.", at, outcome: "message", ...(selection && { detail: { selection } }), ...more }] },
  });
  answerAll(api, "d1");
  renderApp(api, { hash: "#/dashboards/d1" });
  const log = await screen.findByRole("log", { name: "Conversation" });
  await within(log).findByText("Here it is.");
  return log;
}

const sel = (total: number): Selection => ({ via: "model", tables: T7, total });

describe("the line and the admin hint in the panel", () => {
  it("an admin on 184 tables sees the line and the hint, with no link", async () => {
    const log = await show("admin", sel(184));
    expect(within(log).getByText(new RegExp(`^${LINE7}`))).toBeTruthy();
    expect(log.textContent).toContain(HINT);
    expect(within(log).queryByRole("link")).toBeNull();
  });

  it.each(["editor", "viewer"])("%s sees only the line", async (role) => {
    const log = await show(role, sel(184));
    expect(log.textContent).toContain(LINE7);
    expect(log.textContent).not.toContain("Tip for admins");
  });

  it("an admin sees the hint at 50 tables and not at 49", async () => {
    let log = await show("admin", sel(50));
    expect(log.textContent).toContain("Tip for admins");
    cleanup();
    log = await show("admin", sel(49));
    expect(log.textContent).toContain("Looked at 7 of 49 tables");
    expect(log.textContent).not.toContain("Tip for admins");
  });

  it("no line without selection, and none for a selection with no table", async () => {
    let log = await show("admin", undefined);
    expect(log.textContent).not.toContain("Looked at");
    cleanup();
    log = await show("admin", { via: "model", tables: [], total: 184 });
    expect(log.textContent).not.toContain("Looked at");
    expect(log.textContent).not.toContain("Tip for admins");
  });
});

describe("chat on a large dashboard", () => {
  it("a request that is too big has its own text and no Retry; a one-table source has no looked-at line", () => {
    expect(modelFailureOf("prompt_too_large")).toEqual({ message: "This dashboard is too big for that request. Select one widget and ask again, or add fewer widgets at a time.", retry: false });
    expect(selectionLine({ via: "order", tables: ["leads"], total: 1 })).toBeNull();
  });

  it.each([
    [4, "You can add 4 more widgets to this dashboard."],
    [1, "You can add 1 more widget to this dashboard."],
    [0, "This dashboard is full: 24 widgets."],
    [undefined, null],
  ])("room %s is said under the answer", async (room, line) => {
    const log = await show(null, undefined, { outcome: "changes", detail: { changes: [], ...(room !== undefined && { room }) } });
    if (line) expect(within(log).getByText(line)).toBeTruthy();
    else expect(log.textContent).not.toMatch(/more widget|dashboard is full/);
  });
});
