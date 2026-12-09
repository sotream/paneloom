import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, SRC_URL, startService, type Service } from "./api-harness.js";

/* eslint-disable @typescript-eslint/no-explicit-any -- parsed response bodies of the API */
// privacy-activity: privacy switches, hidden columns, new sources and API tokens are written to the audit log, never with a secret.
let s: Service;
const texts = async (kind: string): Promise<string[]> => ((await s.api("GET", `/api/v1/runs?kind=${kind}&limit=200`)).body.runs as any[]).map((r) => r.text).reverse();
const all = async (): Promise<string> => JSON.stringify((await s.api("GET", "/api/v1/runs?limit=200")).body);

beforeAll(async () => {
  await createFixtures();
  s = await startService();
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

describe("settings entries", () => {
  it("one entry per changed switch, none for the stored values or an invalid body", async () => {
    await s.api("PUT", "/api/v1/settings", { includeSamples: false, categoryValues: true, qualitySignals: true, redactColumns: [] });
    const base = (await texts("settings")).length;
    expect((await s.api("PUT", "/api/v1/settings", { includeSamples: true, qualitySignals: false })).status).toBe(200);
    expect((await texts("settings")).slice(base)).toEqual(["Sample values: on", "Row counts and data checks: off"]);
    expect((await s.api("PUT", "/api/v1/settings", { includeSamples: true, qualitySignals: false })).status).toBe(200);
    expect((await s.api("PUT", "/api/v1/settings", { includeSamples: "yes" })).status).toBe(400);
    expect((await texts("settings")).length).toBe(base + 2);
    const e = ((await s.api("GET", "/api/v1/runs?kind=settings")).body.runs as any[])[0];
    expect(e).toMatchObject({ kind: "settings", status: "ok", durationMs: 0 });
    expect(e.actor).toBeTruthy();
  });

  it("hidden columns: added and removed entries by name, none when the list is as it was or omitted", async () => {
    await s.api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: ["email"] });
    const base = (await texts("settings")).length;
    await s.api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: ["leads.name"] });
    expect((await texts("settings")).slice(base).sort()).toEqual(["Column email no longer hidden", "Column leads.name hidden"]);
    await s.api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: ["leads.name"] });
    await s.api("PUT", "/api/v1/settings", { includeSamples: true });
    expect((await texts("settings")).length).toBe(base + 2);
  });

  it("an editor gets 403 and no entry; only an admin reads kind=settings", async () => {
    const ed = (await s.api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body.token as string;
    const base = (await texts("settings")).length;
    expect((await s.api("PUT", "/api/v1/settings", { includeSamples: false }, { token: ed })).status).toBe(403);
    expect((await s.api("GET", "/api/v1/runs?kind=settings", undefined, { token: ed })).status).toBe(403);
    expect((await texts("settings")).length).toBe(base);
    expect(JSON.stringify((await s.api("GET", "/api/v1/runs?kind=nope")).body)).toContain("access or settings.");
  });
});

describe("new sources", () => {
  it("a source is named by its name and type; no host, user or password", async () => {
    const r = await s.api("POST", "/api/v1/sources", { ...crmBody, key: "shop", name: "Shop" });
    expect(r.status).toBe(201);
    expect(await texts("settings")).toContain("Added source Shop (PostgreSQL)");
    const u = new URL(SRC_URL);
    const dump = await all();
    for (const secret of [u.password, u.username, u.hostname]) expect(dump).not.toContain(secret);
  });

  it("a refused source writes no entry", async () => {
    const base = (await texts("settings")).length;
    const u = new URL(SRC_URL);
    u.port = "1";
    const bad = await s.api("POST", "/api/v1/sources", { ...crmBody, key: "bad", name: "Bad", url: u.toString() });
    expect(bad.status).toBe(422);
    expect((await texts("settings")).length).toBe(base);
  });
});

describe("tokens", () => {
  it("created and revoked entries hold the name and role, never the value, hash or id; a second revoke writes none", async () => {
    const base = (await texts("access")).length;
    const c = await s.api("POST", "/api/v1/tokens", { name: "Grafana sync", role: "editor" });
    expect(c.status).toBe(201);
    const value = c.body.token as string;
    expect((await s.api("DELETE", `/api/v1/tokens/${c.body.id}`)).status).toBe(204);
    expect((await s.api("DELETE", `/api/v1/tokens/${c.body.id}`)).status).toBe(204);
    expect((await texts("access")).slice(base)).toEqual(["Created token Grafana sync (editor)", "Revoked token Grafana sync (editor)"]);
    const dump = await all();
    for (const secret of [value, createHash("sha256").update(value).digest("hex"), c.body.id as string]) expect(dump).not.toContain(secret);
    expect(dump).not.toContain(value.slice(0, 8));
  });

  it("a refused creation (role above the creator) and an unknown id write no entry", async () => {
    const ed = (await s.api("POST", "/api/v1/tokens", { name: "ed2", role: "editor" })).body.token as string;
    const base = (await texts("access")).length;
    expect((await s.api("POST", "/api/v1/tokens", { name: "x", role: "admin" }, { token: ed })).status).toBe(403);
    expect((await s.api("DELETE", "/api/v1/tokens/00000000-0000-4000-8000-000000000000")).status).toBe(404);
    expect((await texts("access")).length).toBe(base);
  });
});
