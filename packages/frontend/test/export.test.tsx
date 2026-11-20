import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, createApi, dispositionName } from "../src/api.js";
import { exportCut, exportDone, exportFailure, exportHelp } from "../src/messages.js";
import { fakeApi, memoryStorage, never } from "./helpers.js";
import { answerAll, renderCanvas, viewport } from "./canvas-helpers.js";

const route = "/api/v1/dashboards/d1/widgets/leads-total/export";
const H = { "content-disposition": `attachment; filename="Leads.csv"; filename*=UTF-8''Leads%20%D0%BB%D1%96%D0%B4%D0%B8.csv`, "x-paneloom-rows": "1200", "x-paneloom-truncated": "false" };

describe("the pure parts of the export", () => {
  it("takes the name from filename*, else filename", () => {
    expect(dispositionName(H["content-disposition"])).toBe("Leads ліди.csv");
    expect(dispositionName('attachment; filename="a \\"b\\".csv"')).toBe('a "b".csv');
    expect(dispositionName("attachment; filename=plain.xlsx")).toBe("plain.xlsx");
    expect(dispositionName("attachment; filename*=UTF-8''%E0%A4%A; filename=\"ok.csv\"")).toBe("ok.csv");
    expect(dispositionName(null)).toBeUndefined();
  });
  it("writes the sentences, with the numbers grouped", () => {
    expect(exportHelp(10000)).toBe("Download the rows of this widget, with the dashboard filters you chose. At most 10,000 rows.");
    expect(exportDone("a.csv", 1200)).toBe("Downloaded a.csv. 1,200 rows.");
    expect(exportCut(10000)).toBe("The file has the first 10,000 rows. The result is longer than the limit of this service.");
  });
  it.each([
    [429, undefined, "Too many downloads in a short time. Wait a moment and try again."],
    [422, "query_rejected", "This query can't be run on the source as it is. Try editing the widget."],
    [422, "query_too_expensive", "This query is too heavy to run. Narrow the period or add a filter."],
    [504, "query_timeout", "The query took too long. Nothing was downloaded."],
    [502, "source_unreachable", "The data source could not be reached."],
    [404, "not_found", "This widget no longer exists."],
    [0, "network", "The file could not be downloaded. Check your connection and try again."],
    [500, "internal", "The file could not be created. Try again."],
    [403, "forbidden", "The file could not be created. Try again."],
  ])("status %i %s gives its own sentence", (status, code, text) => expect(exportFailure(new ApiError(status, code))).toBe(text));

  it("sends the CSRF header of a cookie session, and the bearer token in token mode, with the filters as the body", async () => {
    const a = fakeApi();
    a.on("GET", "/api/v1/session", { body: { ok: true, csrf: "csrf-1" } });
    a.on("POST", route, { file: "x", headers: H });
    const filters = [{ filterId: "plan", value: "Pro" }];
    const cookie = createApi({ fetch: a.fetch, storage: memoryStorage(), onUnauthorized: () => {} });
    await cookie.session();
    const f = await cookie.exportWidget("d1", "leads-total", "csv", filters);
    const c = a.callsTo("POST", route)[0]!;
    expect([c.query.get("format"), c.headers["x-paneloom-csrf"], c.headers["authorization"], c.body]).toEqual(["csv", "csrf-1", undefined, { filters }]);
    expect([f.filename, f.rows, f.truncated, await f.blob.text()]).toEqual(["Leads ліди.csv", 1200, false, "x"]);
    const token = createApi({ fetch: a.fetch, storage: memoryStorage({ "paneloom.token": "tok" }), onUnauthorized: () => {} });
    await token.exportWidget("d1", "leads-total", "xlsx");
    const t = a.callsTo("POST", route)[1]!;
    expect([t.query.get("format"), t.headers["authorization"], t.headers["x-paneloom-csrf"], t.body]).toEqual(["xlsx", "Bearer tok", undefined, undefined]);
  });
});

const real = window.matchMedia;
beforeEach(() => {
  viewport(1280);
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  window.matchMedia = real;
  vi.restoreAllMocks();
});

async function open(role: "viewer" | "editor", on: (a: ReturnType<typeof fakeApi>) => void) {
  const a = fakeApi();
  answerAll(a);
  a.on("GET", "/api/v1/sources", { body: { sources: [] } });
  on(a);
  const { user } = renderCanvas(a, { role });
  await within(screen.getByRole("region", { name: "Leads" })).findByText("30");
  await user.click(screen.getByRole("button", { name: "Show query for Leads" }));
  const panel = screen.getByRole("complementary", { name: "Leads" });
  return { a, user, panel };
}

describe("the Export data section", () => {
  it("a viewer downloads: one POST, the name from the header, the status, the section after Parameters", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("Leads ліди.csv");
    });
    const { a, user, panel } = await open("viewer", (a) => a.on("POST", route, { file: "x", headers: H }));
    const heads = within(panel).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(heads.slice(-2)).toEqual(["Parameters", "Export data"]);
    await user.click(within(panel).getByRole("button", { name: "Download CSV" }));
    expect(await within(panel).findByText("Downloaded Leads ліди.csv. 1,200 rows.")).toBeTruthy();
    expect(click).toHaveBeenCalledTimes(1);
    expect(a.callsTo("POST", route)).toHaveLength(1);
    expect(document.activeElement).toBe(within(panel).getByRole("button", { name: "Download CSV" }));
  });

  it("is busy and cancels with no message; a cut file warns; a 429 says it in words", async () => {
    const { a, user, panel } = await open("editor", (x) => x.on("POST", route, never));
    await user.click(within(panel).getByRole("button", { name: "Download Excel" }));
    const pressed = within(panel).getByRole("button", { name: "Preparing…" });
    expect(pressed.getAttribute("aria-busy")).toBe("true");
    expect((within(panel).getByRole("button", { name: "Download CSV" }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(panel).getByText("Preparing your file. This can take a few seconds.")).toBeTruthy();
    const cancel = within(panel).getByRole("button", { name: "Cancel" });
    expect(cancel.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    await user.click(cancel);
    await waitFor(() => expect((within(panel).getByRole("button", { name: "Download CSV" }) as HTMLButtonElement).disabled).toBe(false));
    expect(within(panel).queryByRole("alert")).toBeNull();
    expect(within(panel).queryByText(/Preparing your file/)).toBeNull();

    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    a.on("POST", route, { file: "x", headers: { ...H, "x-paneloom-truncated": "true", "x-paneloom-rows": "10000" } });
    await user.click(within(panel).getByRole("button", { name: "Download CSV" }));
    expect(await within(panel).findByText("The file has the first 10,000 rows. The result is longer than the limit of this service.")).toBeTruthy();

    a.on("POST", route, { status: 429, body: { error: "rate_limited" } });
    await user.click(within(panel).getByRole("button", { name: "Download CSV" }));
    expect((await within(panel).findByRole("alert")).textContent).toContain("Too many downloads in a short time. Wait a moment and try again.");
  });
});
