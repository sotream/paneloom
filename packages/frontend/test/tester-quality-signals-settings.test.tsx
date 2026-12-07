import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp } from "./helpers.js";

/* Black-box tests of the Row counts and data checks row of Data & privacy (settings-and-view-data, settings-screen), from the spec only. */
const SENTENCE = "How many rows each table has, whether an id column repeats, and whether a number column has negative or zero values. Counts and yes or no only, never a value. Never from hidden columns or columns that look personal.";
const SW = "Row counts and data checks";
const ROW_FAIL = "The setting was not saved and is unchanged. Use the switch to try again.";
const help = (el: HTMLElement) => (el.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
const P = "/api/v1/settings";
const body = (q: boolean, model: object = {}) => ({
  includeSamples: false,
  redactColumns: [] as string[],
  categoryValues: true,
  qualitySignals: q,
  model: { provider: "ollama", location: "local", target: "127.0.0.1:11434", categories: { schema: true, request: true, samples: false, categoryValues: true, qualitySignals: q }, allowRemote: false, model: "m", ...model },
});
const REMOTE = { location: "remote", target: "api.example.test", allowRemote: true };
const sw = (name: string) => screen.getByRole("switch", { name }) as HTMLInputElement;
const setup = (b: unknown, role = "admin") => {
  const api = fakeApi();
  api.on("GET", P, { body: b });
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role, label: "Pat" } } });
  return api;
};
const at = { hash: "#/settings/data-privacy" };

describe("the row and the switch", () => {
  it("on: the row carries its help in the switch description, and the switch is on", async () => {
    renderApp(setup(body(true)), at);
    await screen.findByRole("switch", { name: SW });
    expect(sw(SW).checked).toBe(true);
    expect(help(sw(SW))).toContain(SENTENCE);
    expect(screen.queryByText("Row counts and data checks: sent")).toBeNull();
  });
  it("off: the switch is off", async () => {
    renderApp(setup(body(false)), at);
    await screen.findByRole("switch", { name: SW });
    expect(sw(SW).checked).toBe(false);
  });
  it.each(["viewer", "editor"])("a %s sees the row with Sent / Not sent and no switch", async (role) => {
    const { redactColumns, ...below } = body(true);
    void redactColumns;
    renderApp(setup({ ...below, redactColumnsCount: 1 }, role), at);
    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(screen.getAllByText("Sent", { exact: true })).toHaveLength(2);
    expect(screen.queryByRole("switch")).toBeNull();
  });
  it("a viewer sees Not sent when the setting is off", async () => {
    const { redactColumns, ...below } = body(false);
    void redactColumns;
    renderApp(setup({ ...below, redactColumnsCount: 0 }, "viewer"), at);
    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(screen.getAllByText("Not sent").length).toBeGreaterThanOrEqual(2);
  });
});

describe("turning it off and on", () => {
  it("off applies at once: no dialog, PUT carries qualitySignals false and the saved others, no saved notice", async () => {
    const api = setup(body(true));
    api.on("PUT", P, { body: body(false) });
    const { user } = renderApp(api, at);
    await user.click(await screen.findByRole("switch", { name: SW }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, categoryValues: true, qualitySignals: false });
    await waitFor(() => expect(sw(SW).checked).toBe(false));
    expect(screen.queryByText("Settings saved.")).toBeNull();
  });
  it("on with a local model applies at once", async () => {
    const api = setup(body(false));
    api.on("PUT", P, { body: body(true) });
    const { user } = renderApp(api, at);
    await user.click(await screen.findByRole("switch", { name: SW }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toMatchObject({ qualitySignals: true });
  });
  it("on with a remote model asks first: focus on Cancel, nothing sent until Turn on", async () => {
    const api = setup(body(false, REMOTE));
    api.on("PUT", P, { body: body(true, REMOTE) });
    const { user } = renderApp(api, at);
    await user.click(await screen.findByRole("switch", { name: SW }));
    const dialog = screen.getByRole("alertdialog", { name: "Send row counts and data checks to api.example.test?" });
    expect(within(dialog).getByText("Row counts and data checks will be sent to api.example.test.")).toBeTruthy();
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" }));
    expect([...dialog.querySelectorAll(".pl-dialog__footer button")].map((b) => b.textContent)).toEqual(["Cancel", "Turn on"]);
    expect(api.callsTo("PUT", P)).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Turn on" }));
    await waitFor(() => expect(api.callsTo("PUT", P)).toHaveLength(1));
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, categoryValues: true, qualitySignals: true });
  });
  it("Cancel and Escape leave it off and send nothing", async () => {
    for (const close of ["cancel", "escape"]) {
      const api = setup(body(false, REMOTE));
      const { user, unmount } = renderApp(api, at);
      await user.click(await screen.findByRole("switch", { name: SW }));
      if (close === "cancel") await user.click(screen.getByRole("button", { name: "Cancel" }));
      else await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      expect(sw(SW).checked).toBe(false);
      expect(api.callsTo("PUT", P)).toHaveLength(0);
      unmount?.();
    }
  });
  it("turning it off with a remote model needs no dialog", async () => {
    const api = setup(body(true, REMOTE));
    api.on("PUT", P, { body: body(false, REMOTE) });
    const { user } = renderApp(api, at);
    await user.click(await screen.findByRole("switch", { name: SW }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toMatchObject({ qualitySignals: false });
  });
});

describe("every other PUT of the screen carries the saved qualitySignals", () => {
  it("another switch", async () => {
    const api = setup({ ...body(false), redactColumns: ["email"], redactColumnsCount: 1 });
    api.on("PUT", P, { body: { ...body(false), redactColumns: ["email"], redactColumnsCount: 1, includeSamples: true } });
    const { user } = renderApp(api, at);
    await user.click(await screen.findByRole("switch", { name: "Category values" }));
    const first = (await api.waitForCalls("PUT", P, 1))[0]?.body as Record<string, unknown>;
    expect(first).toMatchObject({ qualitySignals: false });
    expect(first, "no redactColumns: the server keeps the list").not.toHaveProperty("redactColumns");
  });
  it("there is no Save hidden columns button and no textarea", async () => {
    renderApp(setup({ ...body(false), redactColumns: ["email"], redactColumnsCount: 1 }), at);
    await screen.findByRole("switch", { name: SW });
    expect(screen.queryByRole("button", { name: "Save hidden columns" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Columns to hide" })).toBeNull();
  });
});

describe("a failed save", () => {
  it("500: the switch goes back and only its row shows the error line in place of its help", async () => {
    const api = setup(body(false));
    api.on("PUT", P, { status: 500, body: { error: "internal" } });
    const { user } = renderApp(api, at);
    await user.click(await screen.findByRole("switch", { name: SW }));
    const line = await screen.findByText(ROW_FAIL);
    expect(screen.getAllByRole("alert").some((a) => a.textContent?.includes(ROW_FAIL))).toBe(true);
    expect(line).toBeTruthy();
    expect(sw(SW).checked).toBe(false);
    expect(screen.queryByText(SENTENCE)).toBeNull();
    expect(screen.getAllByText(ROW_FAIL)).toHaveLength(1);
  });
  it("400: the line has no try again", async () => {
    const api = setup(body(false));
    api.on("PUT", P, { status: 400, body: { error: "invalid_request" } });
    const { user } = renderApp(api, at);
    await user.click(await screen.findByRole("switch", { name: SW }));
    expect(await screen.findByText("The setting was not saved and is unchanged.")).toBeTruthy();
    expect(screen.queryByText(/try again/)).toBeNull();
  });
});
