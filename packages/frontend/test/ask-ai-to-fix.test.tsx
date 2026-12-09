import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC, D } from "./helpers.js";
import { answerAll, viewport } from "./canvas-helpers.js";
import { forgetDraftMemory } from "../src/new-dashboard.js";

beforeEach(() => {
  forgetDraftMemory();
  window.localStorage.clear();
  viewport(1440);
});
afterEach(cleanup);

const at = "2026-11-16T10:00:00.000Z";
const dash = { ...D, widgets: D.widgets.map((w) => (w.id === "leads-total" ? { ...w, layout: { ...w.layout, h: 4 } } : w)) };

async function broken() {
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 2, updatedAt: at, dashboard: dash } });
  api.on("GET", "/api/v1/dashboards/d1/chat", { body: { version: 2, messages: [] } });
  answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
  api.on("POST", "/api/v1/dashboards/d1/widgets/leads-total/run", { status: 422, body: { error: "query_rejected", problem: "column_missing", column: "amount" } });
  const r = renderApp(api, { hash: "#/dashboards/d1" });
  const leads = await screen.findByRole("region", { name: "Leads" });
  await within(leads).findByRole("button", { name: "Ask AI to fix" });
  return { api, leads, ...r };
}

const panel = () => screen.getByRole("complementary", { name: "Ask AI" });

describe("Ask AI to fix", () => {
  it("scopes the widget, puts the request in the field and sends nothing", async () => {
    const { api, leads, user } = await broken();
    await user.click(within(leads).getByRole("button", { name: "Ask AI to fix" }));
    const box = within(panel()).getByRole("textbox") as HTMLTextAreaElement;
    expect(box.value).toBe("The source has no “amount” column. Use another column.");
    expect(document.activeElement).toBe(box);
    expect(within(panel()).getByText("Leads", { selector: ".pl-chip__title" })).toBeTruthy();
    expect(screen.queryByRole("complementary", { name: "Leads" })).toBeNull();
    expect(api.callsTo("POST", "/api/v1/dashboards/d1/chat")).toHaveLength(0);
  });

  it("keeps text already in the field", async () => {
    const { leads, user } = await broken();
    const box = within(panel()).getByRole("textbox") as HTMLTextAreaElement;
    await user.type(box, "Show it as a bar chart");
    await user.click(within(leads).getByRole("button", { name: "Ask AI to fix" }));
    expect(box.value).toBe("Show it as a bar chart");
    expect(document.activeElement).toBe(box);
    expect(within(panel()).getByText("Leads", { selector: ".pl-chip__title" })).toBeTruthy();
  });

  it("closes an inspector that is open on another widget", async () => {
    const { leads, user } = await broken();
    await user.click(screen.getByRole("button", { name: "Show query for Leads by stage" }));
    expect(await screen.findByRole("complementary", { name: "Leads by stage" })).toBeTruthy();
    await user.click(within(leads).getByRole("button", { name: "Ask AI to fix" }));
    await waitFor(() => expect(screen.queryByRole("complementary", { name: "Leads by stage" })).toBeNull());
    expect(screen.queryByRole("complementary", { name: "Leads" })).toBeNull();
  });
});
