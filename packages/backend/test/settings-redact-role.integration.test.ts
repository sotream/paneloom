import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, startService, type Service } from "./api-harness.js";

/* eslint-disable @typescript-eslint/no-explicit-any -- parsed response bodies of the API */
// settings-redact-role: GET and PUT /settings carry redactColumns for an admin only; the key is absent (not empty) below admin, and the columns stay hidden for everyone.
let s: Service;
let sourceId = "";
let editor: { token: string };
let viewer: { token: string };

const mint = async (role: string) => ({ token: (await s.api("POST", "/api/v1/tokens", { name: role, role })).body.token as string });

beforeAll(async () => {
  await createFixtures();
  s = await startService();
  sourceId = (await s.api("POST", "/api/v1/sources", crmBody)).body.id;
  editor = await mint("editor");
  viewer = await mint("viewer");
  expect((await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["name"] })).status).toBe(200);
}, 120_000);
afterAll(async () => {
  await s?.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
  await s?.stop();
});

describe("redactColumns by role", () => {
  it("an admin reads the list; an editor and a viewer token get no key, the rest of the body unchanged", async () => {
    const a = await s.api("GET", "/api/v1/settings");
    expect(a.status).toBe(200);
    expect(a.body.redactColumns).toEqual(["name"]);
    for (const [who, t] of [["editor", editor], ["viewer", viewer]] as const) {
      const r = await s.api("GET", "/api/v1/settings", undefined, { token: t.token });
      expect(r.status, who).toBe(200);
      expect(r.body, who).not.toHaveProperty("redactColumns");
      expect(JSON.stringify(r.body), who).not.toContain('"name"');
      const keys = (b: object, drop: string[]) => Object.keys(b).filter((k) => !drop.includes(k)).sort();
      expect(keys(r.body, ["jobs"]), who).toEqual(keys(a.body, ["jobs", "redactColumns"]));
      // settings-target-admin: the place of the model is an admin's, the rest of `model` is the same
      const { target, ...modelRest } = a.body.model;
      expect(typeof target, who).toBe("string");
      expect(r.body.model, who).toEqual(modelRest);
      expect(r.body.cityNames, who).not.toHaveProperty("target");
      expect(JSON.stringify(r.body), who).not.toContain(target);
    }
  });

  it("every role gets redactColumnsCount, the admin's PUT answer too; the schema says why a column is hidden", async () => {
    expect((await s.api("GET", "/api/v1/settings")).body.redactColumnsCount).toBe(1);
    for (const t of [editor, viewer]) expect((await s.api("GET", "/api/v1/settings", undefined, { token: t.token })).body.redactColumnsCount).toBe(1);
    const put = await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["name", "*.stage"] });
    expect(put.body.redactColumnsCount).toBe(2);
    const r = await s.api("GET", `/api/v1/sources/${sourceId}/schema`, undefined, { token: viewer.token });
    const cols = r.body.tables.find((t: any) => t.name === "leads").columns;
    expect(cols.find((c: any) => c.name === "name")).toMatchObject({ redacted: true, hiddenBy: "setting" });
    expect(cols.find((c: any) => c.name === "id")).not.toHaveProperty("hiddenBy");
    expect((await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["name"] })).status).toBe(200);
  });

  it("a PUT without redactColumns keeps the stored list", async () => {
    expect((await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["name", "leads.stage"] })).status).toBe(200);
    const r = await s.api("PUT", "/api/v1/settings", { includeSamples: true });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ includeSamples: true, redactColumns: ["name", "leads.stage"], redactColumnsCount: 2 });
    expect((await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["name"] })).body.redactColumns).toEqual(["name"]);
  });

  it("the dashboard list carries createdAt", async () => {
    const r = await s.api("GET", "/api/v1/dashboards");
    for (const d of r.body.dashboards) expect(Number.isNaN(Date.parse(d.createdAt))).toBe(false);
  });

  it("the session answer carries expiresAt: null for the static token, the date for a token with an expiry", async () => {
    expect((await s.api("GET", "/api/v1/session")).body.expiresAt).toBeNull();
    const t = await s.api("POST", "/api/v1/tokens", { name: "short", role: "admin", expiresInDays: 30 });
    const r = await s.api("GET", "/api/v1/session", undefined, { token: t.body.token });
    expect(r.body.expiresAt).toBe(t.body.expiresAt);
  });

  it("the admin's PUT answer carries the list; an editor's and a viewer's PUT is 403 and changes nothing", async () => {
    const ok = await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["name", "leads.stage"] });
    expect(ok.status).toBe(200);
    expect(ok.body.redactColumns).toEqual(["name", "leads.stage"]);
    for (const t of [editor, viewer])
      expect(await s.api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: [] }, { token: t.token })).toMatchObject({ status: 403, body: { error: "forbidden" } });
    expect((await s.api("GET", "/api/v1/settings")).body).toMatchObject({ includeSamples: false, redactColumns: ["name", "leads.stage"] });
    expect((await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["name"] })).status).toBe(200);
  });

  it("the column is still hidden from a viewer: the schema has no leads.name", async () => {
    const r = await s.api("GET", `/api/v1/sources/${sourceId}/schema`, undefined, { token: viewer.token });
    expect(r.status).toBe(200);
    const leads = r.body.tables.find((t: any) => t.name === "leads");
    expect(leads.columns.map((c: any) => c.name)).toContain("stage");
    const name = leads.columns.find((c: any) => c.name === "name");
    // a hidden column is either left out or marked redacted, never shown as a plain column
    expect(name === undefined || name.redacted === true).toBe(true);
  });
});
