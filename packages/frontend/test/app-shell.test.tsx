import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { sourceMeta } from "../src/source-meta.js";
import type { SourceView } from "../src/types.js";
import { D, fakeApi, renderApp, SRC } from "./helpers.js";

const ME = (role: string, label = "Ariel") => ({ body: { ok: true, version: "1", actor: { kind: "user", role, label }, csrf: "csrf-1" } });
function setup(role = "editor", label?: string) {
  const a = fakeApi();
  a.on("GET", "/api/v1/session", ME(role, label));
  a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  a.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
  a.on("GET", "/api/v1/settings", { status: 500 });
  return a;
}

describe("the bar (AppNav)", () => {
  it("is a banner with the static P and Paneloom, the links in Main (Alerts for an editor or an admin), then New dashboard, the theme toggle and the account button", async () => {
    renderApp(setup(), { hash: "#/sources" });
    await screen.findByRole("heading", { level: 1, name: "Sources" });
    const bar = screen.getByRole("banner");
    expect(bar.closest(".topbar")).not.toBeNull();
    expect(bar.querySelector(".brand .brand-p")!.getAttribute("aria-hidden")).toBe("true");
    expect(bar.querySelector(".brand")!.textContent).toContain("Paneloom");
    expect(within(within(bar).getByRole("navigation", { name: "Main" })).getAllByRole("link").map((l) => l.textContent)).toEqual(["Dashboards", "Sources", "Alerts"]);
    const actions = [...bar.querySelectorAll(".pl-appnav__actions a, .pl-appnav__actions button")].map((e) => e.getAttribute("aria-label") ?? e.textContent);
    expect(actions[0]).toBe("New dashboard");
    expect(actions[1]).toMatch(/Switch to (dark|light) theme/);
    expect(actions[actions.length - 1]).toBe("Account menu");
  });

  it("a viewer has no New dashboard", async () => {
    renderApp(setup("viewer"), { hash: "#/dashboards" });
    await screen.findByRole("heading", { level: 1, name: "Dashboards" });
    expect(screen.queryByRole("link", { name: "New dashboard" })).toBeNull();
    expect(screen.getByRole("button", { name: "Account menu" })).toBeTruthy();
  });

  it("the account button shows the initial, is named Account menu and says the name in its tooltip; the menu has the name and the role", async () => {
    const { user } = renderApp(setup("editor", "ariel"), { hash: "#/dashboards" });
    const button = await screen.findByRole("button", { name: "Account menu" });
    expect(button.textContent).toBe("A");
    for (let i = 0; i < 20 && document.activeElement !== button; i++) await user.tab();
    expect(screen.getByRole("tooltip").textContent).toBe("ariel");
    await user.keyboard("{Enter}");
    const header = document.querySelector<HTMLElement>(".pl-menu__header")!;
    expect(header.textContent).toBe("arielEditorSigned in with an access token");
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Settings", "Sign out"]);
  });

  it("one line, under the current link; on Settings it is not shown; the bar draws no line of its own links", async () => {
    const { user } = renderApp(setup(), { hash: "#/sources" });
    await screen.findByRole("heading", { level: 1, name: "Sources" });
    expect(document.querySelectorAll(".pl-appnav__line")).toHaveLength(1);
    expect(document.querySelector(".pl-nav-item__line")).toBeNull();
    expect(document.querySelector(".pl-appnav__line")!.getAttribute("data-on")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    await user.click(screen.getByRole("menuitem", { name: "Settings" }));
    await screen.findByRole("heading", { level: 1, name: "Settings" });
    await waitFor(() => expect(document.querySelector(".pl-appnav__line")!.getAttribute("data-on")).toBe("false"));
    expect(document.querySelectorAll(".pl-appnav__line")).toHaveLength(1);
  });
});

describe("the page header on the screens", () => {
  it("Settings: a top header with the title only, in the page's old width, no frame and no back link", async () => {
    renderApp(setup("admin"), { hash: "#/settings/general" });
    const h1 = await screen.findByRole("heading", { level: 1, name: "Settings" });
    const header = h1.closest(".pl-page-header")!;
    expect(header.classList.contains("pl-page-header--top")).toBe(true);
    expect(header.querySelector(".pl-page-header__back")).toBeNull();
    const main = screen.getByRole("main");
    expect(main.className).toBe("screen");
    expect(h1.className).toContain("pl-t-page-title");
  });

  it("the two list pages are the 1200 page; the dashboard page is a nested header over the canvas frame", async () => {
    const a = setup();
    a.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 1, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: D } });
    const first = renderApp(a, { hash: "#/dashboards" });
    await screen.findByRole("heading", { level: 1, name: "Dashboards" });
    expect(screen.getByRole("main").className).toContain("screen--page");
    first.unmount();
    const second = renderApp(a, { hash: "#/sources" });
    await screen.findByRole("heading", { level: 1, name: "Sources" });
    expect(screen.getByRole("main").className).toContain("screen--page");
    second.unmount();
    renderApp(a, { hash: "#/dashboards/d1" });
    const h1 = await screen.findByRole("heading", { level: 1, name: "CRM overview" });
    expect(screen.getByRole("main").className).toContain("screen--canvas");
    expect(h1.closest(".pl-page-header")!.classList.contains("pl-page-header--nested")).toBe(true);
  });

  it("the link back goes to the parent's route and the parent's h1 takes focus", async () => {
    const a = setup();
    a.on("GET", "/api/v1/dashboards/d1", { body: { id: "d1", sourceId: "s1", title: "CRM overview", version: 1, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: D } });
    const { user } = renderApp(a, { hash: "#/dashboards/d1" });
    await screen.findByRole("heading", { level: 1, name: "CRM overview" });
    await user.click(within(screen.getByRole("main")).getByRole("link", { name: "Dashboards" }));
    const h1 = await screen.findByRole("heading", { level: 1, name: "Dashboards" });
    expect(window.location.hash).toBe("#/dashboards");
    await waitFor(() => expect(document.activeElement).toBe(h1));
  });
});

describe("sourceMeta", () => {
  const s = (o: Partial<SourceView>): SourceView => ({ ...SRC, ...o });
  it("CSV: type, rows, columns, currency; a database: type and currency; no currency segment without one", () => {
    expect(sourceMeta(s({ type: "csv", currency: "UAH", dataset: { table: "t", rowCount: 3808, columns: new Array(15).fill(0) } }))).toBe("CSV · 3,808 rows · 15 columns · UAH");
    expect(sourceMeta(s({ type: "csv", currency: null, dataset: { table: "t", rowCount: 1, columns: [0] } }))).toBe("CSV · 1 row · 1 column");
    expect(sourceMeta(s({ type: "postgres", currency: "USD" }))).toBe("PostgreSQL · USD");
    expect(sourceMeta(s({ type: "postgres", currency: null }))).toBe("PostgreSQL");
  });
});
