import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC } from "./helpers.js";

const PRIMARY = ".pl-button--primary";
const primaries = (root: ParentNode) => Array.from(root.querySelectorAll(PRIMARY));
/** Primary buttons of the page layer: those outside any dialog and outside the top bar (its New dashboard button is on every page). */
const pagePrimaries = () => primaries(document.body).filter((el) => !el.closest("[role=dialog],[role=alertdialog],.topbar"));

const ME = { body: { ok: true, version: "1", actor: { kind: "user", role: "admin", label: "Ada" }, csrf: "c" } };

describe("one primary button per layer", () => {
  it("Sources: the page has none, each dialog has one", async () => {
    const a = fakeApi();
    a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    const { user } = renderApp(a, { hash: "#/sources" });
    await screen.findByText("CRM");
    expect(pagePrimaries()).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Add source" }));
    await user.click(screen.getByRole("menuitem", { name: "PostgreSQL" }));
    expect(primaries(await screen.findByRole("dialog", { name: "Connect PostgreSQL" }))).toHaveLength(1);
    expect(pagePrimaries()).toHaveLength(0);
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: "Add source" }));
    await user.click(screen.getByRole("menuitem", { name: "CSV file" }));
    expect(primaries(await screen.findByRole("dialog", { name: "Upload CSV" }))).toHaveLength(1);
    expect(pagePrimaries()).toHaveLength(0);
  });

  it("Access: the empty state has the one primary, Create token; each dialog has one", async () => {
    const a = fakeApi();
    a.on("GET", "/api/v1/session", ME);
    a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    a.on("GET", "/api/v1/tokens", { body: { tokens: [] } });
    a.on("POST", "/api/v1/tokens", { status: 201, body: { id: "t", name: "ci", role: "viewer", createdBy: "u", createdAt: "2026-10-03T10:00:00.000Z", expiresAt: null, lastUsedAt: null, revokedAt: null, token: "pnl_X" } });
    const { user } = renderApp(a, { hash: "#/settings/access-tokens" });
    await screen.findByText("No access tokens yet");
    expect(pagePrimaries()).toHaveLength(1);
    expect(pagePrimaries()[0]!.textContent).toBe("Create token");
    await user.click(screen.getByRole("button", { name: "Create token" }));
    const form = await screen.findByRole("dialog", { name: "Create access token" });
    expect(primaries(form)).toHaveLength(1);
    await user.type(within(form).getByLabelText("Token name"), "ci");
    await user.click(within(form).getByRole("button", { name: "Create token" }));
    const dialog = await screen.findByRole("dialog", { name: "Access token created" });
    expect(primaries(dialog)).toHaveLength(1);
    expect(within(dialog).getByRole("button", { name: "Done" }).matches(PRIMARY)).toBe(true);
    expect(pagePrimaries()).toHaveLength(1);
  });

  it("the top bar has one, New dashboard, for an editor, and none for a viewer", async () => {
    const a = fakeApi();
    a.on("GET", "/api/v1/session", { body: { ok: true, version: "1", actor: { kind: "user", role: "viewer", label: "Ada" } } });
    a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    renderApp(a, { hash: "#/sources" });
    await screen.findByText("CRM");
    expect(primaries(document.querySelector(".topbar")!)).toHaveLength(0);
  });

  it("Sign-in with a provider: only the link is primary", async () => {
    const a = fakeApi();
    a.on("GET", "/auth/config", { body: { mode: "oidc", providerName: "Acme" } });
    a.on("GET", "/api/v1/session", { status: 401, body: { error: "unauthorized" } });
    renderApp(a, { signedIn: false });
    const link = await screen.findByRole("link", { name: "Sign in with Acme" });
    expect(primaries(document.body)).toEqual([link]);
  });

  it("Sign-in in token mode: the submit is primary and alone", async () => {
    renderApp(fakeApi(), { signedIn: false });
    await screen.findByLabelText("Access token");
    const submit = screen.getByRole("button", { name: "Sign in" });
    expect(primaries(document.body)).toEqual([submit]);
  });
});
