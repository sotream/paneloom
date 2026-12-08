import { act, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, memoryStorage, renderApp, SRC, T } from "./helpers.js";
import { render } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { App } from "../src/index.js";

function signedInApi() {
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  api.on("GET", "/api/v1/session", { body: { version: "x" } });
  return api;
}

describe("sign-in and session", () => {
  it("shows sign-in without a token and makes no API request", async () => {
    const api = fakeApi();
    renderApp(api, { signedIn: false });
    expect(screen.getByRole("main")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
    const token = (await screen.findByLabelText("Access token")) as HTMLInputElement;
    expect(token.type).toBe("password");
    expect(token.getAttribute("autocomplete")).toBe("off");
    expect(screen.getByRole("button", { name: "Show token" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Sign in" }) as HTMLButtonElement).disabled).toBe(true);
    expect(api.calls).toHaveLength(0);
  });

  it("good token is stored and sent; first run goes to Sources", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/session", { body: { version: "1" } });
    api.on("GET", "/api/v1/sources", { body: { sources: [] } });
    const { store, user } = renderApp(api, { signedIn: false, hash: "" });
    await user.type(await screen.findByLabelText("Access token"), T);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("heading", { name: "Sources" })).toBeTruthy();
    expect((await api.waitForCalls("GET", "/api/v1/session", 1))[0]?.headers["authorization"]).toBe(`Bearer ${T}`);
    expect(store.getItem("paneloom.token")).toBe(T);
    expect(document.body.innerHTML).not.toContain(T);
    expect(window.location.href).not.toContain(T);
    expect(window.localStorage.length).toBe(0);
  });

  it("with sources, sign-in lands on Dashboards", async () => {
    const api = signedInApi();
    const { user } = renderApp(api, { signedIn: false, hash: "" });
    await user.type(await screen.findByLabelText("Access token"), T);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("heading", { name: "Dashboards" })).toBeTruthy();
    expect(window.location.hash).toBe("#/dashboards");
  });

  it("bad token shows the alert and stores nothing", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/session", { status: 401, body: { error: "unauthorized" } });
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

  it("a 401 later ends the session", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { status: 401, body: { error: "unauthorized" } });
    const { store } = renderApp(api, { hash: "#/sources" });
    expect(await screen.findByText("Your session ended. Sign in again.")).toBeTruthy();
    expect(store.length).toBe(0);
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy();
  });

  it("sign out clears the token", async () => {
    const api = signedInApi();
    const { store, user } = renderApp(api, { hash: "#/settings/general" });
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(store.length).toBe(0);
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy();
    expect(api.callsTo("GET", "/auth/logout")).toHaveLength(0);
    expect(api.callsTo("POST", "/auth/logout")).toHaveLength(0);
  });
});

describe("layout and routing", () => {
  it("each link of Main shows its h1 with focus and aria-current; Settings, in the account menu, has no line", async () => {
    const api = signedInApi();
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    const { user } = renderApp(api, { hash: "#/dashboards/new" });
    const nav = screen.getByRole("navigation", { name: "Main" });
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
    const b = screen.getByRole("link", { name: "New dashboard" });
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
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to dashboards" })).toBeTruthy();
  });

  it("every route has one main, one h1, one nav Main; the skip link is first", async () => {
    const api = signedInApi();
    api.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    api.on("GET", "/api/v1/settings", { status: 500 });
    for (const hash of ["#/dashboards/new", "#/dashboards", "#/sources", "#/sources/s1", "#/settings/general", "#/settings/data-privacy", "#/nope"]) {
      const { user, unmount } = renderApp(api, { hash });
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
    const header = document.querySelector(".topbar > header");
    const nav = screen.getByRole("navigation", { name: "Main" });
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
      expect(screen.queryByRole("link", { name: "Dashboards" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Account menu" })).toBeNull();
      const menu = screen.getByRole("button", { name: "Menu" });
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
