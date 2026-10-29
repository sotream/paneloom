import { screen, waitFor, within } from "@testing-library/react";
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
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy();
    expect(screen.getByRole("main")).toBeTruthy();
    expect((await screen.findByLabelText("Access token") as HTMLInputElement).type).toBe("password");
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
    expect(api.callsTo("GET", "/api/v1/session")[0]?.headers["authorization"]).toBe(`Bearer ${T}`);
    expect(store.getItem("paneloom.token")).toBe(T);
    expect(document.body.innerHTML).not.toContain(T);
    expect(window.location.href).not.toContain(T);
    expect(window.localStorage.length).toBe(0);
  });

  it("with sources, sign-in lands on Build", async () => {
    const api = signedInApi();
    const { user } = renderApp(api, { signedIn: false, hash: "" });
    await user.type(await screen.findByLabelText("Access token"), T);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("heading", { name: "Build" })).toBeTruthy();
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
    expect((await screen.findByRole("alert")).textContent).toBe("The server could not be reached.");
  });

  it("a 401 later ends the session", async () => {
    const api = fakeApi();
    api.on("GET", "/api/v1/sources", { status: 401, body: { error: "unauthorized" } });
    const { store } = renderApp(api, { hash: "#/sources" });
    expect((await screen.findByRole("alert")).textContent).toBe("Your session ended. Sign in again.");
    expect(store.length).toBe(0);
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy();
  });

  it("sign out clears the token", async () => {
    const api = signedInApi();
    const { store, user } = renderApp(api, { hash: "#/settings" });
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(store.length).toBe(0);
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy();
  });
});

describe("layout and routing", () => {
  it("each link of Main shows its h1 with focus and aria-current", async () => {
    const api = signedInApi();
    const { user } = renderApp(api, { hash: "#/build" });
    const nav = screen.getByRole("navigation", { name: "Main" });
    for (const name of ["Build", "Dashboards", "Sources", "Settings"]) {
      const link = within(nav).getByRole("link", { name });
      await user.click(link);
      const h1 = await screen.findByRole("heading", { level: 1, name });
      await waitFor(() => expect(document.activeElement).toBe(h1));
      expect(link.getAttribute("aria-current")).toBe("page");
    }
  });

  it("unknown route", async () => {
    renderApp(signedInApi(), { hash: "#/nope" });
    expect(screen.getByRole("heading", { name: "Page not found" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to Build" })).toBeTruthy();
  });

  it("every route has one main, one h1, one nav Main; the skip link is first", async () => {
    const api = signedInApi();
    for (const hash of ["#/build", "#/dashboards", "#/sources", "#/sources/s1", "#/settings", "#/nope"]) {
      const { user, unmount } = renderApp(api, { hash });
      expect(screen.getAllByRole("main")).toHaveLength(1);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(screen.getAllByRole("navigation", { name: "Main" })).toHaveLength(1);
      await user.tab();
      expect(document.activeElement?.textContent).toBe("Skip to content");
      await user.keyboard("{Enter}");
      expect(document.activeElement).toBe(screen.getByRole("main"));
      unmount();
    }
  });
});

describe("narrow screens", () => {
  it("the menu button toggles the links", async () => {
    const real = window.matchMedia;
    window.matchMedia = ((q: string) => ({
      matches: q.includes("max-width: 639px"),
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    try {
      const { user } = renderApp(signedInApi(), { hash: "#/settings" });
      expect(screen.queryByRole("link", { name: "Build" })).toBeNull();
      const menu = screen.getByRole("button", { name: "Menu" });
      expect(menu.getAttribute("aria-expanded")).toBe("false");
      await user.click(menu);
      expect(menu.getAttribute("aria-expanded")).toBe("true");
      expect(screen.getByRole("link", { name: "Build" })).toBeTruthy();
    } finally {
      window.matchMedia = real;
    }
  });
});
