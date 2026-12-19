import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";

/*
 * Black-box tests of the change security-hardening, delta spec sources-api ("Settings show the model target to an admin only"),
 * written from the delta specs only. it.fails until security-hardening is merged. The viewer intro text is in
 * tester-security-hardening-ui.integration.test.ts.
 */

let s: Service;
const tok: Record<string, string> = {};
const OLLAMA = "http://ollama:11434";
const as = (role: string, method: string, body?: unknown) => s.api(method, "/api/v1/settings", body, { token: tok[role] });
const put = (role: string) => as(role, "PUT", { includeSamples: false, categoryValues: true, qualitySignals: true, redactColumns: [] });

beforeAll(async () => {
  await createFixtures();
  s = await startService({ OLLAMA_HOST: OLLAMA });
  for (const role of ["viewer", "editor"]) tok[role] = (await s.api("POST", "/api/v1/tokens", { name: role, role, expiresInDays: 1 })).body.token;
  tok.admin = (await s.api("POST", "/api/v1/tokens", { name: "admin", role: "admin", expiresInDays: 1 })).body.token;
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

describe("model.target by role", () => {
  it.fails("a viewer and an editor get no target key and the text ollama:11434 is nowhere in the body", async () => {
    for (const role of ["viewer", "editor"]) {
      const r = await as(role, "GET");
      expect(r.status, role).toBe(200);
      expect(r.body.model, role).not.toHaveProperty("target");
      expect(JSON.stringify(r.body), role).not.toContain("ollama:11434");
    }
  });

  it("provider and location are unchanged for them, equal to the admin's", async () => {
    const a = (await as("admin", "GET")).body.model;
    for (const role of ["viewer", "editor"]) {
      const m = (await as(role, "GET")).body.model;
      expect(["local", "remote"]).toContain(m.location);
      expect(m.provider).toBe(a.provider);
      expect(m.location).toBe(a.location);
      for (const k of Object.keys(a).filter((k) => k !== "target")) expect(m[k], `${role}.${k}`).toEqual(a[k]);
    }
  });

  it("an admin sees target ollama:11434 on GET and on PUT", async () => {
    expect((await as("admin", "GET")).body.model.target).toBe("ollama:11434");
    const r = await put("admin");
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.model.target).toBe("ollama:11434");
  });

  it("a viewer's and an editor's PUT is 403 and leaks no target", async () => {
    for (const role of ["viewer", "editor"]) {
      const r = await put(role);
      expect(r.status, role).toBe(403);
      expect(JSON.stringify(r.body)).not.toContain("ollama:11434");
    }
  });
});
