import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, D, json, startService, type Service } from "./api-harness.js";

// The data checks are cached per source (quality-signals): seen through the row count in the prompt, with a table that changes between the calls.
let svc: Service;
let src: string;
const insert = () => admin("INSERT INTO crm.sq_t VALUES (1)", "pa_src");
const rowsInPrompt = async (): Promise<number | undefined> => {
  svc.fake.requests.length = 0;
  svc.script([json(D)]);
  await svc.api("POST", "/api/v1/generate", { sourceId: src, request: "Show leads per stage" });
  const m = /"name":"sq_t","kind":"table","rows":(\d+)/.exec(JSON.stringify(svc.fake.requests.map((r) => r.body)).replaceAll('\\"', '"'));
  return m ? Number(m[1]) : undefined;
};

beforeAll(async () => {
  await createFixtures();
  await admin("CREATE TABLE crm.sq_t (x integer); GRANT SELECT ON crm.sq_t TO pa_reader", "pa_src");
  svc = await startService();
  src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
});
afterAll(async () => {
  await svc?.stop();
});

describe("the data-check cache through the API", () => {
  it("reuses within the time, and drops on a source change, the schema route and a settings change", async () => {
    await insert(); // 1 row
    expect(await rowsInPrompt()).toBe(1);
    await insert();
    expect(await rowsInPrompt()).toBe(1); // reused
    await svc.api("PATCH", `/api/v1/sources/${src}`, { currency: "EUR" });
    expect(await rowsInPrompt()).toBe(2);
    await insert();
    expect(await rowsInPrompt()).toBe(2);
    expect((await svc.api("GET", `/api/v1/sources/${src}/schema`)).status).toBe(200);
    expect(await rowsInPrompt()).toBe(3);
    await insert();
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["nope"] });
    expect(await rowsInPrompt()).toBe(4);
    await insert();
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["nope"], qualitySignals: false });
    expect(await rowsInPrompt()).toBeUndefined(); // off: nothing sent, nothing read from the cache
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["nope"], qualitySignals: true });
    expect(await rowsInPrompt()).toBe(5);
  });
});
