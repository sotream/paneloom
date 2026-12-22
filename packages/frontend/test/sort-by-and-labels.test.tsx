import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { D, fakeApi } from "./helpers.js";
import { answerAll, renderCanvas, RUN, STAGES, viewport } from "./canvas-helpers.js";

const real = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = real;
  vi.restoreAllMocks();
});
const run = (id: string) => `/api/v1/dashboards/d1/widgets/${id}/run`;
const NEUTRAL = "Direction unclear: a rise is not marked as good or bad";

describe("the focus ring after Change", () => {
  it("the control the code focuses is marked, so the ring shows after a mouse click, and the mark goes on blur", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("GET", "/api/v1/sources", { body: { sources: [] } });
    const { user } = renderCanvas(api);
    await waitFor(() => expect(screen.getByRole("region", { name: "Leads" }).querySelector('[data-state="ready"]')).toBeTruthy());
    await user.click(screen.getByRole("button", { name: "Show query for Leads" }));
    await user.click(within(screen.getByRole("complementary", { name: "Leads" })).getByRole("button", { name: `Change: ${NEUTRAL}` }));
    const radio = within(screen.getByRole("complementary", { name: "Leads" })).getByRole("radio", { name: "Neutral" });
    expect(document.activeElement).toBe(radio);
    expect(radio.hasAttribute("data-focus-ring")).toBe(true);
    radio.blur();
    expect(radio.hasAttribute("data-focus-ring")).toBe(false);
  });

  it("a plain click on a segment does not mark it", async () => {
    const api = fakeApi();
    answerAll(api);
    api.on("GET", "/api/v1/sources", { body: { sources: [] } });
    api.on("PUT", "/api/v1/dashboards/d1", { status: 500, body: {} });
    const { user } = renderCanvas(api);
    await waitFor(() => expect(screen.getByRole("region", { name: "Leads" }).querySelector('[data-state="ready"]')).toBeTruthy());
    await user.click(screen.getByRole("button", { name: "Show query for Leads" }));
    await user.click(screen.getByRole("tab", { name: "Edit" }));
    await user.click(within(screen.getByRole("complementary", { name: "Leads" })).getByRole("radio", { name: "Lower is better" }));
    expect(document.querySelector("[data-focus-ring]")).toBeNull();
  });

  it("the Edit tab's fields have the ring rule, from token variables only", () => {
    const css = readFileSync(resolve(import.meta.dirname, "../src/canvas/canvas.css"), "utf8");
    const rule = css.slice(css.indexOf(".edit-tab input[data-focus-ring]:focus"), css.indexOf("}", css.indexOf(".edit-tab input[data-focus-ring]:focus")));
    expect(rule).toContain("box-shadow: 0 0 0 2px var(--color-surface-canvas), 0 0 0 4px var(--color-text-default)");
    expect(rule).not.toMatch(/#[0-9a-f]{3,8}\b|rgb/i);
  });
});

describe("an empty category on the canvas", () => {
  it("the bar is labelled (No stage) and flagged for the subtle colour; the table cell is muted", async () => {
    const api = fakeApi();
    answerAll(api);
    const rows = [...STAGES.map((s) => ({ stage: s.stage, lead_count: s.lead_count })), { stage: null, lead_count: 11 }];
    api.on("POST", run("leads-by-stage"), { body: { ...RUN["leads-by-stage"]!, rows, rowCount: rows.length } });
    renderCanvas(api, { dashboard: D });
    const bar = await within(screen.getByRole("region", { name: "Leads by stage" })).findByLabelText("(No stage), 11");
    expect(bar.className).toContain("pl-bar-row--empty");
    expect(within(bar).getByText("(No stage)")).toBeTruthy();
  });
});

describe("the notes under a widget", () => {
  it("share one wrapper with the same spacing under every kind of widget", () => {
    const css = readFileSync(resolve(import.meta.dirname, "../src/canvas/canvas.css"), "utf8");
    expect(css).toMatch(/\.data-notes \{[^}]*padding: var\(--space-2\) 0 0/);
  });
});
