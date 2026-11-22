// Black-box component tests for chat-panel "The panel says which tables were looked at" and "Admins get a hint about views on a large source"
// (table-selection). From the spec text only. Assumptions: the line is plain text inside the Ask AI panel's log, under the assistant answer;
// the admin hint contains the exact sentence of the spec and one link whose href mentions "data-sources".
import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";
import { answerAll, viewport } from "./canvas-helpers.js";

beforeEach(() => { window.localStorage.clear(); viewport(1440); });
afterEach(() => { cleanup(); window.localStorage.clear(); });

const at = "2026-11-16T10:00:00.000Z";
const SEVEN = ["orders", "customers", "regions", "addresses", "cards", "products", "categories"];
const HINT = "Tip for admins: on a database this size, create views for the main questions and give Paneloom's read-only user access to those views only. Fewer, clearer tables give better answers.";
const line = (via: "model" | "filter" | "order", tables: string[], total: number) => ({ via, tables, total });

function setup(role: string, selection?: { via: string; tables: string[]; total: number }, extra: Record<string, unknown> = {}) {
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role, label: "Ada" } } });
  api.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 2, updatedAt: at, dashboard: D } });
  api.on("GET", "/api/v1/dashboards/d1/chat", {
    body: { version: 2, messages: [
      { id: "m1", role: "user", text: "Add the orders", at },
      { id: "m2", role: "assistant", text: "Here is the answer.", at, outcome: "message", ...(selection && { detail: { selection } }), ...extra },
    ] },
  });
  answerAll(api, "d1");
  return api;
}
async function open(role: string, selection?: { via: string; tables: string[]; total: number }) {
  renderApp(setup(role, selection), { hash: "#/dashboards/d1" });
  const log = await screen.findByRole("log");
  await within(log).findByText("Here is the answer.");
  return screen.getByRole("complementary", { name: "Ask AI" });
}
const links = (el: HTMLElement) => [...el.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");

describe("the line under the answer", () => {
  it("model: the first three names and 'and k more'", async () => {
    const p = await open("editor", line("model", SEVEN, 184));
    expect(within(p).getByText("Looked at 7 of 184 tables: orders, customers, regions and 4 more. To use another table, name it in your message.")).toBeTruthy();
  });
  it("model with three or fewer tables has no 'and k more'", async () => {
    const p = await open("editor", line("model", ["orders", "customers", "regions"], 60));
    expect(within(p).getByText("Looked at 3 of 60 tables: orders, customers, regions. To use another table, name it in your message.")).toBeTruthy();
  });
  it("filter: matched by name", async () => {
    const p = await open("editor", line("filter", ["wh_shipments", "wh_carriers"], 200));
    expect(within(p).getByText("Looked at 2 of 200 tables, matched by name: wh_shipments, wh_carriers. To use another table, name it in your message.")).toBeTruthy();
  });
  it("order: the first n tables", async () => {
    const p = await open("editor", line("order", SEVEN.slice(0, 5), 60));
    expect(within(p).getByText("Looked at the first 5 of 60 tables. Name the table you mean in your message.")).toBeTruthy();
  });
  it("no selection, no line, no hint (not even for an admin)", async () => {
    const p = await open("admin");
    expect(within(p).queryByText(/Looked at/)).toBeNull();
    expect(within(p).queryByText(/Tip for admins/)).toBeNull();
  });
  it("a question from the selection step has no line", async () => {
    const api = setup("admin", undefined, { outcome: "clarify", detail: { clarification: { question: "Which data?", options: ["Orders", "Tickets"] } } });
    renderApp(api, { hash: "#/dashboards/d1" });
    const p = await screen.findByRole("complementary", { name: "Ask AI" });
    await within(p).findByText("Here is the answer.");
    expect(within(p).queryByText(/Looked at/)).toBeNull();
  });
});

describe("the admin hint", () => {
  it("admin, 184 tables: the line, the hint right after it, and the link to the data-sources guide", async () => {
    const p = await open("admin", line("model", SEVEN, 184));
    expect(within(p).getByText(/Looked at 7 of 184 tables/)).toBeTruthy();
    const hint = within(p).getByText((_c, el) => el?.textContent === HINT || (el?.textContent ?? "").startsWith("Tip for admins:"));
    expect(hint.textContent).toContain("Tip for admins: on a database this size, create views for the main questions and give Paneloom's read-only user access to those views only.");
    expect(hint.textContent).toContain("Fewer, clearer tables give better answers.");
    const root = hint.closest("p, div, li, span") as HTMLElement;
    expect(links(root).concat(links(p)).some((h) => h.includes("data-sources"))).toBe(true);
    // the hint comes after the line in the document
    const lineEl = within(p).getByText(/Looked at 7 of 184 tables/);
    expect(lineEl.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("the threshold is 50: 50 shows the hint, 49 does not", async () => {
    const p50 = await open("admin", line("filter", ["a_table", "b_table"], 50));
    expect(within(p50).queryByText(/Tip for admins/)).toBeTruthy();
    cleanup();
    const p49 = await open("admin", line("filter", ["a_table", "b_table"], 49));
    expect(within(p49).getByText(/Looked at 2 of 49 tables/)).toBeTruthy();
    expect(within(p49).queryByText(/Tip for admins/)).toBeNull();
  });
  it.each(["editor", "viewer"])("%s sees only the line", async (role) => {
    const p = await open(role, line("model", SEVEN, 184));
    expect(within(p).getByText(/Looked at 7 of 184 tables/)).toBeTruthy();
    expect(within(p).queryByText(/Tip for admins/)).toBeNull();
    expect(within(p).queryByText(/views for the main questions/)).toBeNull();
  });
  it("the hint also follows the order line", async () => {
    const p = await open("admin", line("order", SEVEN, 90));
    expect(within(p).getByText(/Looked at the first 7 of 90 tables/)).toBeTruthy();
    expect(within(p).queryByText(/Tip for admins/)).toBeTruthy();
  });
});
