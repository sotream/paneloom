import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crmBody, createFixtures, D, startService, type Service } from "./api-harness.js";

let svc: Service;
const CSV = "id,name,amount\n1,a,10\n2,b,20\n";
const json = (id: string) => `/api/v1/sources/${id}`;

beforeAll(async () => {
  await createFixtures();
  svc = await startService();
});
afterAll(async () => {
  await svc?.stop();
});

describe("a source's currency", () => {
  it("a source created without one has none, and every source route returns the field", async () => {
    const created = await svc.api("POST", "/api/v1/sources", crmBody);
    expect([created.status, created.body.currency]).toEqual([201, null]);
    expect((await svc.api("GET", json(created.body.id))).body.currency).toBeNull();
    expect((await svc.api("GET", "/api/v1/sources")).body.sources.every((s: { currency: unknown }) => "currency" in s)).toBe(true);
    await svc.api("DELETE", json(created.body.id));
  });

  it("a source created with a currency has it; an invalid code is a 400 at /currency and creates nothing", async () => {
    const ok = await svc.api("POST", "/api/v1/sources", { ...crmBody, currency: "USD" });
    expect([ok.status, ok.body.currency]).toEqual([201, "USD"]);
    await svc.api("DELETE", json(ok.body.id));
    for (const bad of ["EURO", "eur", "XXQ", "", 3, "U$D"]) {
      const r = await svc.api("POST", "/api/v1/sources", { ...crmBody, currency: bad });
      expect([r.status, r.body.error, r.body.issues?.[0]?.path], JSON.stringify(bad)).toEqual([400, "invalid_request", "/currency"]);
    }
    expect((await svc.api("GET", "/api/v1/sources")).body.sources).toHaveLength(0);
  });

  it("PATCH sets, changes and clears it, and answers the updated source", async () => {
    const id = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
    expect((await svc.api("PATCH", json(id), { currency: "EUR" })).body).toMatchObject({ id, currency: "EUR" });
    expect((await svc.api("GET", "/api/v1/sources")).body.sources[0].currency).toBe("EUR");
    expect((await svc.api("PATCH", json(id), { currency: "UAH" })).body.currency).toBe("UAH");
    const cleared = await svc.api("PATCH", json(id), { currency: null });
    expect([cleared.status, cleared.body.currency]).toEqual([200, null]);
    await svc.api("DELETE", json(id));
  });

  it("PATCH accepts only name and currency, a known code, and an existing source", async () => {
    const id = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
    const unknownKey = await svc.api("PATCH", json(id), { currency: "EUR", key: "x" });
    expect([unknownKey.status, unknownKey.body.error, unknownKey.body.issues[0].path]).toEqual([400, "invalid_request", "/key"]);
    expect((await svc.api("PATCH", json(id), {})).body.error).toBe("invalid_request");
    expect((await svc.api("PATCH", json(id), { currency: "eur" })).body.issues[0].path).toBe("/currency");
    expect((await svc.api("GET", json(id))).body.currency).toBeNull();
    const missing = await svc.api("PATCH", json("00000000-0000-4000-8000-000000000000"), { currency: "EUR" });
    expect([missing.status, missing.body.error]).toEqual([404, "source_not_found"]);
    await svc.api("DELETE", json(id));
  });

  it("a CSV source takes the currency as a query parameter", async () => {
    const up = (query: string) => svc.api("POST", `/api/v1/sources/csv?${query}`, undefined, { raw: CSV, headers: { "content-type": "text/csv" } });
    const r = await up("key=sales&name=Sales&currency=PLN");
    expect([r.status, r.body.currency]).toEqual([201, "PLN"]);
    const bad = await up("key=other&name=Other&currency=nope");
    expect([bad.status, bad.body.issues?.[0]?.path]).toEqual([400, "/currency"]);
    const none = await up("key=plain&name=Plain");
    expect(none.body.currency).toBeNull();
    for (const x of [r, none]) await svc.api("DELETE", json(x.body.id));
  });

  it("the run result carries the source's currency, or null", async () => {
    const src = await svc.api("POST", "/api/v1/sources", { ...crmBody, currency: "UAH" });
    const dash = await svc.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: D });
    const w = D.widgets[0]!.id;
    expect((await svc.api("POST", `/api/v1/dashboards/${dash.body.id}/widgets/${w}/run`)).body.currency).toBe("UAH");
    await svc.api("PATCH", json(src.body.id), { currency: null });
    expect((await svc.api("POST", `/api/v1/dashboards/${dash.body.id}/widgets/${w}/run`)).body.currency).toBeNull();
    await svc.api("DELETE", `/api/v1/dashboards/${dash.body.id}`);
    await svc.api("DELETE", json(src.body.id));
  });
});
