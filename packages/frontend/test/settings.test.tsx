import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp } from "./helpers.js";

const SET = {
  includeSamples: false,
  redactColumns: [] as string[],
  categoryValues: true,
  model: {
    provider: "ollama",
    location: "local",
    target: "127.0.0.1:11434",
    categories: { schema: true, request: true, samples: false, categoryValues: true },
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

describe("sample values and hidden columns", () => {
  it("saves", async () => {
    const api = setup();
    api.on("PUT", P, { body: { ...withModel({ categories: { schema: true, request: true, samples: true, categoryValues: true } }), includeSamples: true } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByLabelText("Send sample values to the model"));
    await user.type(screen.getByLabelText("Columns to hide"), "email{Enter}leads.name{Enter}");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect(await screen.findByText("Settings saved.")).toBeTruthy();
    expect(api.callsTo("PUT", P)[0]?.body).toEqual({ includeSamples: true, redactColumns: ["email", "leads.name"], categoryValues: true });
    expect(screen.getByText("Sample values: sent")).toBeTruthy();
  });

  it("an admin turns category values off with the switch, and the line follows", async () => {
    const api = setup();
    api.on("PUT", P, { body: { ...withModel({ categories: { schema: true, request: true, samples: false, categoryValues: false } }), categoryValues: false } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    const box = (await screen.findByLabelText("Send category values")) as HTMLInputElement;
    expect(box.checked).toBe(true);
    await user.click(box);
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect(await screen.findByText("Settings saved.")).toBeTruthy();
    expect(api.callsTo("PUT", P)[0]?.body).toEqual({ includeSamples: false, redactColumns: [], categoryValues: false });
    expect(screen.getByText("Category values: not sent")).toBeTruthy();
  });

  it("validates", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.click(await screen.findByLabelText("Columns to hide"));
    await user.paste("a".repeat(129));
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect(screen.getByText("Use up to 100 lines of 1 to 128 characters.")).toBeTruthy();
    expect(api.callsTo("PUT", P)).toHaveLength(0);
  });

  it("failure keeps the form", async () => {
    const api = setup();
    api.on("PUT", P, { status: 400, body: { error: "invalid_request" } });
    const { user } = renderApp(api, { hash: "#/settings/data-privacy" });
    await user.type(await screen.findByLabelText("Columns to hide"), "email");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Some settings are not valid.");
    expect((screen.getByLabelText("Columns to hide") as HTMLTextAreaElement).value).toBe("email");
  });
});

describe("tabs and the General tab", () => {
  it("has General, Data & privacy and (for an admin) Access tokens; the hash carries the tab", async () => {
    const api = setup();
    api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: "admin", label: "Ada" } } });
    api.on("GET", "/api/v1/tokens", { body: { tokens: [] } });
    const { user } = renderApp(api, { hash: "#/settings" });
    // the old address is replaced by the new one
    await waitFor(() => expect(window.location.hash).toBe("#/settings/general"));
    expect(await screen.findByText("Model: ollama llama3.1:8b")).toBeTruthy();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["General", "Data & privacy", "Access tokens"]);
    expect(tabs.filter((t) => t.getAttribute("tabindex") === "0")).toHaveLength(1);
    await user.click(screen.getByRole("tab", { name: "Data & privacy" }));
    expect(window.location.hash).toBe("#/settings/data-privacy");
    expect(await screen.findByText("Sample values: not sent")).toBeTruthy();
    // arrows move between tabs
    await user.keyboard("{ArrowRight}");
    expect(window.location.hash).toBe("#/settings/access-tokens");
    expect(await screen.findByText("No API tokens yet.")).toBeTruthy();
  });

  it("an unknown tab is not found", async () => {
    renderApp(setup(), { hash: "#/settings/nope" });
    expect(screen.getByRole("heading", { name: "Page not found" })).toBeTruthy();
  });

  it("General offers System, Light and Dark; Light and Dark are stored, System clears the choice", async () => {
    const { user } = renderApp(setup(), { hash: "#/settings/general" });
    const radio = (name: string) => screen.getByRole("radio", { name }) as HTMLInputElement;
    expect(radio("System").checked).toBe(true);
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
