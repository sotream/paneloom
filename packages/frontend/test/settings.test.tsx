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
    renderApp(setup(), { hash: "#/settings" });
    for (const t of [
      "Model: ollama llama3.1:8b",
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
    renderApp(setup(withModel({ location: "remote", target: "api.x" })), { hash: "#/settings" });
    expect((await screen.findByRole("alert")).textContent).toBe(
      "This server is set to use a remote model, which is not allowed. Set MODEL_ALLOW_REMOTE on the server to allow it.",
    );
    expect(screen.getByText("Location: A remote service (api.x)")).toBeTruthy();
  });

  it("remote, allowed", async () => {
    renderApp(setup(withModel({ location: "remote", target: "api.x", allowRemote: true })), { hash: "#/settings" });
    expect(await screen.findByText("Your request and schema are sent to api.x.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("load fails", async () => {
    const api = fakeApi();
    api.on("GET", P, { status: 500 });
    const { user } = renderApp(api, { hash: "#/settings" });
    expect((await screen.findByRole("alert")).textContent).toBe("The settings could not be loaded.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(api.callsTo("GET", P)).toHaveLength(2));
  });
});

describe("sample values and hidden columns", () => {
  it("saves", async () => {
    const api = setup();
    api.on("PUT", P, { body: { ...withModel({ categories: { schema: true, request: true, samples: true, categoryValues: true } }), includeSamples: true } });
    const { user } = renderApp(api, { hash: "#/settings" });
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
    const { user } = renderApp(api, { hash: "#/settings" });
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
    const { user } = renderApp(api, { hash: "#/settings" });
    await user.click(await screen.findByLabelText("Columns to hide"));
    await user.paste("a".repeat(129));
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect(screen.getByText("Use up to 100 lines of 1 to 128 characters.")).toBeTruthy();
    expect(api.callsTo("PUT", P)).toHaveLength(0);
  });

  it("failure keeps the form", async () => {
    const api = setup();
    api.on("PUT", P, { status: 400, body: { error: "invalid_request" } });
    const { user } = renderApp(api, { hash: "#/settings" });
    await user.type(await screen.findByLabelText("Columns to hide"), "email");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Some settings are not valid.");
    expect((screen.getByLabelText("Columns to hide") as HTMLTextAreaElement).value).toBe("email");
  });
});
