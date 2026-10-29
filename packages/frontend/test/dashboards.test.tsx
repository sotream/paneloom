import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC } from "./helpers.js";

const DS = [
  { id: "d1", sourceId: "s1", title: "CRM overview", version: 3, updatedAt: "2026-10-02T10:00:00.000Z" },
  { id: "d2", sourceId: "s1", title: "Pipeline", version: 1, updatedAt: "2026-10-01T09:30:00.000Z" },
];

function setup(dashboards: unknown[] = DS) {
  const api = fakeApi();
  api.on("GET", "/api/v1/dashboards", { body: { dashboards } });
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  return api;
}

describe("dashboards list", () => {
  it("lists", async () => {
    renderApp(setup(), { hash: "#/dashboards" });
    const a = await screen.findByRole("link", { name: "CRM overview" });
    expect(a.getAttribute("href")).toBe("#/build/d1");
    expect(screen.getByRole("link", { name: "Pipeline" }).getAttribute("href")).toBe("#/build/d2");
    expect(screen.getAllByText("CRM")).toHaveLength(2);
    expect(screen.getAllByText(/^Updated /)).toHaveLength(2);
  });

  it("deletes", async () => {
    const api = setup();
    api.on("DELETE", "/api/v1/dashboards/d1", { status: 204 });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Delete CRM overview" }));
    const d = screen.getByRole("alertdialog", { name: "Delete CRM overview?" });
    expect(within(d).getByText("This removes the dashboard and its history.")).toBeTruthy();
    await user.click(within(d).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "CRM overview" })).toBeNull());
    expect(api.callsTo("DELETE", "/api/v1/dashboards/d1")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Pipeline" })).toBeTruthy();
  });

  it("shows a fixed sentence for 429 and never server text", async () => {
    const api = setup();
    api.on("DELETE", "/api/v1/dashboards/d1", { status: 429, body: { error: "rate_limited", message: "CANARY" } });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Delete CRM overview" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Too many requests. Wait a moment and try again.")).toBeTruthy();
    expect(screen.queryByText(/CANARY/)).toBeNull();
    expect(api.callsTo("DELETE", "/api/v1/dashboards/d1")).toHaveLength(1);
  });

  it("empty", async () => {
    renderApp(setup([]), { hash: "#/dashboards" });
    expect(await screen.findByText("No dashboards yet.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Build one" })).toBeTruthy();
  });

  it("load fails", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/dashboards", { status: 500 });
    api.on("GET", "/api/v1/sources", { body: { sources: [] } });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    expect((await screen.findByRole("alert")).textContent).toBe("The dashboards could not be loaded.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(api.callsTo("GET", "/api/v1/dashboards")).toHaveLength(2));
  });
});
