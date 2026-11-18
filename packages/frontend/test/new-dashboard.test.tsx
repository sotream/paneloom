import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EMPTY_ID, emptyDashboardApi, fakeApi, renderApp, SRC, type Answer } from "./helpers.js";
import { answerAll, viewport } from "./canvas-helpers.js";

beforeEach(() => {
  window.localStorage.clear();
  viewport(1440);
});
afterEach(() => window.localStorage.clear());

/** A POST that answers when `release` is called, as a slow server does. */
function slowCreate() {
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
  emptyDashboardApi(api);
  answerAll(api, EMPTY_ID);
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  const answer: Answer = { body: { id: EMPTY_ID, sourceId: SRC.id, title: "Untitled dashboard", version: 1, updatedAt: "2026-11-16T10:00:00.000Z", dashboard: { version: 2, title: "Untitled dashboard", widgets: [] } } };
  api.on("POST", "/api/v1/dashboards", async () => {
    await gate;
    return { ...answer, status: 201 };
  });
  return { api, release };
}

describe("New dashboard is created once (review item 2)", () => {
  it("a double click makes one dashboard: the button is disabled with a spinner until it is on screen", async () => {
    const { api, release } = slowCreate();
    const { user } = renderApp(api, { hash: "#/sources" });
    await user.click(await screen.findByRole("link", { name: "New dashboard" }));
    const busy = await screen.findByRole("button", { name: "New dashboard" });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect(busy.querySelector(".spinner")).not.toBeNull();
    // the second press of a double click
    await user.click(busy);
    await api.waitForCalls("POST", "/api/v1/dashboards", 1);
    release();
    await waitFor(() => expect(window.location.hash).toBe(`#/dashboards/${EMPTY_ID}`));
    // free again once the dashboard is shown
    expect(await screen.findByRole("link", { name: "New dashboard" })).toBeTruthy();
    expect(api.callsTo("POST", "/api/v1/dashboards")).toHaveLength(1);
  });

  it("a failed create frees the button", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    api.on("POST", "/api/v1/dashboards", { status: 500, body: { error: "x" } });
    const { user } = renderApp(api, { hash: "#/sources" });
    await user.click(await screen.findByRole("link", { name: "New dashboard" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("link", { name: "New dashboard" })).toBeTruthy();
  });

  it("with no source the button is free again at once", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { body: { sources: [] } });
    const { user } = renderApp(api, { hash: "#/sources" });
    await user.click(await screen.findByRole("link", { name: "New dashboard" }));
    await screen.findByText(/Connect a data source first\./);
    expect(screen.getByRole("link", { name: "New dashboard" })).toBeTruthy();
  });

  it("the button of the empty Dashboards page is the same button", async () => {
    const { api, release } = slowCreate();
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await screen.findByRole("heading", { name: "Build your first dashboard" });
    await user.click(screen.getAllByRole("link", { name: "New dashboard" })[1]!);
    expect(((await screen.findAllByRole("button", { name: "New dashboard" }))[0] as HTMLButtonElement).disabled).toBe(true);
    release();
    await waitFor(() => expect(window.location.hash).toBe(`#/dashboards/${EMPTY_ID}`));
  });
});
