import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { D, fakeApi, type Answer } from "./helpers.js";
import { answerAll, renderCanvas, viewport } from "./canvas-helpers.js";
import { gridColumns } from "../src/canvas/grid.js";

const real = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = real;
});
const showQuery = (name: string) => screen.getByRole("button", { name: `Show query of ${name}` });

async function ready() {
  const api = fakeApi();
  answerAll(api);
  const r = renderCanvas(api, { heading: true });
  await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
  return r;
}

describe("gridColumns", () => {
  it("goes by the canvas width", () => {
    expect([1040, 960, 959, 880, 600, 599, 500].map(gridColumns)).toEqual([12, 12, 6, 6, 6, 1, 1]);
  });
});

describe("the inspector panel", () => {
  it("Show query opens the Query tab, marks the opener and the widget, and names the widget", async () => {
    const { user } = await ready();
    expect(screen.queryByRole("complementary")).toBeNull();
    await user.click(showQuery("Leads"));
    const panel = screen.getByRole("complementary", { name: "Leads" });
    expect(within(panel).getByRole("tab", { name: "Query", selected: true })).toBeTruthy();
    expect(within(panel).getByText("KPI card · All time")).toBeTruthy();
    expect(showQuery("Leads").getAttribute("aria-expanded")).toBe("true");
    const selected = (name: string) => screen.getByRole("region", { name }).querySelector("[data-selected]")?.getAttribute("data-selected");
    expect(selected("Leads")).toBe("true");
    expect(selected("Leads per month")).toBe("false");
    expect(screen.getByRole("button", { name: "Edit Leads with AI" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("Edit with AI opens the Edit tab", async () => {
    const { user } = await ready();
    await user.click(screen.getByRole("button", { name: "Edit Leads with AI" }));
    expect(screen.getByRole("tab", { name: "Edit", selected: true })).toBeTruthy();
    expect(screen.getByLabelText("What should change?")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit Leads with AI" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("clicking another widget, or its button, switches the panel and keeps the tab", async () => {
    const { user } = await ready();
    await user.click(screen.getByRole("button", { name: "Edit Leads with AI" }));
    await user.click(within(screen.getByRole("region", { name: "Leads by stage" })).getByRole("heading", { level: 2 }));
    expect(screen.getByRole("complementary", { name: "Leads by stage" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Edit", selected: true })).toBeTruthy();
    await user.click(showQuery("Leads per month"));
    expect(screen.getByRole("complementary", { name: "Leads per month" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Edit", selected: true })).toBeTruthy();
  });

  it("the opener is marked open (aria-expanded) while its panel is open, and loses it on close and on a switch", async () => {
    const { user } = await ready();
    const expanded = (name: string) => showQuery(name).getAttribute("aria-expanded");
    expect(expanded("Leads")).toBe("false");
    await user.click(showQuery("Leads"));
    expect(expanded("Leads")).toBe("true");
    await user.click(showQuery("Leads per month"));
    expect([expanded("Leads"), expanded("Leads per month")]).toEqual(["false", "true"]);
    await user.keyboard("{Escape}");
    expect(expanded("Leads per month")).toBe("false");
  });

  it("the text Show query button looks pressed while open, like the icon button: the rule is on aria-expanded", () => {
    const css = readFileSync(resolve(__dirname, "../../design-system/src/styles/controls.css"), "utf8");
    expect(css).toMatch(/\.pl-button--ghost\[aria-expanded="true"\]\s*\{[^}]*background: var\(--color-accent-wash\)/);
    expect(css).toMatch(/\.pl-icon-button\[aria-pressed="true"\]\s*\{[^}]*background: var\(--color-accent-wash\)/);
  });

  it("the same button again closes it", async () => {
    const { user } = await ready();
    await user.click(showQuery("Leads"));
    await user.click(showQuery("Leads"));
    expect(screen.queryByRole("complementary")).toBeNull();
  });

  it("Esc and the close button close it and give focus back to the opener", async () => {
    const { user } = await ready();
    await user.click(showQuery("Leads"));
    act(() => screen.getByRole("tab", { name: "Query" }).focus());
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(document.activeElement).toBe(showQuery("Leads"));
    await user.click(screen.getByRole("button", { name: "Edit Leads with AI" }));
    await user.click(screen.getByRole("button", { name: "Close Leads" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Edit Leads with AI" }));
  });

  it("Esc closes right after opening, while focus is still on the opener", async () => {
    const { user } = await ready();
    await user.click(showQuery("Leads"));
    expect(document.activeElement).toBe(showQuery("Leads"));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(document.activeElement).toBe(showQuery("Leads"));
  });

  it("the panel spans from under the app header to the bottom of the viewport, in the layout's own box", async () => {
    const { user } = await ready();
    await user.click(showQuery("Leads"));
    const panel = screen.getByRole("complementary", { name: "Leads" });
    // fixed to the viewport (top set by --topbar-h, bottom 0): scrolling the page can neither push it down nor clip its header
    const css = readFileSync(resolve(__dirname, "../src/canvas/canvas.css"), "utf8");
    expect(css).toMatch(/\.inspector-slot \{[^}]*position: fixed; right: 0; bottom: 0/);
    expect(panel.closest(".inspector-slot")?.getAttribute("style")).toContain("top");
  });

  it("a viewer has no Edit tab and no Edit button", async () => {
    const api = fakeApi();
    answerAll(api);
    const { user } = renderCanvas(api, { role: "viewer" });
    await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
    expect(screen.queryByRole("button", { name: "Edit Leads with AI" })).toBeNull();
    await user.click(showQuery("Leads"));
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Query"]);
  });

  it.each([
    [1280, "complementary", "pl-inspector--push"],
    [800, "complementary", "pl-inspector--overlay"],
    [375, "dialog", "pl-inspector--sheet"],
  ] as const)("at %i px it is a %s (%s)", async (width, role, cls) => {
    viewport(width);
    const api = fakeApi();
    answerAll(api);
    const { user } = renderCanvas(api);
    await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
    await user.click(showQuery("Leads"));
    const panel = screen.getByRole(role, { name: "Leads" });
    expect(panel.className).toContain(cls);
    expect(panel.getAttribute("aria-modal")).toBe(role === "dialog" ? "true" : null);
  });

  it("when the open widget is gone the panel closes and focus goes to the heading", async () => {
    const api = fakeApi();
    answerAll(api);
    const { user, update } = renderCanvas(api, { heading: true });
    await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
    await user.click(showQuery("Leads"));
    expect(screen.getByRole("complementary", { name: "Leads" })).toBeTruthy();
    act(() => update({ dashboard: { ...D, widgets: D.widgets.filter((w) => w.id !== "leads-total") }, version: 4 }));
    await waitFor(() => expect(screen.queryByRole("complementary")).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  });

  it("a click on a control inside another widget does not switch the panel", async () => {
    const { user } = await ready();
    await user.click(showQuery("Leads"));
    const other = screen.getByRole("region", { name: "Recent leads" });
    const control = within(other).getAllByRole("button").find((b) => !/^(Show query|Edit)/.test(b.getAttribute("aria-label") ?? b.textContent ?? ""));
    expect(control).toBeTruthy();
    await user.click(control!);
    expect(screen.getByRole("complementary", { name: "Leads" })).toBeTruthy();
  });

  it("on a phone the sheet gives focus back to the opener when it closes", async () => {
    viewport(375);
    const api = fakeApi();
    answerAll(api);
    const { user } = renderCanvas(api);
    await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
    await user.click(showQuery("Leads"));
    expect(screen.getByRole("dialog", { name: "Leads" })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(showQuery("Leads"));
  });

  it("an edit still applies when the panel is closed while it runs", async () => {
    const api = fakeApi();
    answerAll(api);
    let release!: (a: Answer) => void;
    const Dp = JSON.parse(JSON.stringify(D)) as typeof D;
    (Dp.widgets[0]!.props as { title: string }).title = "Total leads";
    api.on("POST", "/api/v1/dashboards/d1/widgets/leads-total/edit", () => new Promise<Answer>((r) => { release = r; }));
    const { user } = renderCanvas(api);
    await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
    await user.click(screen.getByRole("button", { name: "Edit Leads with AI" }));
    await user.type(screen.getByLabelText("What should change?"), "rename");
    await user.click(screen.getByRole("button", { name: "Refine" }));
    act(() => screen.getByRole("tab", { name: "Edit" }).focus());
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary")).toBeNull();
    await act(async () => release({ body: { status: "ok", widget: Dp.widgets[0], version: 4, dashboard: Dp, trace: { model: "m", promptIds: [] } } }));
    expect(await screen.findByRole("region", { name: "Total leads" })).toBeTruthy();
    expect(screen.getByText("Widget updated.")).toBeTruthy();
    expect(screen.queryByRole("complementary")).toBeNull();
  });
});
