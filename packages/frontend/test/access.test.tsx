import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC } from "./helpers.js";

const ME = (role: string, label = "Ada Lovelace", kind = "user") => ({ body: { ok: true, version: "1", actor: { kind, role, label }, csrf: "csrf-1" } });
const OIDC = { body: { mode: "oidc", providerName: "Acme" } };

function api(role: string, extra?: (a: ReturnType<typeof fakeApi>) => void) {
  const a = fakeApi();
  a.on("GET", "/api/v1/session", ME(role));
  a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  a.on("GET", "/api/v1/dashboards", { body: { dashboards: [{ id: "d1", sourceId: "s1", title: "CRM overview", version: 1, updatedAt: "2026-10-02T10:00:00.000Z" }] } });
  extra?.(a);
  return a;
}

describe("sign-in with an identity provider", () => {
  it("shows one button with the provider name when there is no session", async () => {
    const a = fakeApi();
    a.on("GET", "/auth/config", OIDC);
    a.on("GET", "/api/v1/session", { status: 401, body: { error: "unauthorized" } });
    renderApp(a, { signedIn: false });
    const link = await screen.findByRole("link", { name: "Sign in with Acme" });
    expect(link.getAttribute("href")).toBe("/auth/login");
    expect(screen.queryByLabelText("Access token")).toBeNull();
  });

  it("goes straight in when the cookie session is valid, and shows who is signed in", async () => {
    const a = fakeApi();
    a.on("GET", "/auth/config", OIDC);
    a.on("GET", "/api/v1/session", ME("editor"));
    a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    renderApp(a, { signedIn: false, hash: "#/dashboards" });
    expect(await screen.findByRole("heading", { name: "Dashboards" })).toBeTruthy();
    expect(screen.getByText("Ada Lovelace")).toBeTruthy();
    // a cookie session sends no token
    expect(a.callsTo("GET", "/api/v1/session")[0]?.headers["authorization"]).toBeUndefined();
  });

  it("sends the CSRF value on changes made with a cookie session, never a token", async () => {
    const a = api("editor", (x) => x.on("DELETE", "/api/v1/dashboards/d1", { status: 204 }));
    a.on("GET", "/auth/config", OIDC);
    const { user } = renderApp(a, { signedIn: false, hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Delete CRM overview" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(a.callsTo("DELETE", "/api/v1/dashboards/d1")).toHaveLength(1));
    const call = a.callsTo("DELETE", "/api/v1/dashboards/d1")[0]!;
    expect(call.headers["x-paneloom-csrf"]).toBe("csrf-1");
    expect(call.headers["authorization"]).toBeUndefined();
    expect(window.localStorage.length).toBe(0);
    expect(document.body.innerHTML).not.toContain("csrf-1");
  });

  it("keeps the token form in token mode", async () => {
    const a = fakeApi();
    a.on("GET", "/auth/config", { body: { mode: "token" } });
    renderApp(a, { signedIn: false });
    expect(await screen.findByLabelText("Access token")).toBeTruthy();
  });
});

describe("the role decides what is shown", () => {
  it("a viewer reads dashboards and sources and sees no way to build, delete, connect or change", async () => {
    const a = api("viewer");
    a.on("GET", "/api/v1/settings", { body: { includeSamples: false, redactColumns: ["email"], categoryValues: true, model: { provider: "ollama", location: "local", target: "x", categories: { schema: true, request: true, samples: false, categoryValues: true }, allowRemote: false, model: "m" } } });
    const { user } = renderApp(a, { hash: "#/dashboards" });
    expect(await screen.findByRole("link", { name: "CRM overview" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Delete/ })).toBeNull();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).queryByRole("link", { name: "Build" })).toBeNull();
    expect(within(nav).queryByRole("link", { name: "Access" })).toBeNull();
    await user.click(within(nav).getByRole("link", { name: "Sources" }));
    expect(await screen.findByRole("heading", { name: "Sources" })).toBeTruthy();
    await screen.findByText("CRM");
    for (const name of ["Connect PostgreSQL", "Upload CSV", "Delete CRM"]) expect(screen.queryByRole("button", { name })).toBeNull();
    await user.click(within(nav).getByRole("link", { name: "Settings" }));
    expect(await screen.findByText("Only an admin can change these.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save settings" })).toBeNull();
    // the state is shown, there is no switch
    expect(screen.getByText("Category values: sent")).toBeTruthy();
    expect(screen.getByText("Category values to the model: on")).toBeTruthy();
    expect(screen.queryByLabelText("Send category values")).toBeNull();
    expect(screen.getByText("Hidden columns: email")).toBeTruthy();
  });

  it("a viewer who opens Build is sent to the dashboards", async () => {
    renderApp(api("viewer"), { hash: "#/build" });
    expect(await screen.findByText(/Your role can view dashboards but not build them/)).toBeTruthy();
    expect(screen.queryByLabelText("Describe your dashboard")).toBeNull();
  });

  it("an editor builds and deletes dashboards but does not manage sources or settings", async () => {
    const a = api("editor");
    a.on("GET", "/api/v1/settings", { body: { includeSamples: false, redactColumns: [], categoryValues: true, model: { provider: "ollama", location: "local", target: "x", categories: { schema: true, request: true, samples: false, categoryValues: true }, allowRemote: false, model: "m" } } });
    const { user } = renderApp(a, { hash: "#/build" });
    expect(await screen.findByLabelText("Describe your dashboard")).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).queryByRole("link", { name: "Access" })).toBeNull();
    await user.click(within(nav).getByRole("link", { name: "Sources" }));
    await screen.findByText("CRM");
    expect(screen.queryByRole("button", { name: "Connect PostgreSQL" })).toBeNull();
    await user.click(within(nav).getByRole("link", { name: "Settings" }));
    expect(await screen.findByText("Only an admin can change these.")).toBeTruthy();
  });

  it("an admin sees everything, including Access", async () => {
    const { user } = renderApp(api("admin"), { hash: "#/sources" });
    expect(await screen.findByRole("button", { name: "Connect PostgreSQL" })).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Access" })).toBeTruthy();
    await user.click(within(nav).getByRole("link", { name: "Access" }));
    expect(await screen.findByRole("heading", { name: "Access" })).toBeTruthy();
  });

  it("shows everything until the role is known (the server still decides)", async () => {
    const a = fakeApi();
    a.on("GET", "/api/v1/dashboards", { body: { dashboards: [{ id: "d1", sourceId: "s1", title: "CRM overview", version: 1, updatedAt: "2026-10-02T10:00:00.000Z" }] } });
    a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    renderApp(a, { hash: "#/dashboards" });
    expect(await screen.findByRole("button", { name: "Delete CRM overview" })).toBeTruthy();
  });
});

describe("API tokens screen", () => {
  const TOKENS = [
    { id: "t1", name: "nightly", role: "editor", createdBy: "u", createdAt: "2026-10-01T10:00:00.000Z", expiresAt: null, lastUsedAt: null, revokedAt: null },
    { id: "t2", name: "old", role: "viewer", createdBy: "u", createdAt: "2026-09-01T10:00:00.000Z", expiresAt: null, lastUsedAt: null, revokedAt: "2026-09-02T10:00:00.000Z" },
  ];

  it("lists tokens, shows a new one once, and revokes", async () => {
    const SECRET = "pnl_SECRET-VALUE-0123456789012345678901234567890";
    let list = TOKENS;
    const a = api("admin", (x) => {
      x.on("GET", "/api/v1/tokens", () => ({ body: { tokens: list } }));
      x.on("POST", "/api/v1/tokens", (c) => {
        list = [{ id: "t3", name: (c.body as { name: string }).name, role: "viewer", createdBy: "u", createdAt: "2026-10-03T10:00:00.000Z", expiresAt: null, lastUsedAt: null, revokedAt: null }, ...list];
        return { status: 201, body: { ...list[0], token: SECRET } };
      });
      x.on("DELETE", "/api/v1/tokens/t1", { status: 204 });
    });
    const { user } = renderApp(a, { hash: "#/access" });
    expect(await screen.findByText("nightly")).toBeTruthy();
    expect(screen.getByText(/Revoked/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Revoke old" })).toBeNull();

    await user.type(screen.getByLabelText("Token name"), "ci");
    await user.click(screen.getByRole("button", { name: "Create token" }));
    const dialog = await screen.findByRole("dialog", { name: "Token created" });
    expect(within(dialog).getByText(SECRET)).toBeTruthy();
    expect(a.callsTo("POST", "/api/v1/tokens")[0]!.body).toEqual({ name: "ci", role: "viewer" });
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(document.body.innerHTML).not.toContain(SECRET);
    expect(await screen.findByText("ci")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Revoke nightly" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Revoke" }));
    await waitFor(() => expect(a.callsTo("DELETE", "/api/v1/tokens/t1")).toHaveLength(1));
  });

  it("says only an admin can manage tokens, and asks for nothing", async () => {
    const a = api("editor");
    renderApp(a, { hash: "#/access" });
    expect(await screen.findByText("Only an admin can manage API tokens.")).toBeTruthy();
    expect(a.callsTo("GET", "/api/v1/tokens")).toHaveLength(0);
  });
});
