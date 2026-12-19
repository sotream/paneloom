import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, TOKEN, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { base, fresh, login, mint, sessionOf, sessionRows } from "./tester-token-session-support.js";

/*
 * Black-box tests of the change token-session-and-signout, written by the tester from the delta specs oidc-login ("Sign-out is POST
 * only", "Sign-out ends the session in the store") and token-session ("Token mode signs out with POST /auth/logout"), tasks 2.2.
 * it.fails until token-session-and-signout is merged: everything that needs a token session (the route /auth/token-login).
 * Plain it: GET and HEAD /auth/logout are 404 in token mode already on main.
 */

let s: Service;
beforeAll(async () => {
  await createFixtures();
  s = await startService();
}, 180_000);
afterAll(async () => {
  await s?.stop();
});

const out = (method: string, headers: Record<string, string>) => fetch(`${base(s)}/auth/logout`, { method, headers, redirect: "manual" });
/** A fresh API-token session: its cookie, CSRF value, actor id. */
async function signedIn() {
  const t = await mint(s, "editor");
  const l = await login(s, t.token);
  expect(l.status, "setup: token login").toBe(204);
  const csrf = (await sessionOf(s, l.cookie)).body.csrf as string;
  return { ...t, cookie: l.cookie!, name: l.name!, csrf };
}

describe("POST /auth/logout in token mode", () => {
  for (const origin of [undefined, "APP"]) {
    it.fails(`a proper POST: 302 to /, the cleared cookie, the row gone, then 401 (${origin ? "Origin = the app" : "no Origin"})`, async () => {
      const a = await signedIn();
      expect(await sessionRows(a.id)).toHaveLength(1);
      const res = await out("POST", { cookie: a.cookie, "x-paneloom-csrf": a.csrf, ...(origin ? { origin: base(s) } : {}) });
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe("/");
      expect(res.headers.getSetCookie()).toEqual([`${a.name}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`]);
      expect(await sessionRows(a.id)).toEqual([]);
      expect((await sessionOf(s, a.cookie)).status, "the old cookie no longer works").toBe(401);
    });
  }

  it.fails("a static-token session signs out too", async () => {
    const l = await login(s, TOKEN);
    expect(l.status).toBe(204);
    const csrf = (await sessionOf(s, l.cookie)).body.csrf as string;
    const res = await out("POST", { cookie: l.cookie!, "x-paneloom-csrf": csrf });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    expect((await sessionOf(s, l.cookie)).status).toBe(401);
  });

  for (const method of ["GET", "HEAD"]) {
    it(`${method} answers 404, sets no cookie and does not sign out (with and without the header)`, async () => {
      const a = await signedIn().catch(() => undefined); // a session exists only once token-session is merged
      for (const h of [{}, { "x-paneloom-csrf": a?.csrf ?? "x" }] as Record<string, string>[]) {
        const res = await out(method, { ...(a ? { cookie: a.cookie } : {}), ...h });
        expect(res.status).toBe(404);
        expect(res.headers.getSetCookie()).toEqual([]);
        if (method === "GET") expect(await res.json()).toEqual({ error: "not_found" });
        if (a) expect((await sessionOf(s, a.cookie)).status).toBe(200);
      }
    });
  }

  it.fails("a refused POST (no header, empty, wrong, one character changed, foreign Origin): 403 csrf, no Set-Cookie, the row stays, the session works", async () => {
    const a = await signedIn();
    const b = await signedIn();
    const changed = a.csrf.slice(0, -1) + (a.csrf.endsWith("A") ? "B" : "A");
    const cases: [string, Record<string, string>][] = [
      ["no header", {}],
      ["empty header", { "x-paneloom-csrf": "" }],
      ["another session's value", { "x-paneloom-csrf": b.csrf }],
      ["one character changed", { "x-paneloom-csrf": changed }],
      ["foreign Origin", { "x-paneloom-csrf": a.csrf, origin: "https://evil.example" }],
    ];
    for (const [what, h] of cases) {
      const res = await out("POST", { cookie: a.cookie, ...h });
      expect(res.status, what).toBe(403);
      expect(await res.json(), what).toEqual({ error: "csrf" });
      expect(res.headers.getSetCookie(), what).toEqual([]);
    }
    expect(await sessionRows(a.id)).toHaveLength(1);
    expect((await sessionOf(s, a.cookie)).status).toBe(200);
    expect((await sessionOf(s, b.cookie)).status, "the other session is untouched").toBe(200);
  });

  it.fails("a form, multipart or text/plain body is 415 bad_request before the rule, with no Set-Cookie, and the session stays", async () => {
    const a = await signedIn();
    for (const ct of ["application/x-www-form-urlencoded", "multipart/form-data; boundary=x", "text/plain"]) {
      for (const origin of [undefined, "https://evil.example"]) {
        const res = await fetch(`${base(s)}/auth/logout`, {
          method: "POST",
          redirect: "manual",
          headers: { cookie: a.cookie, "content-type": ct, ...(origin ? { origin } : {}) },
          body: "x-paneloom-csrf=guess",
        });
        expect(res.status, `${ct} ${origin}`).toBe(415);
        expect(await res.json()).toEqual({ error: "bad_request" });
        expect(res.headers.getSetCookie()).toEqual([]);
      }
    }
    expect((await sessionOf(s, a.cookie)).status).toBe(200);
  });

  it.fails("no cookie, an altered cookie, and a bearer token with no cookie: 403 csrf, no Set-Cookie", async () => {
    const a = await signedIn();
    const [k, v] = a.cookie.split("=") as [string, string];
    const altered = `${k}=${v.slice(0, -2)}${v.endsWith("xx") ? "yy" : "xx"}`;
    for (const h of [{ "x-paneloom-csrf": a.csrf }, { cookie: altered, "x-paneloom-csrf": a.csrf }, { authorization: `Bearer ${a.token}`, "x-paneloom-csrf": a.csrf }] as Record<string, string>[]) {
      const res = await out("POST", h);
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: "csrf" });
      expect(res.headers.getSetCookie()).toEqual([]);
    }
    expect((await sessionOf(s, a.cookie)).status).toBe(200);
  });

  it.fails("a failed delete of the sessions row: 5xx, no Set-Cookie, the cookie still works; a retry after the fault signs out", async () => {
    const a = await signedIn();
    const fn = fresh("tt_block").replaceAll("-", "_");
    await withClient((c) =>
      c.query(`CREATE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'tester: delete blocked'; END $$;
               CREATE TRIGGER ${fn} BEFORE DELETE ON sessions FOR EACH ROW EXECUTE FUNCTION ${fn}();`),
    );
    try {
      const res = await out("POST", { cookie: a.cookie, "x-paneloom-csrf": a.csrf });
      expect(res.status).toBeGreaterThanOrEqual(500);
      expect(res.headers.getSetCookie()).toEqual([]);
      expect((await sessionOf(s, a.cookie)).status, "the session stays valid").toBe(200);
      expect(await sessionRows(a.id)).toHaveLength(1);
    } finally {
      await withClient((c) => c.query(`DROP TRIGGER ${fn} ON sessions; DROP FUNCTION ${fn}()`));
    }
    const retry = await out("POST", { cookie: a.cookie, "x-paneloom-csrf": a.csrf });
    expect(retry.status).toBe(302);
    expect((await sessionOf(s, a.cookie)).status).toBe(401);
  });
});
