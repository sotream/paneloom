import { screen, waitFor, within } from "@testing-library/react";
import type { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp } from "./helpers.js";

const SET = {
  includeSamples: false,
  redactColumns: [] as string[],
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

describe("where data goes", () => {
  it("local", async () => {
    renderApp(setup(), { hash: "#/settings/data-privacy" });
    for (const t of [
      "Location: This machine (127.0.0.1:11434)",
      "Your request text: sent",
      "Table and column names: sent",
      "Sample values: not sent",
      "Category values: sent",
      "Query results are never sent to the model.",
    ])
      expect(await screen.findByText(t)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect((await screen.findAllByText("The distinct values of columns that hold at most 20 short values, such as a status. Never from hidden columns or columns that look personal.")).length).toBeGreaterThanOrEqual(1);
  });

  it("remote, not allowed", async () => {
    renderApp(setup(withModel({ location: "remote", target: "api.x" })), { hash: "#/settings/data-privacy" });
    expect((await screen.findByRole("alert")).textContent).toBe(
      "This server is set to use a remote model, which is not allowed. Set MODEL_ALLOW_REMOTE on the server to allow it.",
    );
    expect(screen.getByText("Location: A remote service (api.x)")).toBeTruthy();
  });

  it("remote, allowed", async () => {
    renderApp(setup(withModel({ location: "remote", target: "api.x", allowRemote: true })), { hash: "#/settings/data-privacy" });
    expect(await screen.findByText("Your request and schema are sent to api.x.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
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
const SAMPLES = "Send sample values to the model";
const CATEGORY = "Send category values";
const QUALITY = "Send row counts and data checks";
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

  it("a toggle sends the new value with the saved others, shows the status and the lines follow", async () => {
    const api = setup({ ...SET, redactColumns: ["email"] });
    api.on("PUT", P, { body: on({}) });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    expect(await screen.findByText("Settings saved.")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Settings saved.");
    await waitFor(() => expect(api.callsTo("PUT", P)).toHaveLength(1));
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: true, redactColumns: ["email"], categoryValues: true, qualitySignals: true });
    expect(sw(SAMPLES).checked).toBe(true);
    expect(screen.getByText("Sample values: sent")).toBeTruthy();
    expect(document.activeElement).toBe(sw(SAMPLES));
  });

  it("turns category values off, and the line follows", async () => {
    const api = setup();
    api.on("PUT", P, { body: { ...withModel({ categories: { schema: true, request: true, samples: false, categoryValues: false, qualitySignals: true } }), categoryValues: false } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: CATEGORY }));
    expect(await screen.findByText("Settings saved.")).toBeTruthy();
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, redactColumns: [], categoryValues: false, qualitySignals: true });
    expect(sw(CATEGORY).checked).toBe(false);
    expect(screen.getByText("Category values: not sent")).toBeTruthy();
  });

  it("turns row counts and data checks off at once, and the line follows", async () => {
    const api = setup();
    api.on("PUT", P, { body: { ...withModel({ categories: { schema: true, request: true, samples: false, categoryValues: true, qualitySignals: false } }), qualitySignals: false } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    expect(await screen.findByText("Row counts and data checks: sent")).toBeTruthy();
    expect(screen.getAllByText(/^How many rows each table has, whether an id column repeats/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("switch", { name: QUALITY }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(await screen.findByText("Settings saved.")).toBeTruthy();
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, redactColumns: [], categoryValues: true, qualitySignals: false });
    expect(sw(QUALITY).checked).toBe(false);
    expect(screen.getByText("Row counts and data checks: not sent")).toBeTruthy();
  });

  it("every PUT carries qualitySignals, also Save hidden columns", async () => {
    const api = setup({ ...SET, qualitySignals: false, redactColumns: ["a"] });
    api.on("PUT", P, { body: { ...SET, qualitySignals: false, redactColumns: ["a", "b"] } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    expect(await screen.findByText("Row counts and data checks: sent")).toBeTruthy(); // the line follows model.categories, not the switch
    await user.type(await screen.findByLabelText("Columns to hide"), "{Enter}b");
    await user.click(screen.getByRole("button", { name: "Save hidden columns" }));
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, redactColumns: ["a", "b"], categoryValues: true, qualitySignals: false });
  });

  it("does not send the text typed in Columns to hide", async () => {
    const api = setup({ ...SET, redactColumns: ["email"] });
    api.on("PUT", P, { body: on() });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.type(await screen.findByLabelText("Columns to hide"), "{Enter}phone");
    await user.click(sw(SAMPLES));
    await screen.findByText("Settings saved.");
    expect(((await api.waitForCalls("PUT", P, 1))[0]?.body as { redactColumns: string[] }).redactColumns).toEqual(["email"]);
    expect((screen.getByLabelText("Columns to hide") as HTMLTextAreaElement).value).toBe("email\nphone");
  });

  it("goes back on a failure, says so, and keeps focus on the switch", async () => {
    const api = setup();
    api.on("PUT", P, { status: 500, body: {} });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    expect((await screen.findByRole("alert")).textContent).toBe("The setting was not saved. It is unchanged. Try again.");
    expect(sw(SAMPLES).checked).toBe(false);
    expect(screen.getByText("Sample values: not sent")).toBeTruthy();
    expect(screen.queryByText("Settings saved.")).toBeNull();
    expect(document.activeElement).toBe(sw(SAMPLES));
  });

  it("says that a 400 is not valid", async () => {
    const api = setup();
    api.on("PUT", P, { status: 400, body: { error: "invalid_request" } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: CATEGORY }));
    expect((await screen.findByRole("alert")).textContent).toBe("Some settings are not valid.");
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
    expect(sw(SAMPLES).disabled).toBe(false);
    answer({ body: on() });
    expect(await screen.findByText("Settings saved.")).toBeTruthy();
    await waitFor(() => expect(api.callsTo("PUT", P)).toHaveLength(1));
  });
});

describe("hidden columns have a form of their own", () => {
  it("saves with the saved switch values", async () => {
    const api = setup({ ...SET, includeSamples: true });
    api.on("PUT", P, { body: { ...on(), redactColumns: ["email", "leads.name"] } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.type(await screen.findByLabelText("Columns to hide"), "email{Enter}leads.name{Enter}");
    await user.click(screen.getByRole("button", { name: "Save hidden columns" }));
    expect(await screen.findByText("Settings saved.")).toBeTruthy();
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: true, redactColumns: ["email", "leads.name"], categoryValues: true, qualitySignals: true });
  });

  it("validates: the message, focus on the field and no call", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByLabelText("Columns to hide"));
    await user.paste("a".repeat(129));
    await user.click(screen.getByRole("button", { name: "Save hidden columns" }));
    expect(screen.getByText("Use up to 100 lines of 1 to 128 characters.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Columns to hide"));
    expect(api.callsTo("PUT", P)).toHaveLength(0);
  });

  it("keeps the form on a failure", async () => {
    const api = setup();
    api.on("PUT", P, { status: 400, body: { error: "invalid_request" } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.type(await screen.findByLabelText("Columns to hide"), "email");
    await user.click(screen.getByRole("button", { name: "Save hidden columns" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Some settings are not valid.");
    expect((screen.getByLabelText("Columns to hide") as HTMLTextAreaElement).value).toBe("email");
  });
});

describe("turning a switch on with a remote model asks first", () => {
  const remote = () => setup(withModel(REMOTE));

  it("off applies at once, with no dialog", async () => {
    const api = setup({ ...withModel(REMOTE), includeSamples: true });
    api.on("PUT", P, { body: { ...withModel(REMOTE), includeSamples: false } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    expect(await screen.findByText("Settings saved.")).toBeTruthy();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, redactColumns: [], categoryValues: true, qualitySignals: true });
  });

  it("on with a local model applies at once, with no dialog", async () => {
    const api = setup();
    api.on("PUT", P, { body: on() });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await screen.findByText("Settings saved.");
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
    expect(await screen.findByText("Settings saved.")).toBeTruthy();
    await waitFor(() => expect(api.callsTo("PUT", P)).toHaveLength(1));
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: true, redactColumns: [], categoryValues: true, qualitySignals: true });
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
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, redactColumns: [], categoryValues: true, qualitySignals: true });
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
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toEqual({ includeSamples: false, redactColumns: [], categoryValues: true, qualitySignals: true });
  });

  it("a failed save after confirming puts the switch back and shows the alert", async () => {
    const api = remote();
    api.on("PUT", P, { status: 500, body: {} });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByRole("switch", { name: SAMPLES }));
    await user.click(screen.getByRole("button", { name: "Turn on" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The setting was not saved. It is unchanged. Try again.");
    expect(sw(SAMPLES).checked).toBe(false);
    expect(screen.getByText("Sample values: not sent")).toBeTruthy();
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
    expect(await screen.findByText("llama3.1:8b · Ollama")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Data & privacy" }).getAttribute("href")).toBe("#/settings/data-privacy");
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["General settings", "Data & privacy", "Access tokens", "Webhooks", "Activity"]);
    expect(tabs.filter((t) => t.getAttribute("tabindex") === "0")).toHaveLength(1);
    await user.click(screen.getByRole("tab", { name: "Data & privacy" }));
    expect(window.location.hash).toBe("#/settings/data-privacy");
    expect(await screen.findByText("Sample values: not sent")).toBeTruthy();
    // arrows move between tabs
    await user.keyboard("{ArrowRight}");
    expect(window.location.hash).toBe("#/settings/access-tokens");
    expect(await screen.findByText("No access tokens yet")).toBeTruthy();
  });

  it("an unknown tab is not found", async () => {
    renderApp(setup(), { hash: "#/settings/nope" });
    expect(screen.getByRole("heading", { name: "Page not found" })).toBeTruthy();
  });

  it("General offers System, Light and Dark; Light and Dark are stored, System clears the choice", async () => {
    const { user } = renderApp(setup(), { hash: "#/settings/general" });
    const radio = (name: string) => screen.getByRole("radio", { name });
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

  for (const role of ["viewer", "editor"])
    it(`a ${role} sees only "Where your data goes": no hidden columns, no switches, no textarea`, async () => {
      renderApp(as(role, BELOW), { hash: "#/settings/data-privacy" });
      expect(await screen.findByRole("heading", { name: "Where your data goes" })).toBeTruthy();
      expect(screen.getByText("Sample values: not sent")).toBeTruthy();
      expect(screen.getByText("Category values: sent")).toBeTruthy();
      expect(screen.getByText("Row counts and data checks: sent")).toBeTruthy();
      expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Where your data goes"]);
      expect(screen.queryByText(/Hidden columns/)).toBeNull();
      expect(screen.queryByRole("switch")).toBeNull();
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(screen.queryByRole("button", { name: "Save hidden columns" })).toBeNull();
    });

  it("an admin still sees the switches and the hidden columns from the answer", async () => {
    renderApp(as("admin", { ...SET, redactColumns: ["email", "leads.name"] }), { hash: "#/settings/data-privacy" });
    expect(((await screen.findByRole("textbox", { name: "Columns to hide" })) as HTMLTextAreaElement).value).toBe("email\nleads.name");
    expect(screen.getAllByRole("switch")).toHaveLength(3);
  });
});
