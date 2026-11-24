import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp } from "./helpers.js";

/* Black-box tests of schema-quality-signals "What Settings says" (quality-signals), from the spec only. */
const SENTENCE = "How many rows each table has, whether an id column repeats, and whether a number column has negative or zero values. Counts and yes or no only, never a value. Never from hidden columns or columns that look personal.";
const SW = "Send row counts and data checks";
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

describe("the line and the switch", () => {
  it("on: the line with its sentence, and the switch is on", async () => {
    renderApp(setup(body(true)), at);
    expect(await screen.findByText("Row counts and data checks: sent")).toBeTruthy();
    expect(screen.getAllByText(SENTENCE).length).toBeGreaterThanOrEqual(1);
    expect(sw(SW).checked).toBe(true);
    expect(sw(SW).getAttribute("aria-describedby")).toBeTruthy();
  });
  it("off: the line says not sent", async () => {
    renderApp(setup(body(false)), at);
    expect(await screen.findByText("Row counts and data checks: not sent")).toBeTruthy();
    expect(sw(SW).checked).toBe(false);
  });
  it.each(["viewer", "editor"])("a %s sees the line and no switch", async (role) => {
    const { redactColumns, ...below } = body(true);
    void redactColumns;
    renderApp(setup(below, role), at);
    expect(await screen.findByText("Row counts and data checks: sent")).toBeTruthy();
    expect(screen.getAllByText(SENTENCE).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole("switch")).toBeNull();
  });
});

describe("turning it off and on", () => {
  it("off applies at once: no dialog, PUT carries qualitySignals false and the saved others, the line follows", async () => {
    const api = setup(body(true));
    api.on("PUT", P, { body: body(false) });
    const { user } = renderApp(api, at);
    await user.click(await screen.findByRole("switch", { name: SW }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(await screen.findByText("Settings saved.")).toBeTruthy();
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, redactColumns: [], categoryValues: true, qualitySignals: false });
    expect(screen.getByText("Row counts and data checks: not sent")).toBeTruthy();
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
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, redactColumns: [], categoryValues: true, qualitySignals: true });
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
  it("another switch and Save hidden columns", async () => {
    const api = setup({ ...body(false), redactColumns: ["email"] });
    api.on("PUT", P, { body: { ...body(false), redactColumns: ["email"], includeSamples: true } });
    const { user } = renderApp(api, at);
    await user.click(await screen.findByRole("switch", { name: "Send category values" }));
    const first = (await api.waitForCalls("PUT", P, 1))[0]?.body as Record<string, unknown>;
    expect(first).toMatchObject({ qualitySignals: false, redactColumns: ["email"] });
    await user.click(screen.getByRole("button", { name: "Save hidden columns" }));
    const calls = await api.waitForCalls("PUT", P, 2);
    expect(calls[1]?.body).toMatchObject({ qualitySignals: false });
  });
});
