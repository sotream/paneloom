import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, SANDBOX_READER, SANDBOX_WRITER, startService, TOKEN, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { DATABASE_URL, freePort, spawnCli, withClient } from "./helpers.js";

/*
 * Black-box tests of the change security-before-public, written from the delta specs oidc-login ("A session lives in the store",
 * "Sign-out ends the session in the store", "The session lifetime bounds the role"). Tests that fail on main are marked it.fails.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Jar = Map<string, string>;
let issuer: FakeIssuer;
let s: Service;
const base = () => `http://127.0.0.1:${s.port}`;
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const OIDC_ENV = (i: FakeIssuer, extra: Record<string, string> = {}) => ({
  AUTH_MODE: "oidc", OIDC_ISSUER: i.url, OIDC_CLIENT_ID: i.clientId, OIDC_PROVIDER_NAME: "Acme",
  PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform", ...extra,
});
const remember = (jar: Jar, res: Response) => {
  for (const c of res.headers.getSetCookie()) {
    const pair = c.split(";")[0]!;
    const eq = pair.indexOf("=");
    if (pair.slice(eq + 1) === "" || /Max-Age=0/i.test(c)) jar.delete(pair.slice(0, eq));
    else jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
};
const cookie = (jar: Jar) => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
const session = async (jar: Jar) => {
  const res = await fetch(`${base()}/api/v1/session`, { headers: { cookie: cookie(jar) } });
  return { status: res.status, body: (await res.json().catch(() => null)) as Any };
};
async function signIn(sub: string) {
  issuer.user = { sub, name: `Name ${sub}`, groups: ["analytics"] };
  const jar: Jar = new Map();
  const login = await fetch(`${base()}/auth/login`, { redirect: "manual" });
  remember(jar, login);
  const auth = await fetch(login.headers.get("location")!, { redirect: "manual" });
  const cb = await fetch(auth.headers.get("location")!, { redirect: "manual", headers: { cookie: cookie(jar) } });
  remember(jar, cb);
  const r = await session(jar);
  return { jar, csrf: r.body?.csrf as string, status: r.status };
}
const personId = async (sub: string) => (await sql("SELECT id FROM people WHERE label = $1", [`Name ${sub}`])).rows[0]?.id as string;
const rowsOf = async (sub: string) => (await sql("SELECT sid, person_id, (expires_at - now()) AS left FROM sessions WHERE person_id = $1 ORDER BY sid", [await personId(sub)])).rows;
const logout = (a: { jar: Jar; csrf: string }, headers: Record<string, string> = { "x-paneloom-csrf": a.csrf }) =>
  fetch(`${base()}/auth/logout`, { method: "POST", redirect: "manual", headers: { cookie: cookie(a.jar), ...headers } });

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
  s = await startService(OIDC_ENV(issuer), { reset: true });
}, 180_000);
afterAll(async () => {
  await s?.stop();
  await issuer?.close();
});

describe("a session lives in the store", () => {
  it.fails("sign-in inserts one row with the person's id, expiring after SESSION_TTL (default 28800)", async () => {
    const a = await signIn("live");
    expect(a.status).toBe(200);
    const rows = await rowsOf("live");
    expect(rows).toHaveLength(1);
    expect(rows[0].sid).toBeTruthy();
    const left = rows[0].left as { hours?: number; minutes?: number; seconds?: number };
    expect((left.hours ?? 0) * 3600 + (left.minutes ?? 0) * 60 + (left.seconds ?? 0)).toBeGreaterThan(28800 - 300);
  });

  it.fails("a valid logout deletes the row and the copied cookie is 401 afterwards", async () => {
    const a = await signIn("out");
    const copy = new Map(a.jar);
    expect(await rowsOf("out")).toHaveLength(1);
    const res = await logout(a);
    expect(res.status).toBe(302);
    expect(await rowsOf("out")).toHaveLength(0);
    expect((await session(copy)).status).toBe(401);
  });

  it.fails("a refused logout (no CSRF header) answers 403 csrf and keeps the row", async () => {
    const a = await signIn("refused");
    const res = await logout(a, {});
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "csrf" });
    expect(await rowsOf("refused")).toHaveLength(1);
    expect((await session(a.jar)).status).toBe(200);
  });

  it.fails("a row deleted with SQL makes the next request 401; another session of the person still works", async () => {
    const a = await signIn("twice");
    const b = await signIn("twice");
    const rows = await rowsOf("twice");
    expect(rows).toHaveLength(2);
    await sql("DELETE FROM sessions WHERE sid = $1", [rows[0].sid]);
    const got = [(await session(a.jar)).status, (await session(b.jar)).status].sort();
    expect(got).toEqual([200, 401]);
  });

  it.fails("a cookie with no row at all (as one sealed before the upgrade) is 401", async () => {
    const a = await signIn("old");
    expect((await session(a.jar)).status).toBe(200);
    await sql("DELETE FROM sessions");
    expect((await session(a.jar)).status).toBe(401);
  });

  it.fails("a row past expires_at is 401, and the next sign-in deletes it", async () => {
    const a = await signIn("expired");
    await sql("UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE person_id = $1", [await personId("expired")]);
    expect((await session(a.jar)).status).toBe(401);
    expect(await rowsOf("expired")).toHaveLength(1); // still there until a sign-in sweeps
    await signIn("sweeper");
    expect(await rowsOf("expired")).toHaveLength(0);
  });

  it.fails("a store error is not 401", async () => {
    const a = await signIn("broken");
    await sql("ALTER TABLE sessions RENAME TO sessions_away");
    try {
      const r = await session(a.jar);
      expect(r.status).toBeGreaterThanOrEqual(500);
    } finally {
      await sql("ALTER TABLE sessions_away RENAME TO sessions");
    }
  });
});

describe("the session lifetime bounds the role", () => {
  const refuses = async (ttl: string) => {
    const port = await freePort();
    const p = spawnCli(["serve"], {
      DATABASE_URL, PORT: String(port), SANDBOX_WRITER_URL: SANDBOX_WRITER, SANDBOX_READER_URL: SANDBOX_READER,
      ...Object.fromEntries(Object.entries(OIDC_ENV(issuer, { SESSION_TTL: ttl })).map(([k, v]) => [k, v.replaceAll("{port}", String(port))])),
    });
    const code = await Promise.race([p.exit, new Promise<"alive">((r) => setTimeout(() => r("alive"), 20_000))]);
    if (code === "alive") p.child.kill("SIGKILL");
    await p.exit;
    return { code, out: p.stdout() + p.stderr() };
  };
  for (const ttl of ["86401", "604800"]) {
    it.fails(`SESSION_TTL=${ttl} stops the service at start, naming the variable`, async () => {
      const r = await refuses(ttl);
      expect(r.code).toBe(1);
      expect(r.out).toContain("SESSION_TTL");
    });
  }
  it("SESSION_TTL=86400 starts", async () => {
    const svc = await startService(OIDC_ENV(issuer, { SESSION_TTL: "86400" }), { reset: false });
    await svc.stop();
  }, 180_000);
});

describe("token mode", () => {
  it.fails("reads and writes no sessions row; API tokens are unaffected", async () => {
    const t = await startService({}, { reset: false });
    try {
      const before = Number((await sql("SELECT count(*) AS n FROM sessions")).rows[0].n);
      const r = await fetch(`http://127.0.0.1:${t.port}/api/v1/session`, { headers: { authorization: `Bearer ${TOKEN}` } });
      expect(r.status).toBe(200);
      expect(Number((await sql("SELECT count(*) AS n FROM sessions")).rows[0].n)).toBe(before);
    } finally {
      await t.stop();
    }
  });
});
