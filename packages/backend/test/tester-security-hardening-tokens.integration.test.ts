import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { withClient } from "./helpers.js";

/*
 * Black-box tests of the change security-hardening, delta spec api-tokens ("The API default is 90 days", "The default and never
 * under a parent with an expiry"), written from the delta specs only. it.fails until security-hardening is merged.
 * The request body of the create dialog is in tester-security-hardening-ui.integration.test.ts.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const DAY = 86_400_000;
let s: Service;
let issuer: FakeIssuer;
let o: Service;
const mint = (body: unknown, token?: string) => s.api("POST", "/api/v1/tokens", body, token ? { token } : {});
const days = (iso: string) => (Date.parse(iso) - Date.now()) / DAY;
const near = (iso: string, d: number) => expect(Math.abs(days(iso) - d), `${iso} is ${days(iso)} days away`).toBeLessThan(0.01);

beforeAll(async () => {
  await createFixtures();
  s = await startService();
  issuer = await startFakeIssuer();
  o = await startService(
    { AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform" },
    { reset: false },
  );
}, 180_000);
afterAll(async () => {
  await o?.stop();
  await issuer?.close();
  await s?.stop();
});

describe("the API default is 90 days", () => {
  it.fails("{ name, role } gives 201 with expiresAt 90 days after creation", async () => {
    const r = await mint({ name: "default", role: "viewer" });
    expect(r.status).toBe(201);
    expect(r.body.expiresAt).not.toBeNull();
    near(r.body.expiresAt, 90);
  });

  it.fails("neverExpires: true gives 201 with expiresAt null", async () => {
    const r = await mint({ name: "never", role: "viewer", neverExpires: true });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.expiresAt).toBeNull();
  });

  it("expiresInDays 1 and 365 are accepted and exact; 0 and 366 are 400", async () => {
    near((await mint({ name: "one", role: "viewer", expiresInDays: 1 })).body.expiresAt, 1);
    near((await mint({ name: "year", role: "viewer", expiresInDays: 365 })).body.expiresAt, 365);
    for (const d of [0, 366]) expect((await mint({ name: "bad", role: "viewer", expiresInDays: d })).status, String(d)).toBe(400);
  });

  it("neverExpires with expiresInDays, neverExpires false, and expiresInDays null are each 400 invalid_request", async () => {
    for (const body of [{ neverExpires: true, expiresInDays: 30 }, { neverExpires: false }, { expiresInDays: null }, { neverExpires: "true" }, { neverExpires: 1 }]) {
      const r = await mint({ name: "refused", role: "viewer", ...body });
      expect([r.status, r.body.error], JSON.stringify(body)).toEqual([400, "invalid_request"]);
    }
  });

  it("expiresInDays null alone is 400 (unchanged)", async () => {
    expect((await mint({ name: "null", role: "viewer", expiresInDays: null })).status).toBe(400);
  });

  it("a token that was refused is not created", async () => {
    const list = (await s.api("GET", "/api/v1/tokens")).body as Any;
    const names = (list.items ?? list.tokens ?? list).map((t: { name: string }) => t.name);
    expect(names).not.toContain("refused");
  });

  it("an existing token keeps its expiry, null included, and still works", async () => {
    const t = await mint({ name: "legacy", role: "viewer", expiresInDays: 30 });
    expect(t.status).toBe(201);
    await withClient((c) => c.query("UPDATE api_tokens SET expires_at = NULL WHERE name = 'legacy'"));
    const list = (await s.api("GET", "/api/v1/tokens")).body as Any;
    const row = (list.items ?? list.tokens ?? list).find((x: { name: string }) => x.name === "legacy");
    expect(row.expiresAt).toBeNull();
    expect((await s.api("GET", "/api/v1/session", undefined, { token: t.body.token })).status).toBe(200);
  });
});

describe("the default and never under a parent with an expiry", () => {
  it.fails("an admin token of 30 days: no field expires with the parent; neverExpires is 400 expires_after_parent with maxExpiresAt", async () => {
    const parent = (await mint({ name: "p30", role: "admin", expiresInDays: 30 })).body;
    const a = await mint({ name: "child-default", role: "viewer" }, parent.token);
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect(a.body.expiresAt).toBe(parent.expiresAt);
    const b = await mint({ name: "child-never", role: "viewer", neverExpires: true }, parent.token);
    expect([b.status, b.body.error]).toEqual([400, "expires_after_parent"]);
    expect(b.body.maxExpiresAt).toBe(parent.expiresAt);
  });

  it.fails("a parent that outlives 90 days (365): no field gives 90 days, not the parent's expiry", async () => {
    const parent = (await mint({ name: "p365", role: "admin", expiresInDays: 365 })).body;
    const a = await mint({ name: "child-90", role: "viewer" }, parent.token);
    expect(a.status).toBe(201);
    near(a.body.expiresAt, 90);
  });

  it.fails("a parent that never expires imposes no cap, but no field is still 90 days", async () => {
    const parent = (await mint({ name: "pnever", role: "admin", neverExpires: true })).body;
    const a = await mint({ name: "child-free", role: "viewer" }, parent.token);
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    near(a.body.expiresAt, 90);
    const b = await mint({ name: "child-never2", role: "viewer", neverExpires: true }, parent.token);
    expect(b.status, JSON.stringify(b.body)).toBe(201);
    expect(b.body.expiresAt).toBeNull();
  });

  it.fails("the static AUTH_TOKEN has no parent: neverExpires is allowed", async () => {
    const r = await mint({ name: "static-never", role: "admin", neverExpires: true });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.expiresAt).toBeNull();
  });

  it.fails("a bearer JWT that expires in 300 s: no field expires at its exp; neverExpires is 400 expires_after_parent with maxExpiresAt", async () => {
    const exp = Math.floor(Date.now() / 1000) + 300;
    const jwt = issuer.token({ groups: ["platform"], exp });
    const asIso = new Date(exp * 1000).toISOString();
    const a = await o.api("POST", "/api/v1/tokens", { name: "jwt-default", role: "viewer" }, { token: jwt });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect(a.body.expiresAt).toBe(asIso);
    const b = await o.api("POST", "/api/v1/tokens", { name: "jwt-never", role: "viewer", neverExpires: true }, { token: jwt });
    expect([b.status, b.body.error]).toEqual([400, "expires_after_parent"]);
    expect(b.body.maxExpiresAt).toBe(asIso);
  });
});
