import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp } from "./helpers.js";

/* Black-box tests of settings-screen "The sign-out switch" (rp-logout-setting, #534), from the delta spec only. Tests that need the implementation are it.fails. */
const P = "/api/v1/settings";
const LABEL = "Sign out at Acme too";
const HELP = "Signing out of Paneloom also signs you out at your identity provider.";
const NOTE = "Your provider does not support this. Signing out ends the Paneloom session only.";
const base = {
  includeSamples: false,
  categoryValues: true,
  qualitySignals: true,
  redactColumnsCount: 0,
  model: { provider: "ollama", location: "local", target: "127.0.0.1:11434", categories: { schema: true, request: true, samples: false, categoryValues: true, qualitySignals: true }, allowRemote: false, model: "m" },
};
const help = (el: HTMLElement) => (el.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
const at = { hash: "#/settings/general" };
const setup = (o: { mode?: "oidc" | "token"; role?: string; rp?: { rpLogout: boolean; rpLogoutAvailable: boolean } }) => {
  const api = fakeApi();
  api.on("GET", "/auth/config", { body: o.mode === "token" ? { mode: "token" } : { mode: "oidc", providerName: "Acme" } });
  api.on("GET", "/api/v1/session", { body: { version: "1", actor: { kind: "user", role: o.role ?? "admin", label: "Pat" } } });
  api.on("GET", P, { body: { ...base, ...(o.role && o.role !== "admin" ? {} : { redactColumns: [] }), ...(o.rp ?? {}) } });
  return api;
};
const open = async (api: ReturnType<typeof fakeApi>) => {
  const r = renderApp(api, at);
  await screen.findAllByText("Theme");
  return r;
};

describe("the sign-out switch in General (oidc, admin)", () => {
  it.fails("shows the row with the provider name, off, with its help in the description and no note when supported", async () => {
    await open(setup({ rp: { rpLogout: false, rpLogoutAvailable: true } }));
    const sw = (await screen.findByRole("switch", { name: LABEL })) as HTMLInputElement;
    expect(sw.checked).toBe(false);
    expect(help(sw)).toContain(HELP);
    expect(screen.queryByText(NOTE)).toBeNull();
  });
  it.fails("shows on when the setting is on", async () => {
    await open(setup({ rp: { rpLogout: true, rpLogoutAvailable: true } }));
    expect(((await screen.findByRole("switch", { name: LABEL })) as HTMLInputElement).checked).toBe(true);
  });
  it.fails("turning it on at once calls PUT /api/v1/settings with rpLogout true, with no dialog", async () => {
    const api = setup({ rp: { rpLogout: false, rpLogoutAvailable: true } });
    api.on("PUT", P, { body: { ...base, redactColumns: [], rpLogout: true, rpLogoutAvailable: true } });
    const { user } = await open(api);
    await user.click(await screen.findByRole("switch", { name: LABEL }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect((await api.waitForCalls("PUT", P, 1))[0]?.body).toMatchObject({ rpLogout: true });
    await waitFor(() => expect((screen.getByRole("switch", { name: LABEL }) as HTMLInputElement).checked).toBe(true));
  });
  it.fails("when the provider does not support it the note shows, and the switch is still there", async () => {
    await open(setup({ rp: { rpLogout: false, rpLogoutAvailable: false } }));
    expect(await screen.findByRole("switch", { name: LABEL })).toBeTruthy();
    expect(screen.getByText(NOTE)).toBeTruthy();
  });
});

describe("who does not see the row", () => {
  it("an editor", async () => {
    await open(setup({ role: "editor" }));
    expect(screen.queryByRole("switch", { name: LABEL })).toBeNull();
    expect(screen.queryByText(HELP)).toBeNull();
    expect(screen.queryByText(NOTE)).toBeNull();
  });
  it("a viewer", async () => {
    await open(setup({ role: "viewer" }));
    expect(screen.queryByRole("switch", { name: LABEL })).toBeNull();
  });
  it("token mode, admin", async () => {
    await open(setup({ mode: "token" }));
    expect(screen.queryByRole("switch", { name: /Sign out at/ })).toBeNull();
    expect(screen.queryByText(HELP)).toBeNull();
  });
});
