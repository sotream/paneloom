import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { D, fakeApi } from "./helpers.js";
import { answerAll, renderCanvas, viewport } from "./canvas-helpers.js";
import { gridColumns } from "../src/canvas/grid.js";

const real = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = real;
});
const showQuery = (name: string) => screen.getByRole("button", { name: `Show query for ${name}` });

async function ready() {
  const api = fakeApi();
  answerAll(api);
  const r = renderCanvas(api, { heading: true });
  await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
  return r;
}

describe("gridColumns", () => {
  it("goes by the canvas width", () => {
    // rows side by side from 600 px (the 6-column grid is gone, widget-rows), one column below
    expect([1040, 960, 959, 880, 600, 599, 500].map(gridColumns)).toEqual([12, 12, 12, 12, 12, 1, 1]);
  });
});

describe("the inspector panel", () => {
  it("Show query opens the Query tab, marks the opener and the widget, and names the widget", async () => {
    const { user } = await ready();
    expect(screen.queryByRole("complementary")).toBeNull();
    await user.click(showQuery("Leads"));
    const panel = screen.getByRole("complementary", { name: "Leads" });
    expect(within(panel).getByRole("tab", { name: "Query", selected: true })).toBeTruthy();
    expect(within(panel).getByText("KPI card · No date limit")).toBeTruthy();
    expect(showQuery("Leads").getAttribute("aria-expanded")).toBe("true");
    const selected = (name: string) => screen.getByRole("region", { name }).querySelector("[data-selected]")?.getAttribute("data-selected");
    expect(selected("Leads")).toBe("true");
    expect(selected("Leads per month")).toBe("false");
    expect(screen.getByRole("button", { name: "Edit Leads" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("Edit opens the Edit tab: Settings and History, and no field to describe a change in words (the Ask AI panel does that)", async () => {
    const { user } = await ready();
    await user.click(screen.getByRole("button", { name: "Edit Leads" }));
    expect(screen.getByRole("tab", { name: "Edit", selected: true })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Settings", "History"]);
    expect(screen.queryByLabelText("What should change?")).toBeNull();
    expect(screen.queryByRole("button", { name: "Refine" })).toBeNull();
    expect(screen.getByRole("button", { name: "Edit Leads" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: "Edit Leads" }).hasAttribute("aria-pressed")).toBe(false);
  });

  it("clicking another widget, or its button, switches the panel and keeps the tab", async () => {
    const { user } = await ready();
    await user.click(screen.getByRole("button", { name: "Edit Leads" }));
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

  it("the text Show query button and the icon buttons (Show query, Edit, the bell) look the same while open: the rule is on aria-expanded", () => {
    const css = readFileSync(resolve(__dirname, "../../design-system/src/styles/controls.css"), "utf8");
    expect(css).toMatch(/\.pl-button--ghost\[aria-expanded="true"\]\s*\{[^}]*background: var\(--color-accent-wash\)/);
    expect(css).toMatch(/\.pl-icon-button:is\(\[aria-pressed="true"\], \[aria-expanded="true"\]\)\s*\{[^}]*background: var\(--color-accent-wash\)/);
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
    await user.click(screen.getByRole("button", { name: "Edit Leads" }));
    await user.click(screen.getByRole("button", { name: "Close Leads" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Edit Leads" }));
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
    expect(screen.queryByRole("button", { name: "Edit Leads" })).toBeNull();
    await user.click(showQuery("Leads"));
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Query"]);
  });

  it.each([
    [1440, "complementary", "pl-inspector--push"],
    [1280, "complementary", "pl-inspector--push"],
    [1031, "complementary", "pl-inspector--overlay"],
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
});

describe("the header buttons that open the inspector are disclosures (#543)", () => {
  const state = (name: string) => {
    const b = screen.getByRole("button", { name });
    return [b.getAttribute("aria-expanded"), b.hasAttribute("aria-pressed"), b.getAttribute("aria-controls")];
  };

  it("Show query and Edit name the panel with aria-controls, never have aria-pressed, and only the open tab's button is expanded", async () => {
    const { user } = await ready();
    expect(state("Show query for Leads")).toEqual(["false", false, "pl-inspector"]);
    expect(state("Edit Leads")).toEqual(["false", false, "pl-inspector"]);
    await user.click(showQuery("Leads"));
    const panel = screen.getByRole("complementary", { name: "Leads" });
    expect(panel.id).toBe("pl-inspector");
    expect(state("Show query for Leads")).toEqual(["true", false, panel.id]);
    expect(state("Edit Leads")).toEqual(["false", false, panel.id]);
    await user.click(screen.getByRole("button", { name: "Edit Leads" }));
    expect(state("Show query for Leads")).toEqual(["false", false, panel.id]);
    expect(state("Edit Leads")).toEqual(["true", false, panel.id]);
  });

  it("the table toggle of a chart is a plain button that shows the icon of its chart: no aria-pressed, no aria-expanded", async () => {
    const api = fakeApi();
    answerAll(api);
    const { user } = renderCanvas(api);
    const s = screen.getByRole("region", { name: "Leads per month" });
    const toggle = await within(s).findByRole("button", { name: "Show as table" });
    expect([toggle.hasAttribute("aria-pressed"), toggle.hasAttribute("aria-expanded")]).toEqual([false, false]);
    expect(toggle.querySelector("svg")!.getAttribute("data-glyph")).toBe("table");
    await user.click(toggle);
    const after = within(s).getByRole("button", { name: "Show as chart" });
    expect(after).toBe(toggle);
    expect(toggle.querySelector("svg")!.getAttribute("data-glyph")).toBe("chart");
    expect(toggle.querySelector("svg")!.getAttribute("data-chart")).toBe("line");
    expect(toggle.querySelector(".pl-morph__line")).not.toBeNull();
  });
});
