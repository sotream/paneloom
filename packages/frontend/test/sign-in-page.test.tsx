import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as C from "../src/screens/sign-in/constants.js";
import { noticeFromSearch, withoutNotice } from "../src/screens/sign-in/notices.js";
import { Threads, makeLoom } from "../src/screens/sign-in/threads.js";
import { NoAccess } from "../src/screens/NoAccess.js";
import { T, fakeApi, renderApp, tokenSignIn } from "./helpers.js";
import { viewport } from "./canvas-helpers.js";

const OIDC = { body: { mode: "oidc", providerName: "Acme" } };
const SESSION = { body: { ok: true, version: "1", actor: { kind: "user", role: "editor", label: "Ariel" }, csrf: "c" } };
const realMedia = window.matchMedia;

afterEach(() => {
  viewport(1024);
  window.matchMedia = realMedia;
  window.history.replaceState(null, "", "/");
});

function out(a = fakeApi()) {
  a.on("GET", "/auth/config", { body: { mode: "token" } });
  return a;
}

describe("the token screen", () => {
  it("has one h1, a labelled field, the button, the subtitle and the footer, and the button waits for a token", async () => {
    const { user } = renderApp(out(), { signedIn: false });
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(document.querySelectorAll("main")).toHaveLength(1);
    const field = screen.getByLabelText("Access token") as HTMLInputElement;
    expect(field.type).toBe("password");
    expect(field.getAttribute("autocomplete")).toBe("off");
    expect(screen.getByText("Use the access token your admin gave you.")).toBeTruthy();
    expect(screen.getByText("Self-hosted? The token is AUTH_TOKEN in your server settings.")).toBeTruthy();
    const button = screen.getByRole("button", { name: "Sign in" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.className).toContain("pl-button--l");
    await user.type(field, "x");
    expect(button.disabled).toBe(false);
  });

  it("a 401 puts the field in error with the alert line, selects the token, and typing clears it; no notice shows", async () => {
    const a = fakeApi();
    tokenSignIn(a, { login: { status: 401, body: { error: "unauthorized" } } });
    const { user } = renderApp(a, { signedIn: false });
    const field = (await screen.findByLabelText("Access token")) as HTMLInputElement;
    await user.type(field, "bad");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("That token was not accepted.");
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(document.querySelector(".pl-notice")).toBeNull();
    await waitFor(() => expect([field.selectionStart, field.selectionEnd]).toEqual([0, 3]));
    await user.keyboard("z");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field.getAttribute("aria-invalid")).toBeNull();
  });

  it("server unreachable is an error notice, the field is not red and keeps the token, and the same button retries", async () => {
    const a = fakeApi();
    let down = true;
    tokenSignIn(a, { session: SESSION, login: () => {
      if (down) throw new TypeError("x");
      return { status: 204 };
    } });
    const { user } = renderApp(a, { signedIn: false });
    const field = (await screen.findByLabelText("Access token")) as HTMLInputElement;
    await user.type(field, T);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The server could not be reached. Try again in a moment.");
    expect(field.getAttribute("aria-invalid")).toBeNull();
    expect(field.value).toBe(T);
    down = false;
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(screen.queryByLabelText("Access token")).toBeNull());
  });

  it("another failure keeps the code's text in the notice position", async () => {
    const a = fakeApi();
    tokenSignIn(a, { login: { status: 500, body: {} } });
    const { user } = renderApp(a, { signedIn: false });
    await user.type(await screen.findByLabelText("Access token"), "x");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Something went wrong. Try again.");
  });

  it("trims the token, and shows it in the DOM only as the input's value", async () => {
    const a = fakeApi();
    const login = tokenSignIn(a, { session: SESSION });
    a.on("GET", "/api/v1/sources", { body: { sources: [] } });
    a.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    const { user, store } = renderApp(a, { signedIn: false, hash: "#/sources" });
    const field = (await screen.findByLabelText("Access token")) as HTMLInputElement;
    await user.type(field, `  ${T}  `);
    await user.click(screen.getByRole("button", { name: "Show token" }));
    expect(field.type).toBe("text");
    // a pointer press leaves focus in the field
    expect(document.activeElement).toBe(field);
    expect(document.body.innerHTML).not.toContain(T);
    await user.click(screen.getByRole("button", { name: "Hide token" }));
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByRole("heading", { level: 1, name: "Sources" });
    // the token went in the body of the one login call, trimmed, and nowhere else
    expect(login.sent).toEqual([{ token: T }]);
    expect(a.calls.filter((c) => c.headers["authorization"] !== undefined)).toEqual([]);
    expect(store.length).toBe(0);
    expect(document.body.innerHTML).not.toContain(T);
    expect(window.location.href).not.toContain(T);
  });

  it("the token is in no attribute, text, address or console line after a 401, an unreachable server and an other failure", async () => {
    for (const answer of [{ status: 401, body: { error: "unauthorized" } }, "down", { status: 500, body: {} }] as const) {
      const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
      const a = fakeApi();
      tokenSignIn(a, { login: () => {
        if (answer === "down") throw new TypeError("x");
        return answer;
      } });
      const { user, unmount } = renderApp(a, { signedIn: false });
      const field = (await screen.findByLabelText("Access token")) as HTMLInputElement;
      await user.type(field, T);
      await user.click(screen.getByRole("button", { name: "Sign in" }));
      await waitFor(() => expect(document.querySelector('[role="alert"]')).not.toBeNull());
      expect(field.value).toBe(T);
      expect(document.body.innerHTML).not.toContain(T);
      expect(window.location.href).not.toContain(T);
      expect(window.localStorage.length).toBe(0);
      for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain(T);
      spies.forEach((spy) => spy.mockRestore());
      unmount();
    }
  });

  it("sets the opening text in the live region and leaves it a moment before the app replaces the screen", async () => {
    const a = fakeApi();
    tokenSignIn(a, { session: SESSION });
    a.on("GET", "/api/v1/sources", { body: { sources: [] } });
    a.on("GET", "/api/v1/dashboards", { body: { dashboards: [] } });
    const { user } = renderApp(a, { signedIn: false, hash: "#/sources" });
    await user.type(await screen.findByLabelText("Access token"), T);
    const live = document.querySelector('.signin-status[role="status"]');
    expect(live?.textContent).toBe("");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(document.querySelector('.signin-status[role="status"]')?.textContent).toBe("Opening your dashboards…"));
    await screen.findByRole("heading", { level: 1, name: "Sources" });
  });

  it("shows the Caps Lock line while the field has focus and Caps Lock is on", async () => {
    const { user } = renderApp(out(), { signedIn: false });
    const field = await screen.findByLabelText("Access token");
    await user.click(field);
    await user.keyboard("{CapsLock}a");
    expect(screen.queryByText("Caps Lock is on.")).not.toBeNull();
    await user.tab();
    expect(screen.queryByText("Caps Lock is on.")).toBeNull();
  });

  it("the tab order is the field, the eye button, then Sign in", async () => {
    const { user } = renderApp(out(), { signedIn: false });
    const field = await screen.findByLabelText("Access token");
    await user.type(field, "x");
    await user.click(field);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Show token" }));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Sign in" }));
  });
});

describe("the other states", () => {
  it("OIDC: the subtitle, one button with the provider's name, the footer, no field", async () => {
    const a = fakeApi();
    a.on("GET", "/auth/config", OIDC);
    a.on("GET", "/api/v1/session", { status: 401, body: { error: "unauthorized" } });
    renderApp(a, { signedIn: false });
    const link = await screen.findByRole("link", { name: "Sign in with Acme" });
    expect(link.getAttribute("href")).toBe("/auth/login");
    expect(screen.getByText("Use your company account.")).toBeTruthy();
    expect(screen.getByText("You will come back here after signing in.")).toBeTruthy();
    expect(screen.queryByLabelText("Access token")).toBeNull();
  });

  it("session ended is an info notice (a status)", async () => {
    const a = out();
    // the session is there at the start and gone at the next call, as when it ends on the server
    let reads = 0;
    a.on("GET", "/api/v1/session", () => (reads++ === 0 ? SESSION : { status: 401, body: { error: "unauthorized" } }));
    a.on("GET", "/api/v1/sources", { status: 401, body: { error: "unauthorized" } });
    renderApp(a, { hash: "#/sources" });
    const n = (await screen.findByText("Your session ended. Sign in again.")).closest(".pl-notice")!;
    expect(n.getAttribute("role")).toBe("status");
    expect(n.className).toContain("pl-notice--info");
  });

  it("No access: the line, a secondary Sign out of size l, and the footer only with a label", () => {
    const { unmount } = render(<NoAccess label="Maria Ivanova" onSignOut={() => undefined} />);
    expect(screen.getByRole("heading", { level: 1, name: "No access" })).toBeTruthy();
    expect(screen.getByText("Your account is signed in, but it has no role in Paneloom. Ask an admin to give you access.")).toBeTruthy();
    const out = screen.getByRole("button", { name: "Sign out" });
    expect(out.getAttribute("href")).toBeNull();
    expect(out.className).toContain("pl-button--secondary");
    expect(out.className).toContain("pl-button--l");
    expect(screen.getByText("Signed in as Maria Ivanova")).toBeTruthy();
    unmount();
    render(<NoAccess onSignOut={() => undefined} />);
    expect(screen.queryByText(/Signed in as/)).toBeNull();
  });
});

describe("the notice from the address", () => {
  it("maps the two codes to their sentences and tones and removes the query", async () => {
    for (const [code, text, cls] of [["oidc_failed", "Sign-in did not work. Try again.", "error"], ["session_ended", "Your session ended. Sign in again.", "info"]] as const) {
      window.history.replaceState(null, "", `/?notice=${code}`);
      const { unmount } = renderApp(out(), { signedIn: false });
      const n = await screen.findByText(text);
      expect(n.closest(".pl-notice")!.className).toContain(`pl-notice--${cls}`);
      expect(window.location.search).toBe("");
      unmount();
    }
  });

  it("ignores an unknown code, a repeated key and another shape, and shows nothing of the value", async () => {
    for (const q of ["notice=%3Cscript%3E", "notice=x", "notice=oidc_failed&notice=session_ended", "notice=toString"]) {
      window.history.replaceState(null, "", `/?${q}`);
      const { unmount } = renderApp(out(), { signedIn: false });
      await screen.findByLabelText("Access token");
      expect(document.querySelector(".pl-notice")).toBeNull();
      expect(document.body.innerHTML).not.toContain("script");
      unmount();
    }
  });

  it("noticeFromSearch and withoutNotice keep the rest of the address", () => {
    expect(noticeFromSearch("?notice=oidc_failed")?.tone).toBe("error");
    expect(noticeFromSearch("")).toBeUndefined();
    expect(withoutNotice("http://localhost/?a=1&notice=oidc_failed#/sources")).toBe("/?a=1#/sources");
  });
});

describe("oidc notices", () => {
  const oidcApi = () => {
    const a = fakeApi();
    a.on("GET", "/auth/config", OIDC);
    a.on("GET", "/api/v1/session", { status: 401, body: { error: "unauthorized" } });
    return a;
  };

  it("a plain first visit shows no notice", async () => {
    renderApp(oidcApi(), { signedIn: false });
    await screen.findByRole("link", { name: "Sign in with Acme" });
    expect(document.querySelector(".pl-notice")).toBeNull();
  });

  it("/?notice=oidc_failed shows its own sentence, not the session-ended one", async () => {
    window.history.replaceState(null, "", "/?notice=oidc_failed");
    renderApp(oidcApi(), { signedIn: false });
    expect(await screen.findByText("Sign-in did not work. Try again.")).toBeTruthy();
    expect(screen.queryByText("Your session ended. Sign in again.")).toBeNull();
  });
});

describe("the entrance", () => {
  it("animates the live form elements (heading, field, button, footer) at 100 ms and a stagger apart, and the dot for `base` from 2 800 ms", async () => {
    const calls: { el: Element; delay: number; duration: number }[] = [];
    const proto = Element.prototype as unknown as { animate?: unknown };
    proto.animate = function (this: Element, _f: unknown, o: { delay?: number; duration?: number }) {
      calls.push({ el: this, delay: o.delay ?? 0, duration: o.duration ?? 0 });
      return { finished: Promise.resolve() };
    };
    document.documentElement.style.setProperty("--motion-duration-base", "0.2s");
    document.documentElement.style.setProperty("--motion-stagger", "60ms");
    try {
      renderApp(out(), { signedIn: false });
      await screen.findByLabelText("Access token");
      await waitFor(() => expect(calls.length).toBeGreaterThan(10));
      const items = [...document.querySelectorAll("[data-form-item]")];
      expect(items).toHaveLength(4);
      for (const [i, el] of items.entries()) {
        const mine = calls.filter((c) => c.el === el);
        expect(mine.map((c) => [c.delay, c.duration])).toEqual([[100 + i * 60, 700], [220 + i * 60, 850]]);
      }
      const dot = calls.find((c) => c.el === document.querySelector("[data-dot]"))!;
      expect([dot.delay, dot.duration]).toEqual([2800, 200]);
    } finally {
      delete proto.animate;
      document.documentElement.style.removeProperty("--motion-duration-base");
      document.documentElement.style.removeProperty("--motion-stagger");
    }
  });
});

describe("the width switch", () => {
  it("839 is compact (the logo block and the subtitle) and 840 is the full layout", async () => {
    viewport(839);
    const r = renderApp(out(), { signedIn: false });
    await screen.findByLabelText("Access token");
    expect(document.querySelector("main")!.getAttribute("data-compact")).toBe("true");
    expect(document.querySelector(".signin-block")).not.toBeNull();
    // the compact card of Figma 537:15131 shows the subtitle
    expect(screen.getByText("Use the access token your admin gave you.")).toBeTruthy();
    r.unmount();
    viewport(840);
    renderApp(out(), { signedIn: false });
    await screen.findByLabelText("Access token");
    expect(document.querySelector("main")!.getAttribute("data-compact")).toBe("false");
    expect(document.querySelector(".signin-block")).toBeNull();
    expect(screen.getByText("Use the access token your admin gave you.")).toBeTruthy();
  });

  it("the page has no inline style attribute and its threads are hidden from assistive technology", async () => {
    renderApp(out(), { signedIn: false });
    await screen.findByLabelText("Access token");
    expect(document.querySelectorAll("main [style]")).toHaveLength(0);
    expect(document.querySelector("svg.signin-threads")!.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("the threads", () => {
  const svg = (end: number) => renderToStaticMarkup(<Threads loom={makeLoom(end)} />);

  it("the same seed gives the same picture", () => expect(svg(846)).toBe(svg(846)));

  it("has 40 longitudinal threads, one accent thread and one dot, with opacities in range", () => {
    const loom = makeLoom(846);
    expect(loom.warp).toHaveLength(40);
    for (const t of loom.warp) {
      expect(t.opacity).toBeGreaterThanOrEqual(0.28);
      expect(t.opacity).toBeLessThanOrEqual(0.6);
      expect(t.series).toBeGreaterThanOrEqual(1);
      expect(t.series).toBeLessThanOrEqual(6);
    }
    const html = svg(846);
    expect(html.match(/data-accent/g)).toHaveLength(1);
    expect(html.match(/<circle/g)).toHaveLength(1);
    expect(html.match(/data-warp/g)).toHaveLength(40);
    expect(html).not.toMatch(/style=|<style|href=/);
    expect(html).toContain('stroke-opacity="0.22"');
  });

  it("ends at the given x and runs nowhere to its right", () => {
    for (const end of [846, 808, 1000]) {
      for (const d of [...makeLoom(end).warp.map((t) => t.d), makeLoom(end).accent.d]) expect(d.endsWith(`H${end}`)).toBe(true);
      expect(Math.max(...makeLoom(end).weft)).toBeLessThan(end);
    }
  });
});

describe("the constants and the stylesheet", () => {
  const css = readFileSync(resolve(import.meta.dirname, "../src/screens/sign-in/sign-in.css"), "utf8");
  it("repeat the lengths of constants.ts", () => {
    expect(css).toContain(`--signin-canvas-radius: ${C.CANVAS_RADIUS}px`);
    expect(css).toContain(`--signin-card-radius: ${C.CARD_RADIUS}px`);
    expect(css).toContain(`--signin-card-width: ${C.CARD_WIDTH}`);
    expect(css).toContain(`--signin-card-max-compact: ${C.CARD_MAX_COMPACT}px`);
    expect(css).toContain(`--signin-scale: ${C.COMPACT_SCALE}`);
    expect(css).toContain(`--signin-bundle-mid: ${C.BUNDLE_MID_Y}px`);
    expect(css).toContain(`--signin-art-top: ${C.ART_TOP}px`);
    expect(css).toContain(`--signin-center-x: ${C.COMPACT_CENTER_X}px`);
    expect(C.COMPACT_QUERY).toBe("(max-width: 839px)");
  });

  it("uses no colour literal and no duration other than the one turn per second of the spinner", () => {
    const rest = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(rest).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect([...rest.matchAll(/\b\d+(?:\.\d+)?m?s\b/g)].map((m) => m[0])).toEqual(["1s"]);
  });
});
