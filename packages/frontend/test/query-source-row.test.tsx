import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import type { SourceView } from "../src/types.js";
import { D, fakeApi, type Answer } from "./helpers.js";
import { answerAll, renderCanvas, viewport } from "./canvas-helpers.js";

const real = window.matchMedia;
beforeEach(() => viewport(1280));
afterEach(() => {
  window.matchMedia = real;
  vi.restoreAllMocks();
});

const withSource = (key: string) => {
  const d = JSON.parse(JSON.stringify(D)) as Dashboard;
  (d.widgets[0] as unknown as { query: { source: string } }).query.source = key;
  return d;
};
const list = (keys: string[]) => ({ sources: keys.map((key) => ({ id: key, key, name: key, type: "postgres", createdAt: "x" })) });

async function open(key: string, sources: Parameters<ReturnType<typeof fakeApi>["on"]>[2], sourceList?: SourceView[]) {
  const api = fakeApi();
  answerAll(api);
  api.on("GET", "/api/v1/sources", sources);
  const { user } = renderCanvas(api, { dashboard: withSource(key), ...(sourceList && { sourceList }) });
  opened = api;
  await waitFor(() => expect(screen.getByRole("region", { name: "Leads" }).querySelector('[data-state="ready"]')).toBeTruthy());
  await user.click(screen.getByRole("button", { name: "Show query for Leads" }));
  return () => within(screen.getByRole("complementary", { name: "Leads" })).getByText("Source").closest("div")!.querySelector("dd")!;
}

let opened: ReturnType<typeof fakeApi>;

describe("Query details Source row", () => {
  it("with the page's list passed, the first render is final and nothing is fetched", async () => {
    const row = await open("shop_orders", () => new Promise<Answer>(() => {}), list(["shop_orders"]).sources as SourceView[]);
    expect(row().textContent).toMatch(/^shop_orders · /);
    expect(opened.callsTo("GET", "/api/v1/sources")).toHaveLength(0);
  });

  it("shows no provisional name while the list is pending, then the source's own name", async () => {
    let release!: (a: Answer) => void;
    const row = await open("shop_orders", () => new Promise<Answer>((r) => (release = r)));
    expect(row().textContent!.trim()).toBe("");
    release({ body: list(["shop_orders"]) });
    await waitFor(() => expect(row().textContent).toMatch(/^shop_orders · /));
  });

  it("falls back to the humanised key for a source not in the list", async () => {
    const row = await open("shop_orders", { body: list(["crm"]) });
    await waitFor(() => expect(row().textContent).toBe("Shop orders"));
  });

  it("falls back to the humanised key when the read fails", async () => {
    const row = await open("shop_orders", { status: 500, body: {} });
    await waitFor(() => expect(row().textContent).toBe("Shop orders"));
  });
});
