import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyDashboardApi, fakeApi, renderApp, SRC } from "./helpers.js";

const ME = (role: string, label = "Ada Lovelace", kind = "user") => ({ body: { ok: true, version: "1", actor: { kind, role, label }, csrf: "csrf-1" } });
const OIDC = { body: { mode: "oidc", providerName: "Acme" } };

/** jsdom does not navigate and does not let `location.assign` be replaced; the test records the load of `/` instead (undone after each test). */
function stubAssign() {
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  return assign;
}

/** The tab bar's "Create token" (or the empty state's) opens the form in a dialog. */
async function openCreate(user: { click: (e: Element) => Promise<void> }) {
  await user.click(await screen.findByRole("button", { name: "Create token" }));
  return screen.findByRole("dialog", { name: "Create token" });
}

function api(role: string, extra?: (a: ReturnType<typeof fakeApi>) => void) {
  const a = fakeApi();
  a.on("GET", "/api/v1/session", ME(role));
  a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  a.on("GET", "/api/v1/dashboards", { body: { dashboards: [{ id: "d1", sourceId: "s1", title: "CRM overview", version: 1, updatedAt: "2026-10-02T10:00:00.000Z", layout: [], widgetCount: 0 }] } });
  extra?.(a);
  return a;
}

afterEach(() => vi.unstubAllGlobals());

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

  it("says there is no access, and offers sign-out, when the account holds no role", async () => {
    const a = fakeApi();
    a.on("GET", "/auth/config", OIDC);
    a.on("GET", "/api/v1/session", { status: 403, body: { error: "no_access", csrf: "csrf-none" } });
    a.on("POST", "/auth/logout", { status: 302, headers: { location: "/" } });
    const { user } = renderApp(a, { signedIn: false });
    expect(await screen.findByRole("heading", { name: "No access" })).toBeTruthy();
    expect(screen.getByText(/Ask an admin to give you access\./)).toBeTruthy();
    const out = screen.getByRole("button", { name: "Sign out" });
    expect(out.getAttribute("href")).toBeNull();
    // not the sign-in screen, which would loop through the provider
    expect(screen.queryByRole("link", { name: /Sign in with/ })).toBeNull();
    const assign = stubAssign();
    await user.click(out);
    const posts = await a.waitForCalls("POST", "/auth/logout", 1);
    expect(posts).toHaveLength(1);
    expect(posts[0]?.headers["x-paneloom-csrf"]).toBe("csrf-none");
    expect([posts[0]?.redirect, posts[0]?.credentials]).toEqual(["manual", "same-origin"]);
    expect(a.callsTo("GET", "/auth/logout")).toHaveLength(0);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
  });

  it("No access: a sign-out that fails keeps the screen, shows the error above the heading, and the button works again", async () => {
    const a = fakeApi();
    a.on("GET", "/auth/config", OIDC);
    a.on("GET", "/api/v1/session", { status: 403, body: { error: "no_access", csrf: "csrf-none" } });
    let n = 0;
    a.on("POST", "/auth/logout", () => (n++ === 0 ? { status: 503, body: {} } : { status: 302, headers: { location: "/" } }));
    const { user } = renderApp(a, { signedIn: false });
    await screen.findByRole("heading", { name: "No access" });
    const assign = stubAssign();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Sign-out did not complete. Try again.");
    expect(assign).not.toHaveBeenCalled();
    // above the heading, in the card
    const heading = screen.getByRole("heading", { name: "No access" });
    expect(alert.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(a.callsTo("POST", "/auth/logout").map((c) => c.headers["x-paneloom-csrf"])).toEqual(["csrf-none", "csrf-none"]);
  });

  it("goes to the provider's address when the answer holds endSession", async () => {
    const a = api("editor");
    a.on("GET", "/auth/config", OIDC);
    a.on("POST", "/auth/logout", { status: 200, body: { endSession: "https://idp.example/logout?client_id=x" } });
    const { user } = renderApp(a, { signedIn: false, hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Account menu" }));
    const assign = stubAssign();
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://idp.example/logout?client_id=x"));
  });

  it("does not follow an endSession that is not an http(s) address, and says the sign-out did not complete", async () => {
    const a = api("editor");
    a.on("GET", "/auth/config", OIDC);
    a.on("POST", "/auth/logout", { status: 200, body: { endSession: "javascript:alert(1)" } });
    const { user } = renderApp(a, { signedIn: false, hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Account menu" }));
    const assign = stubAssign();
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    // a 200 with no usable address is not a sign-out the app can trust: the error shows and nothing loads
    expect(await screen.findByText("Sign-out did not complete. Try again.")).toBeTruthy();
    expect(assign).not.toHaveBeenCalled();
  });

  it("the account menu's Sign out with a cookie session POSTs the CSRF value once, then loads /", async () => {
    const a = api("editor");
    a.on("GET", "/auth/config", OIDC);
    a.on("POST", "/auth/logout", { status: 302, headers: { location: "/" } });
    const { user } = renderApp(a, { signedIn: false, hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Account menu" }));
    const assign = stubAssign();
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    const posts = await a.waitForCalls("POST", "/auth/logout", 1);
    expect(posts).toHaveLength(1);
    expect(posts[0]?.headers["x-paneloom-csrf"]).toBe("csrf-1");
    expect([posts[0]?.redirect, posts[0]?.credentials]).toEqual(["manual", "same-origin"]);
    expect(a.callsTo("GET", "/auth/logout")).toHaveLength(0);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
  });

  it("goes straight in when the cookie session is valid, and shows who is signed in", async () => {
    const a = fakeApi();
    a.on("GET", "/auth/config", OIDC);
    a.on("GET", "/api/v1/session", ME("editor"));
    a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    renderApp(a, { signedIn: false, hash: "#/dashboards" });
    expect(await screen.findByRole("heading", { name: "Dashboards" })).toBeTruthy();
    // the person is the avatar's initial; the name is in the button's tooltip and the menu's header
    expect(screen.getByRole("button", { name: "Account menu" }).textContent).toBe("A");
    // a cookie session sends no token
    expect((await a.waitForCalls("GET", "/api/v1/session", 1))[0]?.headers["authorization"]).toBeUndefined();
  });

  it("sends the CSRF value on changes made with a cookie session, never a token", async () => {
    const a = api("editor", (x) => x.on("DELETE", "/api/v1/dashboards/d1", { status: 204 }));
    a.on("GET", "/auth/config", OIDC);
    const { user } = renderApp(a, { signedIn: false, hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete dashboard" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete dashboard" }));
    await waitFor(() => expect(a.callsTo("DELETE", "/api/v1/dashboards/d1")).toHaveLength(1));
    const call = (await a.waitForCalls("DELETE", "/api/v1/dashboards/d1", 1))[0]!;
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

const SETTINGS = { body: { includeSamples: false, redactColumns: ["email"], categoryValues: true, qualitySignals: true, model: { provider: "ollama", location: "local", target: "x", categories: { schema: true, request: true, samples: false, categoryValues: true }, allowRemote: false, model: "m" } } };

/** Opens the account menu (the avatar button named "Account menu") and chooses Settings. */
async function toSettings(user: ReturnType<typeof renderApp>["user"]) {
  await user.click(await screen.findByRole("button", { name: "Account menu" }));
  await user.click(screen.getByRole("menuitem", { name: "Settings" }));
  await screen.findByRole("heading", { name: "Settings" });
}

describe("the role decides what is shown", () => {
  it("a viewer reads dashboards and sources and sees no way to build, delete, connect or change", async () => {
    const a = api("viewer");
    a.on("GET", "/api/v1/settings", SETTINGS);
    const { user } = renderApp(a, { hash: "#/dashboards" });
    expect(await screen.findByRole("link", { name: "CRM overview" })).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getAllByRole("link").map((l) => l.textContent)).toEqual(["Dashboards", "Sources"]);
    expect(screen.queryByRole("link", { name: "New dashboard" })).toBeNull();
    // the card's menu has Copy link and nothing that changes the dashboard
    await user.click(screen.getByRole("button", { name: "Actions for CRM overview" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Copy link"]);
    await user.keyboard("{Escape}");
    await user.click(within(nav).getByRole("link", { name: "Sources" }));
    expect(await screen.findByRole("heading", { name: "Sources" })).toBeTruthy();
    await screen.findByText("CRM");
    for (const name of ["Add source", "Connect PostgreSQL", "Upload CSV", "Connect database", "Upload CSV file", "Delete CRM", "Actions for CRM"]) expect(screen.queryByRole("button", { name })).toBeNull();
    await toSettings(user);
    expect(screen.queryByRole("tab", { name: "Access tokens" })).toBeNull();
    await user.click(screen.getByRole("tab", { name: "Data & privacy" }));
    // "What goes to the model" with Sent and Not sent (settings-redact-role): no switch, no names
    expect(await screen.findByRole("heading", { name: "What goes to the model" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save hidden columns" })).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByLabelText("Send category values")).toBeNull();
    expect(screen.getByText("Hidden columns")).toBeTruthy(); // the count for everyone, never the names
  });

  it("a viewer who opens New dashboard is sent to the dashboards", async () => {
    renderApp(api("viewer"), { hash: "#/dashboards/new" });
    expect(await screen.findByText(/Your role can view dashboards but not build them/)).toBeTruthy();
    expect(screen.queryByLabelText("Message to Ask AI")).toBeNull();
  });

  it("an editor builds and deletes dashboards but does not manage sources or settings", async () => {
    const a = api("editor");
    a.on("GET", "/api/v1/settings", SETTINGS);
    emptyDashboardApi(a);
    const { user } = renderApp(a, { hash: "#/dashboards/new" });
    expect(await screen.findByLabelText("Describe the dashboard you want")).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(screen.getByRole("link", { name: "New dashboard" }).getAttribute("href")).toBe("#/dashboards/new");
    await user.click(within(nav).getByRole("link", { name: "Sources" }));
    await screen.findByText("CRM");
    expect(screen.queryByRole("button", { name: "Add source" })).toBeNull();
    await toSettings(user);
    expect(screen.queryByRole("tab", { name: "Access tokens" })).toBeNull();
    await user.click(screen.getByRole("tab", { name: "Data & privacy" }));
    expect(await screen.findByRole("heading", { name: "What goes to the model" })).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByText("Hidden columns")).toBeTruthy(); // the count for everyone, never the names
  });

  it("an admin sees everything, including the Access tokens tab", async () => {
    const a = api("admin");
    a.on("GET", "/api/v1/settings", SETTINGS);
    a.on("GET", "/api/v1/tokens", { body: { tokens: [] } });
    const { user } = renderApp(a, { hash: "#/sources" });
    expect(await screen.findByRole("button", { name: "Add source" })).toBeTruthy();
    await toSettings(user);
    await user.click(screen.getByRole("tab", { name: "Access tokens" }));
    expect(await screen.findByText("No access tokens yet")).toBeTruthy();
    expect(window.location.hash).toBe("#/settings/access-tokens");
  });

  it("shows everything until the role is known (the server still decides)", async () => {
    const a = fakeApi();
    a.on("GET", "/api/v1/dashboards", { body: { dashboards: [{ id: "d1", sourceId: "s1", title: "CRM overview", version: 1, updatedAt: "2026-10-02T10:00:00.000Z", layout: [], widgetCount: 0 }] } });
    a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    const { user } = renderApp(a, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM overview" }));
    expect(screen.getByRole("menuitem", { name: "Delete dashboard" })).toBeTruthy();
  });

  it("the account menu names the person, the role and, with a token, says so; a static token is not a name", async () => {
    const a = fakeApi();
    a.on("GET", "/api/v1/session", ME("admin", "static token", "static"));
    a.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    a.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    const { user } = renderApp(a, { hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Account menu" }));
    expect(screen.queryByText("static token")).toBeNull();
    expect(screen.getByText("Signed in with an access token")).toBeTruthy();
    // the name of a static token is its role: the header shows it once, not twice
    const header = document.querySelector<HTMLElement>(".pl-menu__header")!;
    expect(within(header).getAllByText("Admin")).toHaveLength(1);
    expect(header.textContent).toBe("AdminSigned in with an access token");
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Settings", "Sign out"]);
  });

  it("with a cookie session the token line is not shown", async () => {
    const a = api("editor");
    a.on("GET", "/auth/config", OIDC);
    const { user } = renderApp(a, { signedIn: false, hash: "#/dashboards" });
    await user.click(await screen.findByRole("button", { name: "Account menu" }));
    expect(screen.queryByText("Signed in with an access token")).toBeNull();
    expect(screen.getByText("Editor")).toBeTruthy();
    expect(within(document.querySelector<HTMLElement>(".pl-menu__header")!).getByText("Ada Lovelace")).toBeTruthy();
  });
});

describe("Access tokens screen", () => {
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
    expect(screen.getByText(/^Revoked/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Revoke old" })).toBeNull();
    expect(screen.queryByText(/API tokens/)).toBeNull();
    expect(screen.getByText("Access tokens let a script or another service use this server. Each has a role and can expire.")).toBeTruthy();

    const form = await openCreate(user);
    await user.type(within(form).getByLabelText("Token name"), "ci");
    await user.click(within(form).getByRole("button", { name: "Create token" }));
    const dialog = await screen.findByRole("dialog", { name: "Access token created" });
    expect(within(dialog).getByText(SECRET)).toBeTruthy();
    expect(within(dialog).getByText("Copy it now and keep it somewhere safe. You won’t see it again: if you lose it, revoke it and create a new one.")).toBeTruthy();
    expect(within(dialog).getByText("Role: viewer · never expires")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Copy" })).toBeTruthy();
    expect((await a.waitForCalls("POST", "/api/v1/tokens", 1))[0]!.body).toEqual({ name: "ci", role: "viewer", expiresInDays: 90 });
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(document.body.innerHTML).not.toContain(SECRET);
    expect(await screen.findByText("ci")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Revoke nightly" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Revoke token" }));
    await waitFor(() => expect(a.callsTo("DELETE", "/api/v1/tokens/t1")).toHaveLength(1));
  });

  const created = (a: ReturnType<typeof fakeApi>, role = "editor") =>
    a.on("POST", "/api/v1/tokens", (c) => {
      const d = (c.body as { expiresInDays?: number }).expiresInDays;
      const at = d === undefined ? null : new Date(Date.now() + d * 86_400_000).toISOString();
      return { status: 201, body: { id: "t9", name: "ci", role, createdBy: "u", createdAt: new Date().toISOString(), expiresAt: at, lastUsedAt: null, revokedAt: null, token: "pnl_X" } };
    });

  const expires = (form: HTMLElement) => within(form).getByRole("button", { name: /^Expires/ });
  const optionTexts = () => screen.getAllByRole("option").map((o) => o.textContent);

  it("the dialog: name with its help, three roles with descriptions, Expires on 90 days with its date, sends 90 by default", async () => {
    const a = api("admin", (x) => {
      x.on("GET", "/api/v1/tokens", { body: { tokens: [] } });
      created(x);
    });
    const { user } = renderApp(a, { hash: "#/access" });
    const form = await openCreate(user);
    expect(within(form).getByText("So you can tell tokens apart later, e.g. \"Nightly export\".")).toBeTruthy();
    expect(within(form).getAllByRole("radio").map((r) => (r as HTMLInputElement).value)).toEqual(["viewer", "editor", "admin"]);
    expect(within(form).getByText("Opens dashboards and runs their widgets, exports included. Changes nothing.")).toBeTruthy();
    expect(within(form).getByText("Also creates, changes and shares dashboards, and manages alerts and reports.")).toBeTruthy();
    expect(within(form).getByText("Everything, including sources, settings, Activity and access tokens.")).toBeTruthy();
    expect((within(form).getByRole("radio", { name: /^Viewer/ }) as HTMLInputElement).checked).toBe(true);
    expect(expires(form).textContent).toContain("90 days");
    expect(within(form).getByText(/^Expires on \d{1,2} [A-Z][a-z]{2} \d{4}\.$/)).toBeTruthy();
    await user.click(expires(form));
    expect(optionTexts().map((t) => t?.replace(/\s+/g, " "))).toEqual(["30 days", "90 days", "1 year", "No expiration"]);
    await user.keyboard("{Escape}");
    await user.click(within(form).getByRole("radio", { name: /^Editor/ }));
    await user.type(within(form).getByLabelText("Token name"), "ci");
    await user.click(within(form).getByRole("button", { name: "Create token" }));
    const dialog = await screen.findByRole("dialog", { name: "Access token created" });
    expect((await a.waitForCalls("POST", "/api/v1/tokens", 1))[0]!.body).toEqual({ name: "ci", role: "editor", expiresInDays: 90 });
    expect(within(dialog).getByText(/^Role: editor · expires \d{1,2} [A-Z][a-z]{2} \d{4}$/)).toBeTruthy();
  });

  it("No expiration sends neverExpires and no expiresInDays, the dialog says so, and the select returns to 90", async () => {
    const a = api("admin", (x) => {
      x.on("GET", "/api/v1/tokens", { body: { tokens: [] } });
      created(x);
    });
    const { user } = renderApp(a, { hash: "#/access" });
    const form = await openCreate(user);
    await user.click(expires(form));
    await user.click(screen.getByRole("option", { name: /No expiration/ }));
    expect(within(form).getByText("Never expires. Revoke it when it's no longer needed.")).toBeTruthy();
    await user.type(within(form).getByLabelText("Token name"), "ci");
    await user.click(within(form).getByRole("button", { name: "Create token" }));
    const dialog = await screen.findByRole("dialog", { name: "Access token created" });
    expect((await a.waitForCalls("POST", "/api/v1/tokens", 1))[0]!.body).toEqual({ name: "ci", role: "viewer", neverExpires: true });
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(expires(await openCreate(user)).textContent).toContain("90 days");
  });

  describe("expiry limited by the signed-in credential", () => {
    afterEach(() => vi.useRealTimers());
    const NOW = Date.parse("2027-02-01T12:00:00.000Z");
    const limited = (expiresAt: string | null) => {
      const a = api("admin", (x) => x.on("GET", "/api/v1/tokens", { body: { tokens: [] } }));
      a.on("GET", "/api/v1/session", { body: { ok: true, version: "1", actor: { kind: "token", role: "admin", label: "ci" }, expiresAt } });
      return a;
    };

    it("a token that expires in 45 days: only 30 days is enabled, the others say why, and 30 days is selected", async () => {
      vi.useFakeTimers({ toFake: ["Date"], now: NOW });
      const { user } = renderApp(limited(new Date(NOW + 45 * 86_400_000).toISOString()), { hash: "#/access" });
      const form = await openCreate(user);
      expect(expires(form).textContent).toContain("30 days");
      await user.click(expires(form));
      const options = screen.getAllByRole("option");
      expect(options.map((o) => o.getAttribute("aria-disabled") === "true")).toEqual([false, true, true, true]);
      expect(within(options[1]!).getByText("Longer than your own token, which expires on 18 Mar 2027.")).toBeTruthy();
      expect(within(options[3]!).getByText("Longer than your own token, which expires on 18 Mar 2027.")).toBeTruthy();
    });

    it("a credential that expires in 10 days: nothing is selected, every option says why and Create is off", async () => {
      vi.useFakeTimers({ toFake: ["Date"], now: NOW });
      const { user } = renderApp(limited(new Date(NOW + 10 * 86_400_000).toISOString()), { hash: "#/access" });
      const form = await openCreate(user);
      expect(within(form).getByText("Longer than your own token, which expires on 11 Feb 2027.")).toBeTruthy();
      expect((within(form).getByRole("button", { name: "Create token" }) as HTMLButtonElement).disabled).toBe(true);
      await user.click(expires(form));
      expect(screen.getAllByRole("option").every((o) => o.getAttribute("aria-disabled") === "true")).toBe(true);
    });

    it("a credential that does not expire: all four options are enabled", async () => {
      const { user } = renderApp(limited(null), { hash: "#/access" });
      const form = await openCreate(user);
      await user.click(expires(form));
      expect(screen.getAllByRole("option").every((o) => o.getAttribute("aria-disabled") !== "true")).toBe(true);
    });
  });

  describe("the list", () => {
    afterEach(() => vi.useRealTimers());
    const NOW = Date.parse("2027-02-01T12:00:00.000Z");
    const row = (name: string, expiresAt: string | null, revokedAt: string | null = null, lastUsedAt: string | null = null) => ({ id: name, name, role: "editor", createdBy: "u", createdAt: "2027-01-01T10:00:00.000Z", expiresAt, lastUsedAt, revokedAt });
    const at = (ms: number) => new Date(NOW + ms).toISOString();
    const cells = (name: string) => [...screen.getByText(name).closest("tr")!.querySelectorAll("td")].map((td) => td.textContent ?? "");

    it("reads the date, Never, Expired and Revoked with the dates, Not used yet, and the ended rows come last", async () => {
      vi.useFakeTimers({ toFake: ["Date"], now: NOW });
      const tokens = [row("agone", at(-86_400_000)), row("a12", at(12 * 86_400_000), null, at(-3_600_000 * 2)), row("arev", at(-86_400_000), "2027-01-15T10:00:00.000Z"), row("anever", null)];
      const a = api("admin", (x) => x.on("GET", "/api/v1/tokens", { body: { tokens } }));
      renderApp(a, { hash: "#/access" });
      await screen.findByText("a12");
      expect(cells("a12")).toEqual(["a12Created 1 Jan 2027", "editor", "13 Feb 2027", "2 h ago", "Revoke"]);
      expect(cells("anever")[2]).toBe("Never");
      expect(cells("anever")[3]).toBe("Not used yet");
      expect(cells("agone")[2]).toBe("Expired 31 Jan 2027");
      expect(cells("arev")[2]).toBe("Revoked 15 Jan 2027");
      expect(cells("agone").join("")).not.toContain("Revoke ");
      expect(screen.queryByRole("button", { name: "Revoke agone" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Revoke arev" })).toBeNull();
      expect(screen.getByRole("button", { name: "Revoke a12" })).toBeTruthy();
      // live first, then the ended ones
      expect([...document.querySelectorAll("tbody tr")].map((r) => r.querySelector("td")!.textContent!.replace(/Created.*/, ""))).toEqual(["a12", "anever", "agone", "arev"]);
    });
  });

  it("Create token is not disabled by an empty name: no request, the message, and focus on the field", async () => {
    const a = api("admin", (x) => x.on("GET", "/api/v1/tokens", { body: { tokens: [] } }));
    const { user } = renderApp(a, { hash: "#/access" });
    const form = await openCreate(user);
    const create = within(form).getByRole("button", { name: "Create token" }) as HTMLButtonElement;
    expect(create.disabled).toBe(false);
    await user.click(create);
    expect(screen.getByText("Enter a name for the token, so you can tell it apart later.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Token name"));
    expect(screen.getByLabelText("Token name").getAttribute("aria-invalid")).toBe("true");
    expect(a.callsTo("POST", "/api/v1/tokens")).toHaveLength(0);
    await user.type(screen.getByLabelText("Token name"), "ci");
    expect(screen.queryByText("Enter a name for the token, so you can tell it apart later.")).toBeNull();
  });

  it("a failed Create token (400) shows the notice and puts focus back in the form", async () => {
    const a = api("admin", (x) => {
      x.on("GET", "/api/v1/tokens", { body: { tokens: [] } });
      x.on("POST", "/api/v1/tokens", async () => {
        await new Promise((r) => setTimeout(r, 0));
        (document.activeElement as HTMLElement | null)?.blur(); // the disabled button loses focus
        return { status: 400, body: { error: "invalid_request" } };
      });
    });
    const { user } = renderApp(a, { hash: "#/access" });
    const form = await openCreate(user);
    await user.type(within(form).getByLabelText("Token name"), "ci");
    await user.click(within(form).getByRole("button", { name: "Create token" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The name or the expiry is not valid.");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Token name")));
  });

  it("Create token is the first item of the toolbar row when a token exists, opens a dialog, and the tab has no inline form", async () => {
    const a = api("admin", (x) => x.on("GET", "/api/v1/tokens", { body: { tokens: TOKENS } }));
    const { user } = renderApp(a, { hash: "#/settings/access-tokens" });
    await screen.findByText("nightly");
    expect(screen.queryByLabelText("Token name")).toBeNull();
    const action = screen.getByRole("button", { name: "Create token" });
    expect(action.closest(".screen-toolbar")).not.toBeNull();
    expect(action.closest(".pl-tabs__bar")).toBeNull();
    await user.click(action);
    const form = await screen.findByRole("dialog", { name: "Create token" });
    expect(within(form).getByLabelText("Token name")).toBeTruthy();
    expect(within(form).getByRole("button", { name: /^Expires/ }).textContent).toContain("90 days");
    await user.click(within(form).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("with no token the empty state holds the one Create token and the page has no toolbar row", async () => {
    const a = api("admin", (x) => x.on("GET", "/api/v1/tokens", { body: { tokens: [] } }));
    renderApp(a, { hash: "#/settings/access-tokens" });
    await screen.findByText("No access tokens yet");
    expect(screen.getAllByRole("button", { name: "Create token" })).toHaveLength(1);
    expect(document.querySelector(".screen-toolbar")).toBeNull();
  });

  const NEW_ROW = { id: "t3", name: "ci", role: "viewer", createdBy: "u", createdAt: "2026-10-03T10:00:00.000Z", expiresAt: null, lastUsedAt: null, revokedAt: null };
  const creating = (start: unknown[]) => {
    let list = start;
    return api("admin", (x) => {
      x.on("GET", "/api/v1/tokens", () => ({ body: { tokens: list } }));
      x.on("POST", "/api/v1/tokens", () => {
        list = [NEW_ROW, ...list];
        return { status: 201, body: { ...NEW_ROW, token: "pnl_X" } };
      });
    });
  };

  it("after Create token and Done the list stays (no skeleton) and focus is on the toolbar row's action", async () => {
    const { user } = renderApp(creating(TOKENS.slice(0, 1)), { hash: "#/settings/access-tokens" });
    await screen.findByText("nightly");
    const form = await openCreate(user);
    await user.type(within(form).getByLabelText("Token name"), "ci");
    await user.click(within(form).getByRole("button", { name: "Create token" }));
    const dialog = await screen.findByRole("dialog", { name: "Access token created" });
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(await screen.findByText("ci")).toBeTruthy();
    expect(screen.getByText("nightly")).toBeTruthy();
    expect(document.querySelector(".skeleton")).toBeNull();
    const action = screen.getByRole("button", { name: "Create token" });
    expect(action.closest(".screen-toolbar")).not.toBeNull();
    expect(action.closest(".pl-tabs__bar")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(action));
  });

  it("from the empty state: the first token appears, the toolbar row gets the action and takes focus", async () => {
    const { user } = renderApp(creating([]), { hash: "#/settings/access-tokens" });
    const form = await openCreate(user);
    await user.type(within(form).getByLabelText("Token name"), "ci");
    await user.click(within(form).getByRole("button", { name: "Create token" }));
    const dialog = await screen.findByRole("dialog", { name: "Access token created" });
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    await screen.findByText("ci");
    const action = await screen.findByRole("button", { name: "Create token" });
    expect(action.closest(".screen-toolbar")).not.toBeNull();
    expect(action.closest(".pl-tabs__bar")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(action));
  });

  it("is not found for a person who is not an admin, and asks for nothing", async () => {
    const a = api("editor");
    renderApp(a, { hash: "#/settings/access-tokens" });
    expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Access tokens" })).toBeNull();
    expect(a.callsTo("GET", "/api/v1/tokens")).toHaveLength(0);
  });
});

describe("the token dialogs", () => {
  const SECRET = "pnl_SECRET-VALUE-0123456789012345678901234567890";
  const withToken = () =>
    api("admin", (x) => {
      x.on("GET", "/api/v1/tokens", { body: { tokens: [{ id: "t1", name: "nightly", role: "editor", createdBy: "u", createdAt: "2026-10-01T10:00:00.000Z", expiresAt: null, lastUsedAt: null, revokedAt: null }] } });
      x.on("POST", "/api/v1/tokens", { status: 201, body: { id: "t9", name: "ci", role: "viewer", createdBy: "u", createdAt: "2026-10-03T10:00:00.000Z", expiresAt: null, lastUsedAt: null, revokedAt: null, token: SECRET } });
      x.on("DELETE", "/api/v1/tokens/t1", { status: 204 });
    });

  it("the created token: no Close, only Done in the footer, Copy has focus, Escape and the scrim do not close it, Done does", async () => {
    const { user } = renderApp(withToken(), { hash: "#/access" });
    const form = await openCreate(user);
    await user.type(within(form).getByLabelText("Token name"), "ci");
    await user.click(within(form).getByRole("button", { name: "Create token" }));
    const dialog = await screen.findByRole("dialog", { name: "Access token created" });
    expect(within(dialog).queryByRole("button", { name: "Close" })).toBeNull();
    expect(within(dialog).getAllByRole("button").map((b) => b.textContent)).toEqual(["Copy", "Done"]);
    expect(dialog.querySelector(".pl-dialog__footer")!.querySelectorAll("button")).toHaveLength(1);
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Copy" }));
    await user.keyboard("{Escape}");
    const scrim = dialog.parentElement as HTMLElement;
    await user.pointer([{ keys: "[MouseLeft>]", target: scrim }, { keys: "[/MouseLeft]", target: scrim }]);
    expect(screen.getByRole("dialog", { name: "Access token created" })).toBeTruthy();
    expect(document.body.innerHTML.split(SECRET)).toHaveLength(2); // once
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.innerHTML).not.toContain(SECRET);
  });

  it("revoke: the title has the name in curly quotes, the text has it in bold, Cancel comes first and has focus, the Revoke button is the danger one and last", async () => {
    const { user } = renderApp(withToken(), { hash: "#/access" });
    await user.click(await screen.findByRole("button", { name: "Revoke nightly" }));
    const dialog = screen.getByRole("alertdialog", { name: "Revoke “nightly”?" });
    const text = document.getElementById(dialog.getAttribute("aria-describedby")!)!;
    expect(text.textContent).toBe("Apps and scripts using nightly will lose access immediately. This can’t be undone.");
    expect(within(text).getByText("nightly", { selector: "strong" })).toBeTruthy();
    expect(within(dialog).getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual(["Close", "Cancel", "Revoke token"]);
    expect(within(dialog).getByRole("button", { name: "Revoke token" }).className).toContain("pl-button--danger");
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});
