/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are loose JSON */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, json, startService, type Service } from "./api-harness.js";

// value-synonyms and the ADDED requirement of value-merge-chat (backend): the request, every gate of what may be sent, the cache, the finding, the pick. A scripted model, no real one.
let svc: Service;
let editor: string;
let viewer: string;
let srcId: string;
const say = (text: string) => json({ outcome: "message", text });
const q = (table: string, field: string) => ({ source: "crm", table, measures: [{ agg: "count", alias: "n" }], dimensions: [{ field, alias: field }], filters: [], orderBy: [{ by: field, dir: "asc" }], limit: 50 });
const dashboard = async (table: string, field = "city"): Promise<string> => {
  const widgets = [{ id: "by", component: "BarChart", props: { title: "By" }, query: q(table, field), layout: { col: 0, row: 0, w: 6, h: 3 }, confidence: 0.9 }];
  const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: { version: 2, title: table, widgets } });
  expect(d.status).toBe(201);
  return d.body.id;
};
const send = async (id: string, message = "sort by name", token = editor) => {
  const v = (await svc.api("GET", `/api/v1/dashboards/${id}`)).body.version;
  return svc.api("POST", `/api/v1/dashboards/${id}/chat`, { message, baseVersion: v }, { token });
};
const chatCalls = () => svc.fake.requests.filter((r) => r.path === "/api/chat");
const synonymCalls = () => chatCalls().filter((r) => JSON.stringify(r).includes("<values>"));
const settings = (redactColumns: string[] = [], categoryValues = true) => svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns, categoryValues });
const rules = async () => (await svc.api("GET", `/api/v1/sources/${srcId}/value-rules`)).body.rules as any[];
const texts = async () => ((await svc.api("GET", "/api/v1/runs?kind=settings&limit=200")).body.runs as any[]).map((r) => r.text);
const KYIV = { groups: [["Kyiv", "Kiev", "Київ"]] };

beforeAll(async () => {
  await createFixtures();
  const cities = (t: string) => `CREATE TABLE crm.${t} (id serial PRIMARY KEY, city text, first_name text, ssn text, note text);
    INSERT INTO crm.${t} (city, first_name, ssn, note) VALUES ('Kyiv','Anna','111','x'),('Kyiv','Bo','222','x'),('Kyiv','Cy','333','x'),('Kiev','Di','444','x'),('Kiev','Ed','555','x'),('Київ','Flo','666','x'),('Київ','Gus','777','x'),('Lviv','Hal','888','x');
    GRANT SELECT ON crm.${t} TO pa_reader;`;
  await admin(
    [
      ...["cities_a", "cities_hidden", "cities_off", "cities_fail", "cities_none", "cities_keep", "cities_other"].map(cities),
      `CREATE TABLE crm.cities_many (id serial PRIMARY KEY, city text); INSERT INTO crm.cities_many (city) SELECT 'c' || g FROM generate_series(1, 21) g; GRANT SELECT ON crm.cities_many TO pa_reader;`,
      `CREATE TABLE crm.cities_long (id serial PRIMARY KEY, city text); INSERT INTO crm.cities_long (city) VALUES (repeat('x', 65)), ('Kyiv'), ('Kiev'); GRANT SELECT ON crm.cities_long TO pa_reader;`,
      `CREATE TABLE crm.cities_code (id serial PRIMARY KEY, city text); INSERT INTO crm.cities_code (city) VALUES ('Kyiv'), ('kyiv'), ('Kiev'), ('Київ'); GRANT SELECT ON crm.cities_code TO pa_reader;`,
      `CREATE TABLE crm.cities_uniq (city text PRIMARY KEY); INSERT INTO crm.cities_uniq VALUES ('Kyiv'), ('Kiev'), ('Київ'); GRANT SELECT ON crm.cities_uniq TO pa_reader;`,
    ].join("\n"),
    "pa_src",
  );
  svc = await startService();
  editor = (await svc.api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body.token;
  viewer = (await svc.api("POST", "/api/v1/tokens", { name: "vw", role: "viewer" })).body.token;
  srcId = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id;
});
afterAll(async () => {
  await svc?.stop();
});

describe("a suggestion becomes a card", () => {
  let id: string;
  it("one request of values only, then a finding of three spellings with origin ai; nothing is merged", async () => {
    id = await dashboard("cities_a");
    svc.script([say("Sorted."), json(KYIV)]);
    const r = await send(id);
    expect(r.status).toBe(200);
    expect(synonymCalls()).toHaveLength(1);
    expect(r.body.finding).toMatchObject({ outcome: "propose_merge", text: "In “city” I found 3 spellings of one value. Merge them?" });
    const d = r.body.finding.detail;
    expect(d).toMatchObject({ origin: "ai", kind: "merge", table: "cities_a", column: "city" });
    expect(d.groups).toHaveLength(1);
    expect(d.groups[0]).toMatchObject({ name: "Kyiv", rows: 7, status: "pending" });
    expect(d.groups[0].values.map((v: any) => v.value).sort()).toEqual(["Kiev", "Kyiv", "Київ"]);
    expect(await rules()).toHaveLength(0);
    expect((await svc.api("POST", `/api/v1/dashboards/${id}/widgets/by/run`)).body.rows).toHaveLength(4);
  });

  it("the request holds only city values: no table, no column, no row count, nothing of first_name, ssn or note", () => {
    const body = JSON.stringify(synonymCalls()[0]);
    for (const word of ["cities_a", "first_name", "ssn", "note", "Anna", "111", "Lviv\\u003c", "rows", "crm"]) expect(body, word).not.toContain(word);
    expect(body).toContain("Kyiv");
    expect(body).toContain("Лviv".replace("Л", "L"));
  });

  it("the finding is not repeated while it is undecided, and no second request is sent", async () => {
    svc.script([say("Fine.")]);
    const calls = synonymCalls().length;
    const r = await send(id);
    expect(r.body.finding).toBeUndefined();
    expect(synonymCalls()).toHaveLength(calls);
  });

  it("the model does not see the finding", async () => {
    expect(JSON.stringify(chatCalls().at(-1))).not.toContain("spellings of one value");
  });

  it("Merge makes an ordinary rule, a version and an Activity text ending with (suggested by AI)", async () => {
    const f = (await svc.api("GET", `/api/v1/dashboards/${id}/chat`)).body.messages.findLast((m: any) => m.outcome === "propose_merge");
    const calls = chatCalls().length;
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/chat/finding`, { messageId: f.id, action: "merge" }, { token: editor });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(chatCalls()).toHaveLength(calls);
    expect(r.body.assistant).toMatchObject({ outcome: "merged", text: "Merged 3 spellings of “city” as “Kyiv”." });
    expect((await rules())[0]).toMatchObject({ name: "Kyiv", column: "city", active: true });
    expect((await texts()).some((t) => t === "Value rule added: 3 spellings merged in “city” (CRM) (suggested by AI)")).toBe(true);
    const rows = Object.fromEntries((await svc.api("POST", `/api/v1/dashboards/${id}/widgets/by/run`)).body.rows.map((x: any) => [x.city, x.n]));
    expect(rows).toMatchObject({ Kyiv: 7, Lviv: 1 });
  });
});

describe("what may be sent: every gate", () => {
  // the dashboard is made first (a hidden column cannot be read by a new widget), then the setting changes, then a turn ends
  const none = async (table: string, field = "city", prep?: () => Promise<unknown>) => {
    const id = await dashboard(table, field);
    svc.script([say("Sorted."), json(KYIV)]);
    await prep?.();
    const calls = synonymCalls().length;
    const r = await send(id);
    expect(r.status).toBe(200);
    expect(r.body.finding).toBeUndefined();
    expect(synonymCalls()).toHaveLength(calls);
  };

  it("categoryValues off: no read and no request", async () => {
    try {
      await none("cities_off", "city", () => settings([], false));
    } finally {
      await settings([], true);
    }
  });

  it("a hidden city (redactColumns): never sent", async () => {
    try {
      await none("cities_hidden", "city", () => settings(["cities_hidden.city"]));
    } finally {
      await settings([]);
    }
  });

  it("a hidden city by the bare column name", async () => {
    try {
      await none("cities_other", "city", () => settings(["city"]));
    } finally {
      await settings([]);
    }
  });

  it("a column that is not city: first_name, note", async () => {
    for (const field of ["first_name", "note"]) await none("cities_other", field);
  });

  it("over the cap: 21 keys, or a value of 65 characters", async () => {
    await none("cities_many");
    await none("cities_long");
  });

  it("a column unique by the catalog", async () => {
    await none("cities_uniq");
  });

  it("a viewer cannot take a turn, so no request", async () => {
    const id = await dashboard("cities_other");
    const calls = synonymCalls().length;
    expect((await send(id, "sort", viewer)).status).toBe(403);
    expect(synonymCalls()).toHaveLength(calls);
  });

  it("the settings line: cityNames follows the setting and model.categories keeps its keys", async () => {
    const on = (await svc.api("GET", "/api/v1/settings")).body;
    expect(on.cityNames).toMatchObject({ sent: true, categories: { cityNames: true } });
    expect(Object.keys(on.model.categories).sort()).toEqual(["categoryValues", "qualitySignals", "request", "samples", "schema"]);
    await settings([], false);
    try {
      expect((await svc.api("GET", "/api/v1/settings")).body.cityNames.sent).toBe(false);
    } finally {
      await settings([], true);
    }
  });
});

describe("a failure is no finding; no groups is remembered; code comes first; keep separate is remembered", () => {
  it("a bad answer: the turn is as without the feature, and the next turn within 60 seconds does not retry", async () => {
    const id = await dashboard("cities_fail");
    svc.script([say("Sorted."), { content: "not json" }]);
    const r = await send(id);
    expect(r.status).toBe(200);
    expect(r.body.outcome).toBe("message");
    expect(r.body.finding).toBeUndefined();
    const calls = synonymCalls().length;
    expect(calls).toBeGreaterThan(0);
    svc.script([say("Again.")]);
    expect((await send(id)).body.finding).toBeUndefined();
    expect(synonymCalls()).toHaveLength(calls);
  });

  it("no group is cached: four turns cost one request", async () => {
    const id = await dashboard("cities_none");
    const before = synonymCalls().length;
    for (let i = 0; i < 4; i++) {
      svc.script([say("Sorted."), json({ groups: [] })]);
      const r = await send(id);
      expect(r.body.finding).toBeUndefined();
    }
    expect(synonymCalls().length - before).toBe(1);
  });

  it("a group the code finds comes first, and no synonym request is sent in that turn", async () => {
    const id = await dashboard("cities_code");
    svc.script([say("Sorted."), json(KYIV)]);
    const calls = synonymCalls().length;
    const r = await send(id);
    expect(r.body.finding.detail.origin).toBeUndefined();
    expect(r.body.finding.text).toBe("In “city” I found 2 spellings of one value. Merge them?");
    expect(synonymCalls()).toHaveLength(calls);
  });

  it("Keep separate is remembered: the same suggestion is not made again", async () => {
    const id = await dashboard("cities_keep");
    svc.script([say("Sorted."), json(KYIV)]);
    const f = (await send(id)).body.finding;
    expect(f.detail.origin).toBe("ai");
    const k = await svc.api("POST", `/api/v1/dashboards/${id}/chat/finding`, { messageId: f.id, action: "keep" }, { token: editor });
    expect(k.status).toBe(200);
    svc.script([say("Again."), json(KYIV)]);
    const calls = synonymCalls().length;
    const r = await send(id);
    expect(r.body.finding).toBeUndefined();
    expect(synonymCalls()).toHaveLength(calls);
  });
});
