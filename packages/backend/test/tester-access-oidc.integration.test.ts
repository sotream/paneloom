import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, KEY, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { DATABASE_URL, freePort, spawnCli, withClient } from "./helpers.js";

/*
 * Black-box tests of per-resource-access 1c (OIDC groups and labels), written by the tester from resource-access
 * "Groups travel with the actor" ("A very large claim", "No email in any label"), oidc-login "The groups of the ID token
 * travel with the session" ("A separate claim", "Default claim", "A bad claim name") and the 1c interface note: blank
 * groups dropped, values over 100 characters skipped, then a true prefix of the sorted list within 32 groups and 2 400
 * bytes of JSON, one warning at sign-in; labels cut at the first @ or ＠ of name, preferred_username or email. The
 * groups themselves are not visible through the API until grants match them (1d, 1e), so only their effects are read.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service | undefined;
let issuer: FakeIssuer;
const base = () => `http://127.0.0.1:${s!.port}`;
type Jar = Map<string, string>;
const remember = (jar: Jar, res: Response) => {
  for (const c of res.headers.getSetCookie()) {
    const pair = c.split(";")[0]!;
    const eq = pair.indexOf("=");
    if (pair.slice(eq + 1) === "" || /Max-Age=0/i.test(c)) jar.delete(pair.slice(0, eq));
    else jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
};
const header = (jar: Jar) => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");

/** The code flow by hand against the fake issuer (it answers /authorize with a redirect at once). */
async function signIn(user: Record<string, unknown>) {
  issuer.user = user as Any;
  const app: Jar = new Map();
  const login = await fetch(`${base()}/auth/login`, { redirect: "manual" });
  expect(login.status).toBe(302);
  remember(app, login);
  const auth = await fetch(login.headers.get("location")!, { redirect: "manual" });
  expect(auth.status).toBe(302);
  const callback = await fetch(auth.headers.get("location")!, { redirect: "manual", headers: { cookie: header(app) } });
  const setCookies = callback.headers.getSetCookie();
  remember(app, callback);
  const session = await fetch(`${base()}/api/v1/session`, { headers: { cookie: header(app) } });
  return { callback, setCookies, app, session: { status: session.status, body: await session.json().catch(() => null) } };
}
const labelOf = (b: Any) => b?.label ?? b?.actor?.label;
const roleOf = (b: Any) => b?.role ?? b?.actor?.role;

async function start(env: Record<string, string> = {}) {
  await s?.stop();
  s = await startService({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform", ...env }, { reset: false });
}

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
  s = await startService();
}, 120_000);
afterAll(async () => {
  await s?.stop();
  await issuer?.close();
});

describe("a very large group claim", () => {
  // one start for the block: the role group sorts last so the role must come from the full claim; a second cold start
  // inside the test raced the 15 s readiness wait under load
  beforeAll(() => start({ OIDC_ROLE_MAP: "viewer=eng,editor=zzzz-analytics,admin=platform" }), 120_000);

  it("200 groups of 100 characters (plus blanks and an over-long one): sign-in works, the cookie is under 4 096 bytes, one warning with the counts, and the role still comes from the whole claim", async () => {
    const pad = (i: number) => `g${String(i).padStart(3, "0")}-`.padEnd(100, "x");
    // the role group sorts last, so it cannot be in the kept prefix: the role must still come from the full claim
    const groups = [...Array.from({ length: 200 }, (_, i) => pad(i)), "", "   ", "y".repeat(101), "zzzz-analytics"];
    const valid = groups.filter((g) => g.trim() !== "" && g.length <= 100);
    const sorted = [...new Set(valid)].sort();
    const kept: string[] = [];
    for (const g of sorted) {
      if (kept.length === 32 || JSON.stringify([...kept, g]).length > 2400) break;
      kept.push(g);
    }
    const mark = s!.proc.stdout().length + s!.proc.stderr().length;
    const r = await signIn({ sub: "pt-big", name: "Big Claim", groups });
    expect(r.callback.status).toBe(302);
    const session = r.setCookies.find((c) => !/Max-Age=0/i.test(c) && c.split("=")[1]!.split(";")[0]!.length > 20);
    expect(session, "a session cookie was set").toBeDefined();
    expect(Buffer.byteLength(session!), "the Set-Cookie value with its attributes").toBeLessThan(4096);
    expect(r.session.status, JSON.stringify(r.session.body)).toBe(200);
    expect(roleOf(r.session.body), "the role is mapped from the whole claim, not the kept prefix").toBe("editor");
    const log = (s!.proc.stdout() + s!.proc.stderr()).slice(mark).split("\n").filter((l) => /group/i.test(l) && /warn|"level":40/i.test(l));
    expect(log, "one warning at sign-in").toHaveLength(1);
    expect(log[0], `kept ${kept.length}`).toContain(String(kept.length));
    expect(log[0], "the warning names no group").not.toMatch(/g000-|zzzz-analytics/);
    expect(kept.length).toBeLessThan(sorted.length);
  });

  it("the kept prefix by its effect: a grant to the first kept group reaches the cookie session, a grant to the first dropped group does not", async () => {
    const pad = (i: number) => `g${String(i).padStart(3, "0")}-`.padEnd(100, "x");
    const groups = [...Array.from({ length: 200 }, (_, i) => pad(i)), "zzzz-analytics"];
    const sorted = [...new Set(groups)].sort();
    const kept: string[] = [];
    for (const g of sorted) {
      if (kept.length === 32 || JSON.stringify([...kept, g]).length > 2400) break;
      kept.push(g);
    }
    const dropped = sorted[kept.length]!;
    const r = await signIn({ sub: "pt-prefix", name: "Prefix", groups });
    expect(r.session.status).toBe(200);
    const src = await s!.api("POST", "/api/v1/sources", { name: "pt prefix src", type: "postgres", url: SRC_URL, schema: "crm" }, { token: TOKEN });
    const mk = async (title: string) => (await s!.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { version: 2, title, widgets: [] } }, { token: TOKEN })).body.id as string;
    const keptDash = await mk("pt kept");
    const droppedDash = await mk("pt dropped");
    await withClient(async (c) => {
      await c.query("UPDATE dashboards SET access = 'restricted' WHERE id = ANY($1::uuid[])", [[keptDash, droppedDash]]);
      await c.query("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'group', $2, 'view'), ($3, 'group', $4, 'view')", [keptDash, kept[0], droppedDash, dropped]);
    });
    const get = (id: string) => fetch(`${base()}/api/v1/dashboards/${id}`, { headers: { cookie: header(r.app) } }).then((x) => x.status);
    expect(await get(keptDash), "the first kept group").toBe(200);
    expect(await get(droppedDash), "the first dropped group").toBe(404);
  });

  it("a person with no group claim signs in with no error", async () => {
    const r = await signIn({ sub: "pt-nogroups", name: "No Groups" });
    expect(r.callback.status).toBe(302);
    expect(r.session.status).toBe(403);
    // logout-post: a cookie session also gets its csrf value. docs/api.md: the answer names the person (the public label, cut at "@") and nothing else about the actor
    expect(r.session.body).toEqual({ error: "no_access", actor: { label: "No Groups" }, csrf: expect.any(String) });
  });

  it("the role none still answers 403 no_access, groups or not", async () => {
    const r = await signIn({ sub: "pt-none", name: "No Role", groups: ["finance", "ops"] });
    expect(r.session.status).toBe(403);
    expect(r.session.body).toEqual({ error: "no_access", actor: { label: "No Role" }, csrf: expect.any(String) });
    const bearer = await s!.api("GET", "/api/v1/dashboards", undefined, { token: issuer.token({ sub: "pt-none-b", groups: ["finance"] }) });
    expect(bearer.status).toBe(403);
    expect(bearer.body).toEqual({ error: "no_access", actor: { label: expect.any(String) } });
    expect(bearer.body.actor.label).not.toContain("@");
  });
});

describe("labels never hold an address", () => {
  beforeAll(() => start(), 120_000);
  const CASES: [string, Record<string, unknown>, string][] = [
    ["name is an address", { name: "ann@example.com", preferred_username: "ann.p", email: "ann@example.com" }, "ann"],
    ["preferred_username is an address (fullwidth at sign)", { preferred_username: "bob＠corp.example", email: "bob@corp.example" }, "bob"],
    ["email only", { email: "carol@example.com" }, "carol"],
    ["the part before @ is empty", { name: "@example.com" }, "user"],
  ];

  for (const [what, claims, want] of CASES)
    it(`session: ${what} gives the label ${want}`, async () => {
      const r = await signIn({ sub: `pt-label-${want}`, groups: ["analytics"], ...claims });
      expect(r.session.status, JSON.stringify(r.session.body)).toBe(200);
      expect(labelOf(r.session.body)).toBe(want);
      expect(JSON.stringify(r.session.body)).not.toMatch(/[@＠]/);
    });

  it("a label of control characters and 100 characters is stripped and cut to 80", async () => {
    const r = await signIn({ sub: "pt-label-long", groups: ["analytics"], name: `A\u0000B\u001b\u007f${"c".repeat(100)}` });
    expect(r.session.status).toBe(200);
    const l = labelOf(r.session.body) as string;
    expect([...l].filter((ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f), "no control character").toEqual([]);
    expect(l.length).toBeLessThanOrEqual(80);
    expect(l.startsWith("AB")).toBe(true);
  });

  it("a bearer JWT whose name is an address: no answer holds it, and no people label holds an at sign", async () => {
    const src = await s!.api("POST", "/api/v1/sources", { name: "pt oidc CRM", type: "postgres", url: SRC_URL, schema: "crm" }, { token: TOKEN });
    expect(src.status, JSON.stringify(src.body)).toBe(201);
    const jwt = issuer.token({ sub: "pt-bearer-dave", name: "dave@example.com", groups: ["analytics"] });
    const d = await s!.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { ...D, widgets: D.widgets.map((w: Any) => ({ ...w, query: { ...w.query, source: src.body.key } })) } }, { token: jwt });
    expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
    // the version list, the version and the dashboard view show no actor at all; they must show no address either
    for (const path of ["versions", "versions/1", ""]) {
      const t = JSON.stringify((await s!.api("GET", `/api/v1/dashboards/${d.body.id}${path ? `/${path}` : ""}`, undefined, { token: jwt })).body);
      expect(t, path).not.toMatch(/dave@|dave＠|example\.com/);
    }
    const people = await withClient(async (c) => (await c.query("SELECT label FROM people")).rows.map((r) => r.label as string));
    expect(people.filter((l) => /[@＠]/.test(l)), "no label in people holds an at sign").toEqual([]);
  });

  // design 10: people is written at /auth/callback and, for a bearer JWT, at most once in 10 minutes (slice 1e-a)
  it("the people table holds the signed-in people by their cut labels (ann, bob, carol, dave)", async () => {
    const people = await withClient(async (c) => (await c.query("SELECT label FROM people")).rows.map((r) => r.label as string));
    expect(people).toEqual(expect.arrayContaining(["ann", "bob", "carol", "dave"]));
    expect(people.filter((l) => /[@＠]/.test(l))).toEqual([]);
  });
});

describe("the group claim and the role claim", () => {
  it("OIDC_ROLE_CLAIM=roles and OIDC_GROUP_CLAIM=teams: the role comes from roles only", async () => {
    await start({ OIDC_ROLE_CLAIM: "roles", OIDC_GROUP_CLAIM: "teams", OIDC_ROLE_MAP: "editor=editors,admin=admins" });
    const r = await signIn({ sub: "pt-sep", name: "Sep", roles: ["editors"], teams: ["admins", "finance"] });
    expect(r.session.status).toBe(200);
    expect(roleOf(r.session.body), "a teams value that names a role mapping gives no role").toBe("editor");
  });

  it("OIDC_GROUP_CLAIM of 101 characters, with a space or with a !, is a configuration error that names the variable", async () => {
    // an empty value is read as unset (the default), as for the other optional variables
    for (const value of ["a".repeat(101), "bad claim", "teams!"]) {
      const p = spawnCli(["serve"], { DATABASE_URL, PORT: String(await freePort()), AUTH_TOKEN: TOKEN, SECRET_KEY: KEY, OLLAMA_HOST: "http://127.0.0.1:9", OLLAMA_MODEL: "m", AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:1", OIDC_GROUP_CLAIM: value });
      const guard = setTimeout(() => p.child.kill("SIGKILL"), 15_000);
      const code = await p.exit;
      clearTimeout(guard);
      expect(code, JSON.stringify(value)).not.toBe(0);
      expect(p.stderr() + p.stdout(), JSON.stringify(value)).toMatch(/OIDC_GROUP_CLAIM/);
    }
  }, 90_000);
});
