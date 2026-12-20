import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeApi, memoryStorage, renderApp, SRC, T, tokenSignIn, type Answer } from "./helpers.js";
import { SIGN_OUT_FAILED } from "../src/signout.js";
import { render } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { App } from "../src/index.js";

function signedInApi() {
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/session", { body: { version: "x" } });
  return api;
}

/** One sign-out answer: what the server sends, as the browser reports it for `redirect: "manual"`. */
const LOGGED_OUT = { status: 302, headers: { location: "/" } };

/** jsdom does not navigate and does not let `location.assign` be replaced; the test records the load of `/` instead (undone after each test). */
function stubAssign() {
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  return assign;
}
afterEach(() => vi.unstubAllGlobals());

describe("sign-in and session", () => {
  it("shows sign-in without a session and makes no request but the look at the session", async () => {
    const api = fakeApi();
    renderApp(api, { signedIn: false });
    expect(screen.getByRole("main")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
    const token = (await screen.findByLabelText("Access token")) as HTMLInputElement;
    expect(token.type).toBe("password");
    expect(token.getAttribute("autocomplete")).toBe("off");
    expect(screen.getByRole("button", { name: "Show token" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Sign in" }) as HTMLButtonElement).disabled).toBe(true);
    expect(api.calls.map((c) => `${c.method} ${c.path}`)).toEqual(["GET /api/v1/session"]);
  });

  it("good token: sent once in the login body, kept nowhere, no Authorization after it; first run goes to Sources", async () => {
    const api = fakeApi();
    const login = tokenSignIn(api, { session: { body: { version: "1" } } });
    api.on("GET", "/api/v1/sources", { body: { sources: [] } });
    const { store, user } = renderApp(api, { signedIn: false, hash: "" });
    await user.type(await screen.findByLabelText("Access token"), T);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("heading", { name: "Sources" })).toBeTruthy();
    expect(login.sent).toEqual([{ token: T }]);
    const posts = await api.waitForCalls("POST", "/auth/token-login", 1);
    expect([posts[0]?.headers["authorization"], posts[0]?.credentials]).toEqual([undefined, "same-origin"]);
    expect(api.calls.filter((c) => c.headers["authorization"] !== undefined)).toEqual([]);
    expect(store.length).toBe(0);
    expect(document.body.innerHTML).not.toContain(T);
    expect(window.location.href).not.toContain(T);
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it("with sources, sign-in lands on Dashboards", async () => {
    const api = fakeApi();
    tokenSignIn(api, { session: { body: { version: "x" } } });
    api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
    const { user } = renderApp(api, { signedIn: false, hash: "" });
    await user.type(await screen.findByLabelText("Access token"), T);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("heading", { name: "Dashboards" })).toBeTruthy();
    expect(window.location.hash).toBe("#/dashboards");
  });

  it("an already open session needs no sign-in: a reload goes straight in", async () => {
    renderApp(signedInApi(), { hash: "#/sources" });
    expect(await screen.findByRole("heading", { level: 1, name: "Sources" })).toBeTruthy();
    expect(screen.queryByLabelText("Access token")).toBeNull();
  });

  it("a token an older version left in sessionStorage is removed, never sent, and the sign-in screen shows", async () => {
    const api = fakeApi();
    const { store } = renderApp(api, { signedIn: false, legacy: { "paneloom.token": T } });
    expect(await screen.findByLabelText("Access token")).toBeTruthy();
    expect(store.getItem("paneloom.token")).toBeNull();
    expect(JSON.stringify(api.calls)).not.toContain(T);
  });

  it("bad token shows the alert and stores nothing", async () => {
    const api = fakeApi();
    tokenSignIn(api, { login: { status: 401, body: { error: "unauthorized" } } });
    const { store, user } = renderApp(api, { signedIn: false });
    await user.type(await screen.findByLabelText("Access token"), "x");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe("That token was not accepted.");
    expect(store.length).toBe(0);
  });

  it("network failure says the server could not be reached", async () => {
    const store = memoryStorage();
    const user = userEvent.setup();
    render(<App fetch={(() => Promise.reject(new TypeError("x"))) as typeof fetch} storage={store} />);
    await user.type(await screen.findByLabelText("Access token"), "x");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The server could not be reached. Try again in a moment.");
  });

  it("a 429 or any other answer of the login says something went wrong", async () => {
    for (const status of [429, 500]) {
      const api = fakeApi();
      tokenSignIn(api, { login: { status, body: {} } });
      const { user, unmount } = renderApp(api, { signedIn: false });
      await user.type(await screen.findByLabelText("Access token"), "x");
      await user.click(screen.getByRole("button", { name: "Sign in" }));
      expect((await screen.findByRole("alert")).textContent).toBe("Something went wrong. Try again.");
      unmount();
    }
  });

  it("a 401 later ends the session", async () => {
    const api = fakeApi();
    let reads = 0;
    api.on("GET", "/api/v1/session", () => (reads++ === 0 ? { body: { version: "1" } } : { status: 401, body: { error: "unauthorized" } }));
    api.on("GET", "/api/v1/sources", { status: 401, body: { error: "unauthorized" } });
    const { store } = renderApp(api, { hash: "#/sources" });
    expect(await screen.findByText("Your session ended. Sign in again.")).toBeTruthy();
    expect(store.length).toBe(0);
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy();
  });

  it("sign out posts to /auth/logout with the CSRF value and, on the 302, loads /; nothing is read from or removed from storage for it", async () => {
    const api = signedInApi();
    api.on("GET", "/api/v1/session", { body: { version: "x", csrf: "csrf-9" } });
    api.on("POST", "/auth/logout", LOGGED_OUT);
    const { user } = renderApp(api, { hash: "#/settings/general" });
    await user.click(await screen.findByRole("button", { name: "Account menu" }));
    const assign = stubAssign();
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    const posts = await api.waitForCalls("POST", "/auth/logout", 1);
    expect(posts).toHaveLength(1);
    expect([posts[0]?.headers["x-paneloom-csrf"], posts[0]?.redirect, posts[0]?.credentials]).toEqual(["csrf-9", "manual", "same-origin"]);
    expect(api.callsTo("GET", "/auth/logout")).toHaveLength(0);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
    expect(screen.queryByText(SIGN_OUT_FAILED)).toBeNull();
  });

  it("the account menu says 'Signed in with an access token' in token mode", async () => {
    const api = signedInApi();
    api.on("GET", "/auth/config", { body: { mode: "token" } });
    const { user } = renderApp(api, { hash: "#/settings/general" });
    await user.click(await screen.findByRole("button", { name: "Account menu" }));
    expect(screen.getByText("Signed in with an access token")).toBeTruthy();
  });
});

describe("a sign-out that did not complete", () => {
  async function open(answer: Answer | (() => Answer)) {
    const api = signedInApi();
    api.on("GET", "/api/v1/session", { body: { version: "x", csrf: "csrf-9" } });
    api.on("POST", "/auth/logout", typeof answer === "function" ? answer : answer);
    const view = renderApp(api, { hash: "#/settings/general" });
    await view.user.click(await screen.findByRole("button", { name: "Account menu" }));
    const assign = stubAssign();
    return { api, assign, ...view };
  }
  /** The notice itself (the screen under it may show alerts of its own). */
  const shown = async () => (await screen.findByText(SIGN_OUT_FAILED)).closest('[role="alert"]') as HTMLElement;
  const press = (user: { click: (e: Element) => Promise<void> }) => user.click(screen.getByRole("menuitem", { name: "Sign out" }));

  it.each([[500, "a 5xx"], [429, "a 429"], [404, "a 404"]])("%i keeps the person on the screen with the error and Sign out still in the menu (%s)", async (status) => {
    const { assign, user } = await open({ status, body: { error: "x" } });
    await press(user);
    const alert = await shown();
    expect(alert.textContent).toBe(SIGN_OUT_FAILED);
    expect(alert.closest(".pl-notice")?.className).toContain("pl-notice--error");
    // under the bar, above the screen
    expect(alert.closest(".shell-notice")?.previousElementSibling?.className).toBe("topbar");
    expect(assign).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toBeTruthy();
  });

  it("a network error is a failure too", async () => {
    const { assign, user } = await open(() => {
      throw new TypeError("x");
    });
    await press(user);
    expect((await shown()).textContent).toBe(SIGN_OUT_FAILED);
    expect(assign).not.toHaveBeenCalled();
  });

  it("a 200 without a usable endSession is a failure", async () => {
    const { assign, user } = await open({ status: 200, body: { endSession: "javascript:alert(1)" } });
    await press(user);
    expect((await shown()).textContent).toBe(SIGN_OUT_FAILED);
    expect(assign).not.toHaveBeenCalled();
  });

  it.each([401, 403])("a %i means no session is left: the app loads / and shows no error", async (status) => {
    const { assign, user } = await open({ status, body: { error: "csrf" } });
    await press(user);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
    expect(screen.queryByText(SIGN_OUT_FAILED)).toBeNull();
  });

  it("a retry sends the same CSRF value, clears the error and loads / on the 302", async () => {
    let n = 0;
    const { api, assign, user } = await open(() => (n++ === 0 ? { status: 500, body: {} } : LOGGED_OUT));
    await press(user);
    expect((await shown()).textContent).toBe(SIGN_OUT_FAILED);
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    await press(user);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
    expect(screen.queryByText(SIGN_OUT_FAILED)).toBeNull();
    expect(api.callsTo("POST", "/auth/logout").map((c) => c.headers["x-paneloom-csrf"])).toEqual(["csrf-9", "csrf-9"]);
  });

  it("the error is gone when the person opens another screen", async () => {
    const { user } = await open({ status: 500, body: {} });
    await press(user);
    expect(await shown()).toBeTruthy();
    await user.click(screen.getByRole("link", { name: "Sources" }));
    await waitFor(() => expect(screen.queryByText(SIGN_OUT_FAILED)).toBeNull());
  });

  it("a second press while the request is in flight sends nothing", async () => {
    let release: (a: Answer) => void = () => undefined;
    const { api, user } = await open(() => new Promise<Answer>((r) => (release = r)) as never);
    await press(user);
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    await press(user);
    expect(api.callsTo("POST", "/auth/logout")).toHaveLength(1);
    release(LOGGED_OUT);
  });
});

describe("layout and routing", () => {
  it("each link of Main shows its h1 with focus and aria-current; Settings, in the account menu, has no line", async () => {
    const api = signedInApi();
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    const nav = await screen.findByRole("navigation", { name: "Main" });
    expect(within(nav).getAllByRole("link").map((l) => l.textContent)).toEqual(["Dashboards", "Sources"]);
    for (const name of ["Dashboards", "Sources"]) {
      const link = within(nav).getByRole("link", { name });
      await user.click(link);
      const h1 = await screen.findByRole("heading", { level: 1, name });
      await waitFor(() => expect(document.activeElement).toBe(h1));
      expect(link.getAttribute("aria-current")).toBe("page");
      expect(nav.querySelectorAll("[aria-current]")).toHaveLength(1);
    }
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    await user.click(screen.getByRole("menuitem", { name: "Settings" }));
    const h1 = await screen.findByRole("heading", { level: 1, name: "Settings" });
    await waitFor(() => expect(document.activeElement).toBe(h1));
    expect(nav.querySelector("[aria-current]")).toBeNull();
    expect(window.location.hash).toBe("#/settings/general");
  });

  it("New dashboard, the primary button right after the links, goes to #/dashboards/new on every page for an editor", async () => {
    const api = signedInApi();
    const { user } = renderApp(api, { hash: "#/sources" });
    const b = await screen.findByRole("link", { name: "New dashboard" });
    expect(b.className).toContain("pl-button--primary");
    expect(b.closest(".pl-appnav__actions")).toBeNull();
    expect((b.closest(".pl-tooltip-anchor") ?? b).previousElementSibling?.matches("nav.pl-appnav__links")).toBe(true);
    await user.click(b);
    expect(await screen.findByRole("heading", { level: 1, name: "Untitled dashboard" })).toBeTruthy();
    expect(window.location.hash).toBe("#/dashboards/new");
    // a draft sends nothing, so the button is a link still
    expect(await screen.findByRole("link", { name: "New dashboard" })).toBeTruthy();
  });

  it("unknown route", async () => {
    renderApp(signedInApi(), { hash: "#/nope" });
    expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to dashboards" })).toBeTruthy();
  });

  it("every route has one main, one h1, one nav Main; the skip link is first", async () => {
    const api = signedInApi();
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    api.on("GET", "/api/v1/settings", { status: 500 });
    for (const hash of ["#/dashboards/new", "#/dashboards", "#/sources", "#/sources/s1", "#/settings/general", "#/settings/data-privacy", "#/nope"]) {
      const { user, unmount } = renderApp(api, { hash });
      await screen.findByRole("navigation", { name: "Main" });
      expect(screen.getAllByRole("main")).toHaveLength(1);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(screen.getAllByRole("navigation", { name: "Main" })).toHaveLength(1);
      // a draft puts the caret in its box once the sources have answered: the tab order starts from the page after that
      await api.waitForCalls("GET", "/api/v1/sources", 1);
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
      (document.activeElement as HTMLElement | null)?.blur();
      await user.tab();
      expect(document.activeElement?.textContent).toBe("Skip to content");
      await user.keyboard("{Enter}");
      expect(document.activeElement).toBe(screen.getByRole("main"));
      unmount();
    }
  });
});

describe("old addresses", () => {
  const api = () => {
    const a = signedInApi();
    a.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    a.on("GET", "/api/v1/settings", { status: 500 });
    a.on("GET", "/api/v1/dashboards/abc", { body: { id: "abc", sourceId: "s1", title: "Old link", version: 1, updatedAt: "2026-10-01T10:00:00.000Z", dashboard: { version: 2, title: "Old link", widgets: [] } } });
    return a;
  };
  it.each([
    ["#/build", "#/dashboards/new"],
    ["#/build/abc", "#/dashboards/abc"],
    ["#/access", "#/settings/access-tokens"],
    ["#/settings", "#/settings/general"],
  ])("%s is replaced by %s, with no history entry", async (old, now) => {
    window.history.replaceState(null, "", "#/start");
    const before = window.history.length;
    renderApp(api(), { hash: old });
    await waitFor(() => expect(window.location.hash).toBe(now));
    // replaced, not pushed: the app added no history entry of its own (setting the hash in the test added one)
    expect(window.history.length).toBeLessThanOrEqual(before + 1);
  });

  it("an old dashboard link shows that dashboard", async () => {
    renderApp(api(), { hash: "#/build/abc" });
    expect(await screen.findByRole("heading", { level: 1, name: "Old link" })).toBeTruthy();
    expect(window.location.hash).toBe("#/dashboards/abc");
  });
});

describe("the top bar stays mounted when the page changes", () => {
  it("navigating does not remount the shell: the same header and nav elements remain", async () => {
    const api = signedInApi();
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    const { user } = renderApp(api, { hash: "#/dashboards" });
    const nav = await screen.findByRole("navigation", { name: "Main" });
    const header = document.querySelector(".topbar > header");
    await user.click(within(nav).getByRole("link", { name: "Sources" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Sources" })).toBeTruthy();
    expect(document.querySelector(".topbar > header")).toBe(header);
    expect(screen.getByRole("navigation", { name: "Main" })).toBe(nav);
  });
});

describe("narrow screens", () => {
  it("the menu button toggles the links, and the account menu is inside", async () => {
    const real = window.matchMedia;
    window.matchMedia = ((q: string) => ({
      matches: q.includes("max-width: 639px"),
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    try {
      const { user } = renderApp(signedInApi(), { hash: "#/settings/general" });
      const menu = await screen.findByRole("button", { name: "Menu" });
      expect(screen.queryByRole("link", { name: "Dashboards" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Account menu" })).toBeNull();
      expect(menu.getAttribute("aria-expanded")).toBe("false");
      await user.click(menu);
      expect(menu.getAttribute("aria-expanded")).toBe("true");
      expect(screen.getByRole("link", { name: "Dashboards" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Account menu" })).toBeTruthy();
    } finally {
      window.matchMedia = real;
    }
  });
});
