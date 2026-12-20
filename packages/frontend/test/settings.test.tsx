import { screen, waitFor, within } from "@testing-library/react";
import type { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp } from "./helpers.js";

const SET = {
  includeSamples: false,
  redactColumns: [] as string[],
  redactColumnsCount: 0,
  categoryValues: true,
  qualitySignals: true,
  model: {
    provider: "ollama",
    location: "local",
    target: "127.0.0.1:11434",
    categories: { schema: true, request: true, samples: false, categoryValues: true, qualitySignals: true },
    allowRemote: false,
    model: "llama3.1:8b",
  },
};
const P = "/api/v1/settings";
const withModel = (m: object) => ({ ...SET, model: { ...SET.model, ...m } });

function setup(body: unknown = SET) {
  const api = fakeApi();
  api.on("GET", P, { body });
  return api;
}

describe("what goes to the model", () => {
  it("local: the heading, the intro and the rows with their help", async () => {
    renderApp(setup(), { hash: "#/settings/data-privacy" });
    expect(await screen.findByRole("heading", { name: "What goes to the model" })).toBeTruthy();
    expect(screen.getByText("llama3.1:8b through Ollama, on this server at 127.0.0.1:11434. Everything marked Sent stays on this server.")).toBeTruthy();
    for (const t of ["What you type in Ask AI.", "With column types, so the model can write queries.", "The model never sees the rows a query returns."]) expect(screen.getByText(t)).toBeTruthy();
    expect(screen.getAllByText("Always sent")).toHaveLength(2);
    expect(screen.getByText("Never sent")).toBeTruthy();
    expect(screen.getByText("0 columns")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Where your data goes" })).toBeNull();
    expect(document.querySelector("ul")).toBeNull();
    expect(screen.getByText("The distinct values of columns that hold at most 20 short values, such as a status. Never from hidden columns or columns that look personal, except city names (below).")).toBeTruthy();
  });

  it("City names follows the category-values setting, with its sentence and no switch of its own", async () => {
    const city = (sent: boolean) => ({ ...SET, categoryValues: sent, cityNames: { sent }, model: { ...SET.model, categories: { ...SET.model.categories, categoryValues: sent } } });
    const { unmount } = renderApp(setup(city(true)), { hash: "#/settings/data-privacy" });
    expect(await screen.findByText("City names")).toBeTruthy();
    expect(screen.getByText("The values of a column named city, only to suggest that two spellings are the same place, in a separate small request. You confirm every merge.")).toBeTruthy();
    expect(document.querySelector('[data-setting="cityNames"]')).toBeNull();
    unmount();
    renderApp(setup(city(false)), { hash: "#/settings/data-privacy" });
    expect(await screen.findByText("City names")).toBeTruthy();
    expect(screen.getByText("Not sent")).toBeTruthy();
  });

  it("remote, not allowed", async () => {
    renderApp(setup(withModel({ location: "remote", target: "api.x" })), { hash: "#/settings/data-privacy" });
    expect((await screen.findByRole("alert")).textContent).toBe(
      "This server is set to use a remote model, which is not allowed. Set MODEL_ALLOW_REMOTE on the server to allow it.",
    );
    expect(screen.getByText(/a remote service at api\.x\./)).toBeTruthy();
  });

  it("remote, allowed: the intro says it, with no warning and no Notice", async () => {
    renderApp(setup(withModel({ location: "remote", target: "api.anthropic.com", allowRemote: true, provider: "anthropic", model: "claude-sonnet-5-5" })), { hash: "#/settings/data-privacy" });
    expect(await screen.findByText("Claude Sonnet 5.5 by Anthropic, a remote service at api.anthropic.com. Everything marked Sent goes there.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("without a target (a viewer or an editor) the intro names no place", async () => {
    const remote = { ...withModel({ location: "remote", allowRemote: true, provider: "anthropic", model: "claude-sonnet-5-5" }) };
    delete (remote.model as { target?: string }).target;
    renderApp(setup(remote), { hash: "#/settings/data-privacy" });
    expect(await screen.findByText("Claude Sonnet 5.5 by Anthropic, a remote service. Everything marked Sent goes there.")).toBeTruthy();
  });

  it("the Hidden columns row reads 1 column for one entry", async () => {
    renderApp(setup({ ...SET, redactColumns: ["email"], redactColumnsCount: 1 }), { hash: "#/settings/data-privacy" });
    expect(await screen.findByText("1 column")).toBeTruthy();
  });

  it("load fails", async () => {
    const api = fakeApi();
    api.on("GET", P, { status: 500 });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    expect((await screen.findByRole("alert")).textContent).toBe("The settings could not be loaded.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(api.callsTo("GET", P)).toHaveLength(2));
  });
});

const sw = (name: string) => screen.getByRole("switch", { name }) as HTMLInputElement;
const SAMPLES = "Sample values";
const CATEGORY = "Category values";
const QUALITY = "Row counts and data checks";
const NOT_SAVED = "The setting was not saved and is unchanged. Use the switch to try again.";
const on = (extra: object = {}) => ({ ...withModel({ categories: { schema: true, request: true, samples: true, categoryValues: true, qualitySignals: true }, ...extra }), includeSamples: true });
const REMOTE = { location: "remote", target: "api.example.test", allowRemote: true };

describe("the privacy switches apply at once", () => {
  it("are switches with their help text, in the state saved", async () => {
    renderApp(setup(), { hash: "#/settings/data-privacy" });
    await screen.findByRole("switch", { name: SAMPLES });
    expect(sw(SAMPLES).checked).toBe(false);
    expect(sw(CATEGORY).checked).toBe(true);
    expect(sw(SAMPLES).getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Save settings" })).toBeNull();
  });

  it("a toggle sends the new value with the saved others and shows no Settings saved", async () => {
    const api = setup({ ...SET, redactColumns: ["email"], redactColumnsCount: 1 });
    api.on("PUT", P, { body: { ...on({}), redactColumns: ["email"], redactColumnsCount: 1 } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: true, categoryValues: true, qualitySignals: true });
    await waitFor(() => expect(sw(SAMPLES).checked).toBe(true));
    expect(screen.queryByText("Settings saved.")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("1 column")).toBeTruthy();
    expect(document.activeElement).toBe(sw(SAMPLES));
  });

  it("a click on the row, not on the switch, toggles it", async () => {
    const api = setup();
    api.on("PUT", P, { body: on() });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await screen.findByRole("switch", { name: SAMPLES });
    await user.click(screen.getByText(/^Up to 5 example values per column/));
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toMatchObject({ includeSamples: true });
  });

  it("turns category values off", async () => {
    const api = setup();
    api.on("PUT", P, { body: { ...withModel({ categories: { schema: true, request: true, samples: false, categoryValues: false, qualitySignals: true } }), categoryValues: false } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: CATEGORY }));
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, categoryValues: false, qualitySignals: true });
    await waitFor(() => expect(sw(CATEGORY).checked).toBe(false));
  });

  it("turns row counts and data checks off at once, with no dialog", async () => {
    const api = setup();
    api.on("PUT", P, { body: { ...withModel({ categories: { schema: true, request: true, samples: false, categoryValues: true, qualitySignals: false } }), qualitySignals: false } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await screen.findByRole("switch", { name: QUALITY });
    expect(screen.getAllByText(/^How many rows each table has, whether an id column repeats/).length).toBeGreaterThan(0);
    await user.click(sw(QUALITY));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, categoryValues: true, qualitySignals: false });
    await waitFor(() => expect(sw(QUALITY).checked).toBe(false));
  });

  it("every PUT carries qualitySignals and never the list (the server keeps it)", async () => {
    const api = setup({ ...SET, qualitySignals: false, redactColumns: ["a"], redactColumnsCount: 1 });
    api.on("PUT", P, { body: { ...SET, qualitySignals: false, redactColumns: ["a"], redactColumnsCount: 1, includeSamples: true } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: true, categoryValues: true, qualitySignals: false });
  });

  it("goes back on a failure, the row says so in place of its help, and focus stays on the switch", async () => {
    const api = setup();
    api.on("PUT", P, { status: 500, body: {} });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(NOT_SAVED);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByText(/^Up to 5 example values per column/)).toBeNull();
    expect(sw(SAMPLES).checked).toBe(false);
    expect(screen.queryByText("Settings saved.")).toBeNull();
    expect(document.activeElement).toBe(sw(SAMPLES));
  });

  it("the line goes away while the retry runs", async () => {
    const api = setup();
    api.on("PUT", P, { status: 500, body: {} });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    await screen.findByRole("alert");
    let answer: (a: { body: unknown }) => void = () => {};
    api.on("PUT", P, () => new Promise((r) => (answer = r)));
    await user.click(sw(SAMPLES));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    answer({ body: on() });
    await waitFor(() => expect(sw(SAMPLES).checked).toBe(true));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says a 400 without 'try again'", async () => {
    const api = setup();
    api.on("PUT", P, { status: 400, body: { error: "invalid_request" } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: CATEGORY }));
    expect((await screen.findByRole("alert")).textContent).toBe("The setting was not saved and is unchanged.");
    expect(sw(CATEGORY).checked).toBe(true);
  });

  it("shows the new state during the save and ignores a toggle made meanwhile", async () => {
    const api = setup();
    let answer: (a: { body: unknown }) => void = () => {};
    api.on("PUT", P, () => new Promise((r) => (answer = r)));
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    expect(sw(SAMPLES).checked).toBe(true);
    await user.click(sw(SAMPLES));
    await user.click(sw(CATEGORY));
    await waitFor(() => expect(api.callsTo("PUT", P)).toHaveLength(1));
    expect(sw(SAMPLES).checked).toBe(true);
    expect(sw(CATEGORY).checked).toBe(true);
    answer({ body: on() });
    await waitFor(() => expect(sw(SAMPLES).checked).toBe(true));
    await waitFor(() => expect(api.callsTo("PUT", P)).toHaveLength(1));
  });
});

describe("hidden columns are read-only in Data & privacy", () => {
  it("an admin has no textarea and no Save hidden columns", async () => {
    renderApp(setup({ ...SET, redactColumns: ["email", "leads.name"], redactColumnsCount: 2 }), { hash: "#/settings/data-privacy" });
    expect(await screen.findByText("2 columns")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Save hidden columns" })).toBeNull();
  });
});

describe("turning a switch on with a remote model asks first", () => {
  const remote = () => setup(withModel(REMOTE));

  it("off applies at once, with no dialog", async () => {
    const api = setup({ ...withModel(REMOTE), includeSamples: true });
    api.on("PUT", P, { body: { ...withModel(REMOTE), includeSamples: false } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    await waitFor(() => expect(api.callsTo("PUT", P)).toHaveLength(1));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, categoryValues: true, qualitySignals: true });
  });

  it("on with a local model applies at once, with no dialog", async () => {
    const api = setup();
    api.on("PUT", P, { body: on() });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await waitFor(() => expect(api.callsTo("PUT", P)).toHaveLength(1));
    await waitFor(() => expect(api.callsTo("PUT", P)).toHaveLength(1));
  });

  it("on with a remote model: the dialog opens with focus on Cancel and nothing is sent; Turn on saves", async () => {
    const api = remote();
    api.on("PUT", P, { body: on(REMOTE) });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    const dialog = screen.getByRole("alertdialog", { name: "Send sample values to api.example.test?" });
    expect(within(dialog).getByText("Sample values will be sent to api.example.test.")).toBeTruthy();
    expect(dialog.getAttribute("aria-describedby")).toBe(within(dialog).getByText("Sample values will be sent to api.example.test.").id);
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" }));
    expect([...dialog.querySelectorAll(".pl-dialog__footer button")].map((b) => b.textContent)).toEqual(["Cancel", "Turn on"]);
    expect(within(dialog).getByRole("button", { name: "Turn on" }).className).toContain("pl-button--primary");
    expect(api.callsTo("PUT", P)).toHaveLength(0);
    expect(sw(SAMPLES).checked).toBe(false);
    // a second toggle while the dialog is open is ignored
    await user.click(sw(CATEGORY));
    expect(api.callsTo("PUT", P)).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Turn on" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(sw(SAMPLES).checked).toBe(true);
    await waitFor(() => expect(api.callsTo("PUT", P)).toHaveLength(1));
    await waitFor(() => expect(api.callsTo("PUT", P)).toHaveLength(1));
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: true, categoryValues: true, qualitySignals: true });
    expect(document.activeElement).toBe(sw(SAMPLES));
  });

  it.each([
    ["Cancel", async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "Cancel" }))],
    ["Escape", async (user: ReturnType<typeof userEvent.setup>) => user.keyboard("{Escape}")],
    [
      "the scrim",
      async (user: ReturnType<typeof userEvent.setup>) => {
        const scrim = screen.getByRole("alertdialog").parentElement as HTMLElement;
        await user.pointer([{ keys: "[MouseLeft>]", target: scrim }, { keys: "[/MouseLeft]", target: scrim }]);
      },
    ],
  ])("%s leaves the switch off, sends nothing and returns focus to the switch", async (_name, close) => {
    const api = remote();
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    await close(user);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(sw(SAMPLES).checked).toBe(false);
    expect(api.callsTo("PUT", P)).toHaveLength(0);
    expect(document.activeElement).toBe(sw(SAMPLES));
    expect(screen.queryByText("Settings saved.")).toBeNull();
  });

  it("a press inside the dialog that ends on the scrim does not close it", async () => {
    const { user } = renderApp(remote(), { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    const dialog = screen.getByRole("alertdialog");
    await user.pointer([{ keys: "[MouseLeft>]", target: dialog }, { keys: "[/MouseLeft]", target: dialog.parentElement as HTMLElement }]);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("asks about category values in its own words", async () => {
    const api = setup({ ...withModel(REMOTE), categoryValues: false });
    api.on("PUT", P, { body: withModel(REMOTE) });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: CATEGORY }));
    const dialog = screen.getByRole("alertdialog", { name: "Send category values to api.example.test?" });
    expect(within(dialog).getByText("Category values will be sent to api.example.test.")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Turn on" }));
    await waitFor(() => expect(api.callsTo("PUT", P)).toHaveLength(1));
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, categoryValues: true, qualitySignals: true });
  });

  it("asks before sending row counts and data checks to a remote model", async () => {
    const api = setup({ ...withModel({ ...REMOTE, categories: { schema: true, request: true, samples: false, categoryValues: true, qualitySignals: false } }), qualitySignals: false });
    api.on("PUT", P, { body: withModel(REMOTE) });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: QUALITY }));
    const dialog = screen.getByRole("alertdialog", { name: "Send row counts and data checks to api.example.test?" });
    expect(within(dialog).getByText("Row counts and data checks will be sent to api.example.test.")).toBeTruthy();
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(api.callsTo("PUT", P)).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Turn on" }));
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, categoryValues: true, qualitySignals: true });
  });

  it("a failed save after confirming puts the switch back and shows the alert", async () => {
    const api = remote();
    api.on("PUT", P, { status: 500, body: {} });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    await user.click(screen.getByRole("button", { name: "Turn on" }));
    expect((await screen.findByRole("alert")).textContent).toBe(NOT_SAVED);
    expect(sw(SAMPLES).checked).toBe(false);
  });
});

describe("tabs and the General tab", () => {
  it("draws no visible title: the h1 is hidden and the tabs are in the list-page tab bar", async () => {
    const { container } = renderApp(setup(), { hash: "#/settings/general" });
    const h1 = await screen.findByRole("heading", { level: 1, name: "Settings" });
    expect(h1.className).toContain("pl-sr");
    expect(container.querySelector(".screen--list.screen--tabbed")).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "General" })).toBeNull();
  });

  it("has General settings, Data & privacy and (for an admin) Access tokens, Webhooks and Activity; the hash carries the tab", async () => {
    const api = setup();
    api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: "admin", label: "Ada" } } });
    api.on("GET", "/api/v1/tokens", { body: { tokens: [] } });
    const { user } = renderApp(api, { hash: "#/settings" });
    // the old address is replaced by the new one
    await waitFor(() => expect(window.location.hash).toBe("#/settings/general"));
    expect((await screen.findAllByText("Theme")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("heading", { name: "Model" })).toBeNull();
    expect(screen.queryByText("llama3.1:8b · Ollama")).toBeNull();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["General settings", "Data & privacy", "Access tokens", "Webhooks", "Activity"]);
    expect(tabs.filter((t) => t.getAttribute("tabindex") === "0")).toHaveLength(1);
    await user.click(screen.getByRole("tab", { name: "Data & privacy" }));
    expect(window.location.hash).toBe("#/settings/data-privacy");
    expect(await screen.findByRole("switch", { name: SAMPLES })).toBeTruthy();
    // arrows move between tabs
    await user.keyboard("{ArrowRight}");
    expect(window.location.hash).toBe("#/settings/access-tokens");
    expect(await screen.findByText("No access tokens yet")).toBeTruthy();
  });

  it("an unknown tab is not found", async () => {
    renderApp(setup(), { hash: "#/settings/nope" });
    expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeTruthy();
  });

  it("General offers System, Light and Dark; Light and Dark are stored, System clears the choice", async () => {
    const { user } = renderApp(setup(), { hash: "#/settings/general" });
    const radio = (name: string) => screen.getByRole("radio", { name });
    await screen.findByRole("radio", { name: "System" });
    expect(radio("System").getAttribute("aria-checked")).toBe("true");
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    await user.click(radio("Dark"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem("paneloom.theme")).toBe("dark");
    await user.click(radio("Light"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    await user.click(radio("System"));
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    expect(window.localStorage.getItem("paneloom.theme")).toBeNull();
  });
});

describe("Data & privacy by role (settings-redact-role)", () => {
  const as = (role: string, body: unknown) => {
    const api = setup(body);
    api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role, label: "Pat" } } });
    return api;
  };
  const BELOW = { ...SET, redactColumns: undefined }; // the answer below admin has no key (dropped in JSON)

  const BELOW_N = { ...BELOW, redactColumnsCount: 1, categoryValues: true };

  for (const role of ["viewer", "editor"])
    it(`a ${role} sees "What goes to the model" with Sent and Not sent, the note and the count only`, async () => {
      renderApp(as(role, BELOW_N), { hash: "#/settings/data-privacy" });
      expect(await screen.findByRole("heading", { name: "What goes to the model" })).toBeTruthy();
      expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["What goes to the model"]);
      expect(screen.getByText("Not sent")).toBeTruthy();
      expect(screen.getAllByText("Sent")).toHaveLength(2);
      expect(screen.getByText("Only an admin can change what is sent.")).toBeTruthy();
      expect(screen.getByText("1 column")).toBeTruthy();
      expect(screen.queryByRole("switch")).toBeNull();
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(screen.queryByRole("button", { name: "Save hidden columns" })).toBeNull();
    });

  it("an admin sees the switches and the same Hidden columns row", async () => {
    renderApp(as("admin", { ...SET, redactColumns: ["email", "leads.name"], redactColumnsCount: 2 }), { hash: "#/settings/data-privacy" });
    expect(await screen.findByText("2 columns")).toBeTruthy();
    expect(screen.getAllByRole("switch")).toHaveLength(3);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByText("Only an admin can change what is sent.")).toBeNull();
  });
});

describe("the sign-out switch (rp-logout-setting)", () => {
  const ROW = "Sign out at Acme too";
  const open = (body: object) => {
    const api = setup(body);
    api.on("GET", "/auth/config", { body: { mode: "oidc", providerName: "Acme" } });
    return api;
  };

  it("an admin sees it off, and turning it on sends rpLogout", async () => {
    const api = open({ ...SET, rpLogout: false, rpLogoutAvailable: true });
    api.on("PUT", P, { body: { ...SET, rpLogout: true, rpLogoutAvailable: true } });
    const { user } = renderApp(api, { hash: "#/settings/general" });
    const sw = await screen.findByRole("switch", { name: ROW });
    expect((sw as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText("Signing out of Paneloom also signs you out at your identity provider.")).toBeTruthy();
    expect(screen.queryByText(/does not support this/)).toBeNull();
    await user.click(sw);
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, categoryValues: true, qualitySignals: true, rpLogout: true });
  });

  it("shows the note when the provider cannot do it", async () => {
    renderApp(open({ ...SET, rpLogout: false, rpLogoutAvailable: false }), { hash: "#/settings/general" });
    expect(await screen.findByText("Your provider does not support this. Signing out ends the Paneloom session only.")).toBeTruthy();
  });

  it("no row without the keys (an editor, or token mode)", async () => {
    renderApp(open(SET), { hash: "#/settings/general" });
    expect((await screen.findAllByText("Theme")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("a privacy switch and then the sign-out switch: the second PUT keeps the first change", async () => {
    const api = open({ ...SET, rpLogout: false, rpLogoutAvailable: true });
    api.on("PUT", P, { body: { ...SET, categoryValues: false, rpLogout: false, rpLogoutAvailable: true } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: "Category values" }));
    await api.waitForCalls("PUT", P, 1);
    await user.click(await screen.findByRole("tab", { name: "General settings" }));
    api.on("PUT", P, { body: { ...SET, categoryValues: false, rpLogout: true, rpLogoutAvailable: true } });
    await user.click(await screen.findByRole("switch", { name: ROW }));
    expect((await api.waitForCalls("PUT", P, 2))[1]?.body).toEqual({ includeSamples: false, categoryValues: false, qualitySignals: true, rpLogout: true });
  });
});
