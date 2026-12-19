import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC } from "./helpers.js";

function api() {
  const a = fakeApi();
  a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  a.on("GET", "/api/v1/session", { body: { version: "x" } });
  return a;
}
const current = () => [...document.querySelectorAll('a[aria-current="page"]')].map((e) => e.textContent);

describe("the not-found screens", () => {
  it("a wrong address: one h1, paneloom-09, secondary button, no current section", async () => {
    renderApp(api(), { hash: "#/nope" });
    expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeTruthy();
    expect(screen.getByText("The link may be wrong or out of date.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to dashboards" }).getAttribute("href")).toBe("#/dashboards");
    expect(document.querySelectorAll("h1")).toHaveLength(1);
    expect(document.querySelectorAll(".pl-illustration svg[aria-hidden='true']")).toHaveLength(1);
    expect(current()).toEqual([]);
  });

  it("a dashboard: the second sentence on its own line, Dashboards current", async () => {
    const a = api();
    a.on("GET", "/api/v1/dashboards/d1", { status: 404, body: { error: "dashboard_not_found" } });
    renderApp(a, { hash: "#/dashboards/d1" });
    expect(await screen.findByRole("heading", { level: 1, name: "Can’t open this dashboard" })).toBeTruthy();
    const line = screen.getByText("It was deleted, or you don’t have access.");
    expect(line.nextElementSibling?.textContent).toBe("Ask the person who shared the link.");
    expect(screen.getByRole("link", { name: "Go to dashboards" }).getAttribute("href")).toBe("#/dashboards");
    expect(current()).toEqual(["Dashboards"]);
  });

  it("a source: Sources current", async () => {
    const a = api();
    a.on("GET", "/api/v1/sources/s1", { status: 404, body: { error: "source_not_found" } });
    a.on("GET", "/api/v1/sources/s1/schema", { status: 404, body: { error: "source_not_found" } });
    a.on("GET", "/api/v1/settings", { status: 404, body: { error: "source_not_found" } });
    renderApp(a, { hash: "#/sources/s1" });
    expect(await screen.findByRole("heading", { level: 1, name: "Can’t open this source" })).toBeTruthy();
    expect(screen.getByText("Ask an admin.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to sources" }).getAttribute("href")).toBe("#/sources");
    expect(current()).toEqual(["Sources"]);
  });

  it("a 404 with an empty body maps the same way for a dashboard and a source", async () => {
    const a = api();
    a.on("GET", "/api/v1/dashboards/d1", { status: 404, body: {} });
    const r = renderApp(a, { hash: "#/dashboards/d1" });
    expect(await screen.findByRole("heading", { level: 1, name: "Can’t open this dashboard" })).toBeTruthy();
    r.unmount();
    const b = api();
    for (const u of ["", "/schema"]) b.on("GET", `/api/v1/sources/s1${u}`, { status: 404, body: {} });
    b.on("GET", "/api/v1/settings", { body: {} });
    renderApp(b, { hash: "#/sources/s1" });
    expect(await screen.findByRole("heading", { level: 1, name: "Can’t open this source" })).toBeTruthy();
  });
});
