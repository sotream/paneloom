import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { forgetDraftMemory } from "../src/new-dashboard.js";
import { EMPTY_ID, fakeApi, renderApp, SRC } from "./helpers.js";
import { viewport } from "./canvas-helpers.js";

beforeEach(() => {
  window.localStorage.clear();
  viewport(1440);
});
afterEach(() => {
  window.localStorage.clear();
  forgetDraftMemory();
});

describe("New dashboard opens a draft and sends nothing (review item 2)", () => {
  it("a double click opens one draft and stores nothing; the button stays a link", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    const { user } = renderApp(api, { hash: "#/sources" });
    await user.click(await screen.findByRole("link", { name: "New dashboard" }));
    await user.click(screen.getAllByRole("link", { name: "New dashboard" })[0]!);
    expect(window.location.hash).toBe("#/dashboards/new");
    expect(await screen.findByRole("heading", { level: 1, name: "Untitled dashboard" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "New dashboard" }).getAttribute("aria-busy")).toBeNull();
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
  });

  it("New dashboard on a draft keeps the draft with its typed title", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    await user.click(await screen.findByRole("button", { name: "Rename dashboard" }));
    await user.type(screen.getByLabelText("Dashboard title"), "Sales{Enter}");
    await screen.findByRole("heading", { level: 1, name: "Sales" });
    await user.click(screen.getAllByRole("link", { name: "New dashboard" })[0]!);
    expect(screen.getByRole("heading", { level: 1, name: "Sales" })).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
  });

  it("the button of the empty Dashboards page opens the draft and sends nothing", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await screen.findByRole("heading", { name: "Build your first dashboard" });
    await user.click(screen.getAllByRole("link", { name: "New dashboard" })[1]!);
    expect(await screen.findByRole("heading", { level: 1, name: "Untitled dashboard" })).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
    expect(api.callsTo("GET", `/api/v1/dashboards/${EMPTY_ID}`)).toHaveLength(0);
  });

  it("with no source the draft opens at once and says to ask an admin (an editor)", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/session", { body: { ok: true, version: "1", actor: { kind: "user", role: "editor", label: "Ada" }, csrf: "csrf-1" } });
    api.on("GET", "/api/v1/sources", { body: { sources: [] } });
    const { user } = renderApp(api, { hash: "#/sources" });
    await user.click(await screen.findByRole("link", { name: "New dashboard" }));
    // the data step says it once, without cards, and there is no panel
    expect(await screen.findByRole("heading", { name: "Start with your data" })).toBeTruthy();
    expect(screen.getAllByText(/Ask an admin to connect a database or upload a CSV file\./)).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Upload a CSV file|Connect a database/ })).toBeNull();
    expect(screen.queryByRole("complementary", { name: "Ask AI" })).toBeNull();
    expect(screen.getByRole("link", { name: "New dashboard" })).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(0);
  });
});
