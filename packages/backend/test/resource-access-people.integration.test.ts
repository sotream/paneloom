import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { withClient } from "./helpers.js";

// per-resource-access 1e-a: the people upsert at sign-in and, for a bearer JWT, at most once in 10 minutes per id; the label is the cut one, no email.
let svc: Service;
let issuer: FakeIssuer;
const people = async (id?: string) => (await withClient((c) => c.query("SELECT id, label, last_seen_at FROM people" + (id ? " WHERE id = $1" : ""), id ? [id] : []))).rows;

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
  svc = await startService({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "editor=analytics" });
}, 120_000);
afterAll(async () => {
  await svc?.stop();
  await issuer?.close();
});

describe("people", () => {
  it("a bearer JWT writes its person once in 10 minutes, with the cut label", async () => {
    const jwt = issuer.token({ sub: "bearer-1", name: "ada@example.com", groups: ["analytics"] });
    const first = await svc.api("GET", "/api/v1/session", undefined, { token: jwt });
    expect(first.status).toBe(200);
    const [row] = await people();
    expect(row!.label).toBe("ada");
    expect(JSON.stringify(await people())).not.toContain("@");
    await withClient((c) => c.query("UPDATE people SET last_seen_at = 'epoch', label = 'old' WHERE id = $1", [row!.id]));
    await svc.api("GET", "/api/v1/session", undefined, { token: jwt });
    // inside the window: no second write
    expect((await people(row!.id))[0]).toMatchObject({ label: "old" });
    // and an editor sees the person through GET /people, without an email
    const list = await svc.api("GET", "/api/v1/people?q=old", undefined, { token: jwt });
    expect(list.status).toBe(200);
    expect(list.body.people).toEqual([{ id: row!.id, label: "old", lastSeenAt: expect.any(String) }]);
  });

  it("a sign-in writes the person (upsert, the label refreshed)", async () => {
    const base = `http://127.0.0.1:${svc.port}`;
    issuer.user = { sub: "cookie-1", preferred_username: "grace@example.com", groups: ["analytics"] };
    const login = await fetch(`${base}/auth/login`, { redirect: "manual" });
    const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]!).join("; ");
    const auth = await fetch(login.headers.get("location")!, { redirect: "manual" });
    const cb = await fetch(auth.headers.get("location")!, { redirect: "manual", headers: { cookie } });
    expect(cb.status).toBe(302);
    const rows = (await people()).filter((r) => r.label === "grace");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toMatch(/^u_[0-9a-f]{32}$/);
  });
});
