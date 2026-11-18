import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fakeApi } from "./helpers.js";
import { answerAll, renderCanvas, viewport } from "./canvas-helpers.js";

const run = (id: string) => `/api/v1/dashboards/d1/widgets/${id}/run`;
const real = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = real;
});

describe("query view", () => {
  it("opens the inspector without a successful run: details and Copy for AI need only the widget", async () => {
    const api = fakeApi();
    answerAll(api, "d1", ["leads-per-month", "leads-by-stage", "recent-leads"]);
    api.on("POST", run("leads-total"), { status: 500, body: { error: "x" } });
    const { user } = renderCanvas(api);
    await screen.findByRole("alert");
    const btn = screen.getByRole("button", { name: "Show query for Leads" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    await user.click(btn);
    expect(screen.getByRole("tab", { name: "Query", selected: true })).toBeTruthy();
  });
});
