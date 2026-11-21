import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, D, json, startService, type Service } from "./api-harness.js";

/*
 * Black-box tests of schema-quality-signals "The setting" and "The data checks are cached per source" (quality-signals), from the spec only.
 * The cache is observed through its effect: the source table is changed behind the service (rows are added, one amount made negative) and
 * the `rows` in the next prompt says whether the data checks were computed again. Expiry after 5 minutes cannot be observed black-box
 * (no clock control in a running service), and CSV replace needs a CSV source: both are listed in the hand-over, not tested here.
 */
let svc: Service;
let editor: string;
let viewer: string;
let sourceId = "";
const S = "/api/v1/settings";
// the body of the old contract (includeSamples, redactColumns) is always present: only `qualitySignals` is new and optional
const put = (body: Record<string, unknown>, token?: string) => svc.api("PUT", S, { includeSamples: false, redactColumns: [], ...body }, token ? { token } : {});
const sql = (q: string) => admin(q, "pa_src");
/** Generates a dashboard and returns the text of the one model request it sent. */
const prompt = async (): Promise<string> => {
  svc.fake.requests.length = 0;
  svc.script([json(D)]);
  const r = await svc.api("POST", "/api/v1/generate", { sourceId, request: "Leads per stage" });
  expect(r.status).toBe(200);
  const reqs = svc.fake.requests.filter((q) => q.path === "/api/chat");
  // a hidden column may make the scripted dashboard invalid and start repair calls: the first request is the one that carries the schema
  expect(reqs.length).toBeGreaterThanOrEqual(1);
  return JSON.stringify(reqs[0]!.body);
};
const rowsIn = (p: string): number | undefined => {
  const m = /\\"rows\\":(\d+)/.exec(p);
  return m ? Number(m[1]) : undefined;
};
let nextId = 1000;
let total = 30;
const addRow = async (amount = 5) => {
  total++;
  await sql(`INSERT INTO crm.leads (id, name, stage, amount) VALUES (${nextId++}, 'x', 'new', ${amount})`);
};

beforeAll(async () => {
  await createFixtures();
  svc = await startService();
  sourceId = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id;
  editor = (await svc.api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body.token;
  viewer = (await svc.api("POST", "/api/v1/tokens", { name: "vi", role: "viewer" })).body.token;
}, 120_000);
afterAll(async () => {
  await svc?.stop();
});

describe("the setting", () => {
  it("is on by default for every role, and model.categories.qualitySignals equals it", async () => {
    for (const t of [undefined, editor, viewer]) {
      const r = await svc.api("GET", S, undefined, t ? { token: t } : {});
      expect(r.status).toBe(200);
      expect(r.body.qualitySignals).toBe(true);
      expect(r.body.model.categories.qualitySignals).toBe(true);
    }
  });
  it("only an admin changes it; a bad type is 400 invalid_request; absent leaves it unchanged (old clients)", async () => {
    for (const t of [editor, viewer]) expect(await put({ qualitySignals: false }, t)).toMatchObject({ status: 403 });
    expect((await svc.api("GET", S)).body.qualitySignals).toBe(true);
    for (const bad of ["false", 0, null, {}]) expect(await put({ qualitySignals: bad })).toMatchObject({ status: 400, body: { error: "invalid_request" } });
    const old = await put({ includeSamples: false, redactColumns: [] });
    expect(old.status).toBe(200);
    expect(old.body.qualitySignals).toBe(true);
    const off = await put({ qualitySignals: false });
    expect(off.status).toBe(200);
    expect([off.body.qualitySignals, off.body.model.categories.qualitySignals]).toEqual([false, false]);
    expect((await put({ includeSamples: false, redactColumns: [] })).body.qualitySignals).toBe(false);
    expect((await svc.api("GET", S, undefined, { token: viewer })).body).toMatchObject({ qualitySignals: false, model: { categories: { qualitySignals: false } } });
    expect((await put({ qualitySignals: true })).body.qualitySignals).toBe(true);
  });
});

describe("the prompt", () => {
  it("off: none of the fields and none of the instruction text", async () => {
    await put({ qualitySignals: false });
    const p = await prompt();
    for (const f of ['\\"rows\\"', '\\"unique\\"', '\\"duplicates\\"', '\\"hasNegative\\"', '\\"hasZero\\"', "rowsMore"]) expect(p, f).not.toContain(f);
  });
  it("on: row count and unique id, no value", async () => {
    await put({ qualitySignals: true });
    const p = await prompt();
    expect(rowsIn(p)).toBe(30);
    expect(p).toContain('\\"unique\\":true');
    expect(p).not.toMatch(/CANARY-SAMPLE/);
  });
});

describe("the cache", () => {
  it("a second call reuses the data checks (the source changed behind it is not seen)", async () => {
    await put({ qualitySignals: true }); // a clean cache
    expect(rowsIn(await prompt())).toBe(30);
    await addRow();
    expect(rowsIn(await prompt())).toBe(30);
  });
  it("reading the schema through the schema route drops the entry", async () => {
    const r = await svc.api("GET", `/api/v1/sources/${sourceId}/schema`);
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.body)).not.toMatch(/"rows"|"rowsMore"|"unique"|"duplicates"|"hasNegative"|"hasZero"/);
    expect(rowsIn(await prompt())).toBe(total);
  });
  it("a change of the source drops the entry", async () => {
    await addRow();
    expect(rowsIn(await prompt())).toBe(31);
    expect((await svc.api("PATCH", `/api/v1/sources/${sourceId}`, { currency: "EUR" })).status).toBe(200);
    expect(rowsIn(await prompt())).toBe(total);
  });
  it("a change of redactColumns, categoryValues or qualitySignals drops every entry", async () => {
    for (const body of [{ includeSamples: false, redactColumns: ["name"] }, { includeSamples: false, redactColumns: ["name"], categoryValues: false }, { includeSamples: false, redactColumns: ["name"], categoryValues: true }]) {
      await addRow();
      const before = rowsIn(await prompt())!; // cached
      await addRow();
      expect(rowsIn(await prompt()), "cached").toBe(before);
      expect((await put(body)).status).toBe(200);
      expect(rowsIn(await prompt()), JSON.stringify(body)).toBe(total);
    }
    await put({ includeSamples: false, redactColumns: [] });
    await addRow();
    const c = rowsIn(await prompt())!;
    await addRow();
    expect((await put({ qualitySignals: false })).status).toBe(200);
    await prompt();
    expect((await put({ qualitySignals: true })).status).toBe(200);
    expect(rowsIn(await prompt())).toBe(total);
  });
  it("with it off nothing is read from or written to the cache", async () => {
    await put({ qualitySignals: false });
    await prompt();
    await addRow();
    await put({ qualitySignals: true }); // clears
    const c = rowsIn(await prompt())!;
    await put({ qualitySignals: false });
    await addRow();
    // turning it back on must not find a stale entry from the off period
    await put({ qualitySignals: true });
    expect(rowsIn(await prompt())).toBe(total);
  });
  it("a hidden column added: no prompt carries it or its flag, though the cache held it", async () => {
    await put({ includeSamples: false, redactColumns: [] });
    await put({ qualitySignals: false });
    await put({ qualitySignals: true }); // a clean cache
    await addRow(-7);
    const p = await prompt();
    expect(p).toContain('\\"hasNegative\\":true');
    expect(p).toContain('\\"name\\":\\"amount\\"');
    await put({ includeSamples: false, redactColumns: ["amount"] });
    const h = await prompt();
    expect(h).not.toContain('\\"name\\":\\"amount\\"'); // the rules text may say "amount paid"; the schema block must not list the column
    expect(h).not.toContain('\\"hasNegative\\":true'); // the rules text names the key; a flag is `:true`
    await put({ includeSamples: false, redactColumns: [] });
  });
});
