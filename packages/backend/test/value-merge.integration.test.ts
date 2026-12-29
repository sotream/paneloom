/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are loose JSON */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, json, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

// value-merge-chat (backend): the finding after a turn, the pick, Undo, a merge by hand and the guard on the model's words.
let svc: Service;
let editor: string;
let viewer: string;
let srcId: string;
let dashId: string;
const q = (over: Record<string, unknown> = {}) => ({ source: "crm", table: "dirty", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "city", alias: "city" }], filters: [], orderBy: [{ by: "city", dir: "asc" }], limit: 20, ...over });
const send = async (message: string, token?: string) => {
  const v = (await svc.api("GET", `/api/v1/dashboards/${dashId}`)).body.version;
  return svc.api("POST", `/api/v1/dashboards/${dashId}/chat`, { message, baseVersion: v }, token ? { token } : {});
};
const pick = (body: unknown, token?: string) => svc.api("POST", `/api/v1/dashboards/${dashId}/chat/finding`, body, token ? { token } : {});
const thread = async () => (await svc.api("GET", `/api/v1/dashboards/${dashId}/chat`)).body.messages as any[];
const rules = async () => (await svc.api("GET", `/api/v1/sources/${srcId}/value-rules`)).body.rules as any[];
const run = async () => Object.fromEntries((await svc.api("POST", `/api/v1/dashboards/${dashId}/widgets/by-city/run`)).body.rows.map((x: any) => [x.city, x.n]));
const versions = async () => (await svc.api("GET", `/api/v1/dashboards/${dashId}/versions`)).body.versions as any[];
const modelCalls = () => svc.fake.requests.filter((r) => r.path === "/api/chat").length;
const say = (text: string) => json({ outcome: "message", text });
const dropCache = () => svc.api("GET", `/api/v1/sources/${srcId}/schema`);
const texts = async () => ((await svc.api("GET", "/api/v1/runs?kind=settings&limit=200")).body.runs as any[]).map((r) => r.text);

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE TABLE crm.dirty (id serial PRIMARY KEY, city text, ship_city text);
     INSERT INTO crm.dirty (city) SELECT 'Kyiv' FROM generate_series(1, 5);
     INSERT INTO crm.dirty (city) SELECT 'kyiv' FROM generate_series(1, 3);
     INSERT INTO crm.dirty (city) SELECT 'KYIV' FROM generate_series(1, 2);
     INSERT INTO crm.dirty (city) VALUES ('Kyiv '), ('Kiev'), ('Kiev'), ('Kiev'), ('Kiev'), ('Київ'), ('Lviv'), (NULL);
     GRANT SELECT ON crm.dirty TO pa_reader`,
    "pa_src",
  );
  svc = await startService();
  editor = (await svc.api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body.token;
  viewer = (await svc.api("POST", "/api/v1/tokens", { name: "vw", role: "viewer" })).body.token;
  srcId = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id;
  const widgets = [{ id: "by-city", component: "BarChart", props: { title: "By city" }, query: q(), layout: { col: 0, row: 0, w: 6, h: 3 }, confidence: 0.9 }];
  const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: { version: 2, title: "Cities", widgets } });
  expect(d.status).toBe(201);
  dashId = d.body.id;
});
afterAll(async () => {
  await svc?.stop();
});

describe("a finding after a turn", () => {
  it("is made after a message turn, with the groups in its detail; a viewer's thread has the same detail (the column is not hidden)", async () => {
    svc.script([say("Sorted.")]);
    const r = await send("sort by city");
    expect(r.status).toBe(200);
    expect(r.body.finding).toMatchObject({ role: "assistant", outcome: "propose_merge", text: "In “city” I found 4 spellings of one value. Merge them?" });
    const d = r.body.finding.detail;
    expect(d).toMatchObject({ kind: "merge", table: "dirty", column: "city", rows: 17 });
    expect(d.groups).toHaveLength(1);
    expect(d.groups[0]).toMatchObject({ name: "Kyiv", rows: 11, status: "pending" });
    expect(d.groups[0].values).toEqual([{ value: "Kyiv", rows: 5 }, { value: "kyiv", rows: 3 }, { value: "KYIV", rows: 2 }, { value: "Kyiv ", rows: 1 }]);
    const asViewer = (await svc.api("GET", `/api/v1/dashboards/${dashId}/chat`, undefined, { token: viewer })).body.messages.at(-1);
    expect(asViewer.outcome).toBe("propose_merge");
    expect(asViewer.detail.groups[0].values).toEqual(d.groups[0].values);
  });

  it("is not made again while the same finding is undecided", async () => {
    svc.script([say("Fine.")]);
    const r = await send("anything");
    expect(r.body.finding).toBeUndefined();
  });

  it("is not sent to the model", async () => {
    svc.script([say("Fine.")]);
    await send("and again");
    const last = JSON.stringify(svc.fake.requests.filter((x) => x.path === "/api/chat").at(-1));
    expect(last).not.toContain("spellings of one value");
  });
});

describe("a pick", () => {
  it("Merge with an edited name: rules, a version of reason merge, the composed answer, the audit row", async () => {
    const f = (await thread()).findLast((m) => m.outcome === "propose_merge");
    const before = (await versions())[0].version;
    expect((await pick({ messageId: f.id, action: "merge", names: { 0: "Kyiv city" } }, viewer)).status).toBe(403);
    const calls = modelCalls();
    const r = await pick({ messageId: f.id, action: "merge", groups: [0], names: { 0: "Kyiv city" } }, editor);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(modelCalls()).toBe(calls);
    expect(r.body.user.text).toBe("Merge");
    expect(r.body.assistant).toMatchObject({ outcome: "merged", text: "Merged 4 spellings of “city” as “Kyiv city”.", version: before + 1 });
    expect(r.body.assistant.detail.rows).toEqual(["city · 4 spellings — merged"]);
    expect(r.body.finding.detail.groups[0].status).toBe("merged");
    const v = await versions();
    expect(v[0]).toMatchObject({ version: before + 1, reason: "merge" });
    const docs = await Promise.all([before, before + 1].map(async (n) => (await svc.api("GET", `/api/v1/dashboards/${dashId}/versions/${n}`)).body.dashboard));
    expect(docs[1]).toEqual(docs[0]);
    expect(await rules()).toHaveLength(1);
    expect((await rules())[0]).toMatchObject({ name: "Kyiv city", column: "city", active: true });
    expect(await run()).toMatchObject({ "Kyiv city": 11, Kiev: 4 });
    expect(await texts()).toContain("Value rule added: 4 spellings merged in “city” (CRM)");
    const dump = JSON.stringify((await svc.api("GET", "/api/v1/runs?kind=settings&limit=200")).body);
    expect(dump).not.toMatch(/Kyiv city|KYIV|kyiv/);
  });

  it("a decided group is 409 finding_decided and stores nothing", async () => {
    const f = (await thread()).findLast((m) => m.outcome === "propose_merge");
    const n = (await versions()).length;
    const r = await pick({ messageId: f.id, action: "merge" }, editor);
    expect([r.status, r.body.error]).toEqual([409, "finding_decided"]);
    expect((await versions()).length).toBe(n);
  });

  it("the usual Undo of the merge version deletes its rules and the finding can be made again", async () => {
    const cur = (await versions())[0];
    expect(cur.reason).toBe("merge");
    const r = await svc.api("POST", `/api/v1/dashboards/${dashId}/revert`, { toVersion: cur.version - 1, undoTurn: true }, { token: editor });
    expect(r.status).toBe(200);
    expect(await rules()).toEqual([]);
    expect(await run()).toMatchObject({ Kyiv: 5, kyiv: 3 });
    expect(await texts()).toContain("Value rule undone in “city” (CRM)");
    svc.script([say("ok")]);
    const again = await send("hello");
    expect(again.body.finding?.outcome).toBe("propose_merge");
  });

  it("Keep separate stores a kept record and no version; the group is not offered again", async () => {
    const f = (await thread()).findLast((m) => m.outcome === "propose_merge");
    const n = (await versions()).length;
    const r = await pick({ messageId: f.id, action: "keep" }, editor);
    expect(r.status).toBe(200);
    expect(r.body.assistant.text).toBe("Kept 1 group in “city” separate.");
    expect((await versions()).length).toBe(n);
    expect(await rules()).toEqual([]);
    expect((await withClient((c) => c.query("SELECT kind FROM value_rules"))).rows).toEqual([{ kind: "kept" }]);
    expect(await texts()).toContain("Kept separate: 1 groups in “city” (CRM)");
    svc.script([say("ok")]);
    expect((await send("hello again")).body.finding).toBeUndefined();
    await withClient((c) => c.query("DELETE FROM value_rules"));
  });

  it("a bad body is 400 at its path", async () => {
    const f = (await thread()).findLast((m) => m.outcome === "propose_merge");
    for (const [body, path] of [[{ messageId: "x", action: "merge" }, "/messageId"], [{ messageId: f.id, action: "nope" }, "/action"], [{ messageId: f.id, action: "merge", names: { 0: "" } }, "/names/0"], [{ messageId: f.id, action: "merge", groups: [] }, "/groups"]] as const) {
      const r = await pick(body, editor);
      expect([r.status, r.body.issues[0].path]).toEqual([400, path]);
    }
    expect((await pick({ messageId: f.id, action: "merge", groups: [7] }, editor)).status).toBe(400);
    expect((await pick({ messageId: (await thread())[0].id, action: "merge" }, editor)).status).toBe(400);
  });
});

describe("a new spelling after a rule", () => {
  it("comes back as an add finding, and Add puts it in the rule", async () => {
    await withClient((c) => c.query("DELETE FROM value_rules"));
    svc.script([say("ok")]);
    await send("x");
    const f = (await thread()).findLast((m) => m.outcome === "propose_merge");
    expect((await pick({ messageId: f.id, action: "merge" }, editor)).status).toBe(200);
    await admin("INSERT INTO crm.dirty (city) VALUES ('KYIV '), ('KYIV '), ('KYIV '), ('Kyiv.')", "pa_src");
    await dropCache();
    svc.script([say("ok")]);
    const r = await send("once more");
    expect(r.body.finding.text).toBe("Your rule for “city” still applies. 1 new spelling appeared: “KYIV ” (3 rows)");
    expect(r.body.finding.detail.kind).toBe("add");
    const a = await pick({ messageId: r.body.finding.id, action: "add" }, editor);
    expect(a.status, JSON.stringify(a.body)).toBe(200);
    expect(a.body.assistant.text).toBe("Added 1 spelling to “Kyiv”.");
    expect((await rules())[0].values.map((v: any) => v.value)).toEqual(["Kyiv", "kyiv", "KYIV", "Kyiv ", "KYIV "]);
    expect((await versions())[0].reason).toBe("merge");
    // the column is hidden afterwards: neither the text nor the detail of any message about it holds a spelling or the rule's name, for a viewer or an editor
    const own = async (token: string) => (await svc.api("GET", `/api/v1/dashboards/${dashId}/chat`, undefined, { token })).body.messages.filter((m: any) => m.outcome === "propose_merge" || m.outcome === "merged" || /^(Add|Merge|Keep)/.test(m.text));
    expect(JSON.stringify(await own(viewer))).toContain("Add to");
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["dirty.city"] });
    try {
      for (const token of [viewer, editor]) {
        const msgs = await own(token);
        expect(JSON.stringify(msgs.map((m: any) => [m.text, m.detail]))).not.toMatch(/Kyiv|KYIV|kyiv/);
        expect(msgs.map((m: any) => m.text)).toContain("Your rule for “city” still applies. 1 new spelling appeared.");
        expect(msgs.map((m: any) => m.text)).toContain("Merged 1 spelling of “city”.");
        expect(msgs.map((m: any) => m.text)).toContain("Add");
      }
    } finally {
      await svc.api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: [] });
    }
    // Undo takes the added spelling back out of the rule
    const cur = (await versions())[0].version;
    await svc.api("POST", `/api/v1/dashboards/${dashId}/revert`, { toVersion: cur - 1, undoTurn: true }, { token: editor });
    expect((await rules())[0].values.map((v: any) => v.value)).toEqual(["Kyiv", "kyiv", "KYIV", "Kyiv "]);
  });
});

describe("part 3, a merge by hand", () => {
  it("treat Kiev and Київ as Kyiv: a card, no model call, nothing merged until Merge", async () => {
    await withClient((c) => c.query("DELETE FROM value_rules"));
    const calls = modelCalls();
    const r = await send("treat Kiev and Київ as Kyiv");
    expect(modelCalls()).toBe(calls);
    expect(r.body.outcome).toBe("propose_merge");
    expect(r.body.assistant.text).toBe("In “city” I found 2 spellings of one value. Merge them?");
    const g = r.body.assistant.detail.groups[0];
    expect(g).toMatchObject({ name: "Kyiv", values: [{ value: "Kiev", rows: 4 }, { value: "Київ", rows: 1 }] });
    expect(r.body.assistant.detail.requested).toBe(true);
    expect(await rules()).toEqual([]);
    const m = await pick({ messageId: r.body.assistant.id, action: "merge" }, editor);
    expect(m.body.assistant.text).toBe("Merged 2 spellings of “city” as “Kyiv”.");
    expect(await run()).toMatchObject({ Kyiv: 10 });
    // the same text is not sent to the model later
    svc.script([say("ok")]);
    await send("hi");
    expect(JSON.stringify(svc.fake.requests.filter((x) => x.path === "/api/chat").at(-1))).not.toContain("Київ");
    await withClient((c) => c.query("DELETE FROM value_rules"));
  });

  it("no name: the one with the most rows; a missing value; none found", async () => {
    await admin("INSERT INTO crm.dirty (city) VALUES ('lviv')", "pa_src");
    const l = await send("merge lviv and Lviv");
    expect(l.body.assistant.detail.groups[0].name).toBe("Lviv");
    const a = await send("merge Kiev and Zzz");
    expect(a.body.assistant.text).toBe("I couldn’t find “Zzz”.");
    // none found: not a merge by hand, the model answers
    svc.script([say("model answer")]);
    const b = await send("treat Foo and Bar as Baz");
    expect(b.body.assistant.text).toBe("model answer");
    const c = await send("merge Kiev and Kyiv");
    expect(c.body.assistant.detail.groups[0].name).toBe("Kyiv");
    expect(await rules()).toEqual([]);
  });

  it("values in two columns: a question with the columns as options, then the card of the picked one", async () => {
    await admin("UPDATE crm.dirty SET ship_city = city WHERE city IN ('Kiev', 'Lviv')", "pa_src");
    const r = await send("treat Kiev and Lviv as Kyiv");
    expect(r.body.outcome).toBe("clarify");
    expect(r.body.assistant.detail.options.sort()).toEqual(["city", "ship_city"]);
    const next = await send("ship_city");
    expect(next.body.outcome).toBe("propose_merge");
    expect(next.body.assistant.detail.column).toBe("ship_city");
  });
});

describe("a name the column has", () => {
  const names = async () => Object.fromEntries((await rules()).map((r: any) => [r.name, r.values.map((v: any) => v.value).sort()]));
  const card = async (text: string) => (await send(text)).body.assistant.id as string;

  it("Edit name on a card: another rule's name and a raw value are 409 and store nothing; an own spelling merges", async () => {
    await withClient((c) => c.query("DELETE FROM value_rules"));
    expect((await pick({ messageId: await card("merge lviv and Lviv"), action: "merge" }, editor)).status).toBe(200);
    const id = await card("treat Kiev and Київ as Kyiv");
    const n = (await versions()).length;
    for (const name of ["LVIV", "kyiv"]) {
      const r = await pick({ messageId: id, action: "merge", groups: [0], names: { 0: name } }, editor);
      expect([r.status, r.body.error, r.body.issues?.[0].path], name).toEqual([409, "name_taken", "/names/0"]);
    }
    expect((await versions()).length).toBe(n);
    expect(Object.keys(await names())).toHaveLength(1);
    expect((await pick({ messageId: id, action: "merge", groups: [0], names: { 0: "kiev" } }, editor)).status).toBe(200);
  });

  it("a merge into a name a rule has joins that rule, with one version and an Undo", async () => {
    await withClient((c) => c.query("DELETE FROM value_rules"));
    expect((await pick({ messageId: await card("treat Kyiv and KYIV as Kyiv"), action: "merge" }, editor)).status).toBe(200);
    const id = await card("treat Kiev and Київ as Kyiv");
    const before = (await versions())[0].version;
    const r = await pick({ messageId: id, action: "merge" }, editor);
    expect(r.body.assistant.text).toBe("Added 2 spellings to “Kyiv”.");
    expect((await versions())[0]).toMatchObject({ version: before + 1, reason: "merge" });
    expect(await names()).toEqual({ Kyiv: ["KYIV", "Kiev", "Kyiv", "Київ"] });
    const again = await pick({ messageId: await card("treat Kiev and Київ as Kyiv"), action: "merge" }, editor);
    expect([again.status, again.body.error]).toEqual([409, "finding_decided"]);
    await svc.api("POST", `/api/v1/dashboards/${dashId}/revert`, { toVersion: before, undoTurn: true }, { token: editor });
    expect(await names()).toEqual({ Kyiv: ["KYIV", "Kyiv"] });
    await withClient((c) => c.query("DELETE FROM value_rules"));
  });
});

describe("the guard", () => {
  it("a request to merge that the model answered in words gets the pending finding, and with none the fixed text, whatever the model wrote", async () => {
    const claim = say("Merged the spelling variants of Kyiv, counting orders from either spelling as one city.");
    // a card asked for by hand on ship_city is still open and would make this a question of two columns
    await withClient((c) => c.query("DELETE FROM dashboard_messages WHERE detail->>'column' = 'ship_city'"));
    svc.script([claim]);
    const pending = await send("remove duplicates");
    expect(pending.body.outcome, JSON.stringify(pending.body)).toBe("propose_merge");
    expect(JSON.stringify(pending.body)).not.toContain("Merged the spelling");
    // nothing left to decide: every spelling is kept apart, and the old cards are gone
    const cities = pending.body.assistant.detail.groups.flatMap((g: any) => g.values.map((v: any) => v.value));
    await withClient((c) => c.query("DELETE FROM dashboard_messages"));
    await withClient((c) => c.query("INSERT INTO value_rules (source_id, kind, table_name, column_name, \"values\") VALUES ($1, 'kept', 'dirty', 'city', $2)", [srcId, JSON.stringify(cities)]));
    svc.script([claim]);
    const r = await send("remove duplicates");
    expect(r.body.assistant.text).toBe("I can’t merge values like that yet. I can merge spellings that differ only in case or spaces when I find them, or you can write “treat Kiev and Київ as Kyiv”.");
    expect(JSON.stringify(r.body)).not.toContain("Merged the spelling");
    svc.script([say("Hello there.")]);
    expect((await send("hello")).body.assistant.text).toBe("Hello there.");
    await withClient((c) => c.query("DELETE FROM value_rules"));
  });
});

describe("a finding stays open (keep-finding-open)", () => {
  const all = async () => (await thread()).filter((m) => m.outcome === "propose_merge");
  const second = async () => {
    const widgets = [{ id: "by-city", component: "BarChart", props: { title: "By city" }, query: q(), layout: { col: 0, row: 0, w: 6, h: 3 }, confidence: 0.9 }];
    return (await svc.api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: { version: 2, title: "Cities too", widgets } })).body.id as string;
  };

  it("later messages keep it open and do not repeat it; a written request brings it back with no model call; the other dashboard's merge folds it", async () => {
    await withClient((c) => c.query("DELETE FROM value_rules; DELETE FROM dashboard_messages"));
    await admin("UPDATE crm.dirty SET ship_city = NULL", "pa_src");
    await dropCache();
    svc.script([say("ok")]);
    const first = (await send("sort by city")).body.finding;
    expect(first.detail).toMatchObject({ open: true, others: 0 });
    const other = await second();
    svc.script([say("ok")]);
    expect((await send("tickets per month")).body.finding).toBeUndefined();
    expect((await all()).map((m) => m.detail.open)).toEqual([true]);
    expect((await all())[0].detail.others).toBe(1);

    const calls = modelCalls();
    for (const text of ["merge the city spellings", "merge the spellings"]) {
      const r = await send(text);
      expect([r.body.outcome, r.body.assistant.detail.open], JSON.stringify(r.body)).toEqual(["propose_merge", true]);
      expect((await all()).map((m) => m.detail.open).filter(Boolean)).toHaveLength(1);
      expect((await thread()).at(-1).id).toBe(r.body.assistant.id);
    }
    expect(modelCalls()).toBe(calls);
    // another phrasing: the model answers, the code puts the pending finding in place of the fixed text
    svc.script([say("Merged them.")]);
    const guarded = await send("can you clean up the duplicates");
    expect(guarded.body.outcome).toBe("propose_merge");
    const mine = guarded.body.assistant.id;
    // the model was called, so the audit row of the turn says so
    const row = (await svc.api("GET", "/api/v1/runs?kind=chat&limit=200")).body.runs.find((x: any) => x.text === "can you clean up the duplicates");
    expect(row.model, JSON.stringify(row)).toBeTruthy();
    expect(row.promptIds).not.toHaveLength(0);

    // the same finding in the other dashboard is merged there
    const there = await svc.api("POST", `/api/v1/dashboards/${other}/chat`, { message: "merge the city spellings", baseVersion: 1 });
    expect(there.body.outcome).toBe("propose_merge");
    expect((await svc.api("POST", `/api/v1/dashboards/${other}/chat/finding`, { messageId: there.body.assistant.id, action: "merge" }, { token: editor })).status).toBe(200);
    const read = (await all()).at(-1);
    expect(read.detail.open).toBe(false);
    expect(read.detail.groups[0]).toMatchObject({ status: "merged", elsewhere: true });
    const before = (await versions())[0].version;
    const stale = await pick({ messageId: mine, action: "merge" }, editor);
    expect([stale.status, stale.body.error]).toEqual([409, "finding_decided"]);
    expect((await versions())[0].version).toBe(before);
    await withClient((c) => c.query("DELETE FROM value_rules"));
  });

  it("a written request brings an open merge by hand back", async () => {
    await withClient((c) => c.query("DELETE FROM value_rules; DELETE FROM dashboard_messages"));
    // the spellings the code finds by itself are kept apart: only the card asked for by hand is left to decide
    const variants = ["Kyiv", "kyiv", "KYIV", "Kyiv ", "KYIV ", "Lviv", "lviv"];
    await withClient((c) => c.query("INSERT INTO value_rules (source_id, kind, table_name, column_name, \"values\") VALUES ($1, 'kept', 'dirty', 'city', $2)", [srcId, JSON.stringify(variants)]));
    await dropCache();
    expect((await send("treat Kiev and Київ as Kyiv")).body.outcome).toBe("propose_merge");
    const calls = modelCalls();
    const r = await send("merge the city spellings");
    expect(modelCalls()).toBe(calls);
    expect(r.body.assistant.detail, JSON.stringify(r.body)).toMatchObject({ requested: true, open: true });
    expect(r.body.assistant.detail.groups.map((g: any) => g.values.map((v: any) => v.value))).toEqual([["Kiev", "Київ"]]);
    await withClient((c) => c.query("DELETE FROM value_rules"));
  });

  it("a finding from before a source change is not open and takes no pick", async () => {
    const f = (await send("merge the city spellings")).body.assistant;
    await withClient((c) => c.query("UPDATE dashboards SET chat_from_seq = (SELECT max(seq) FROM dashboard_messages WHERE dashboard_id = $1) WHERE id = $1", [dashId]));
    expect((await all()).at(-1).detail.open).toBe(false);
    const r = await pick({ messageId: f.id, action: "merge" }, editor);
    expect([r.status, r.body.error]).toEqual([409, "finding_decided"]);
    await withClient((c) => c.query("UPDATE dashboards SET chat_from_seq = NULL"));
  });
});

describe("review fixes", () => {
  const hand = async (text: string) => {
    const r = await send(text);
    expect(r.body.outcome, JSON.stringify(r.body)).toBe("propose_merge");
    const m = await pick({ messageId: r.body.assistant.id, action: "merge" }, editor);
    expect(m.status, JSON.stringify(m.body)).toBe(200);
    return m;
  };

  it("Undo gives back the spellings a merge took from another rule, and a rule it emptied", async () => {
    await withClient((c) => c.query("DELETE FROM value_rules"));
    await hand("treat Kiev and Київ as Kyiv");
    // a typed value that a rule holds brings the whole rule (merge-values-on-rules-page)
    await hand("treat Kiev and kyiv as Other");
    const names = async () => Object.fromEntries((await rules()).map((r: any) => [r.name, r.values.map((v: any) => v.value).sort()]));
    expect(await names()).toEqual({ Other: ["Kiev", "kyiv", "Київ"] });
    const cur = (await versions())[0].version;
    await svc.api("POST", `/api/v1/dashboards/${dashId}/revert`, { toVersion: cur - 1, undoTurn: true }, { token: editor });
    expect(await names()).toEqual({ Kyiv: ["Kiev", "Київ"] });
    // a rule left empty by a move comes back whole
    await withClient((c) => c.query("DELETE FROM value_rules"));
    await hand("treat Kiev and Київ as Kyiv");
    await withClient((c) => c.query("UPDATE value_rules SET renamed_by_id = 'u1', renamed_by_kind = 'user', renamed_by_label = 'ana'"));
    await hand("treat Kiev, Київ and kyiv as Other");
    expect(await names()).toEqual({ Other: ["Kiev", "kyiv", "Київ"] });
    const cur2 = (await versions())[0].version;
    await svc.api("POST", `/api/v1/dashboards/${dashId}/revert`, { toVersion: cur2 - 1, undoTurn: true }, { token: editor });
    expect(await names()).toEqual({ Kyiv: ["Kiev", "Київ"] });
    // and with who renamed it
    expect((await withClient((c) => c.query("SELECT renamed_by_id, renamed_by_label FROM value_rules"))).rows).toEqual([{ renamed_by_id: "u1", renamed_by_label: "ana" }]);
    await withClient((c) => c.query("DELETE FROM value_rules"));
  });

  it("a viewer's thread keeps the detail, and loses the spellings of a hidden column for every caller", async () => {
    await withClient((c) => c.query("DELETE FROM value_rules"));
    await hand("treat Kiev and Київ as Kyiv");
    const thread = async (token: string) => (await svc.api("GET", `/api/v1/dashboards/${dashId}/chat`, undefined, { token })).body.messages as any[];
    const merged = (await thread(viewer)).findLast((m) => m.outcome === "merged");
    expect(merged.detail).toMatchObject({ codeMade: true, table: "dirty", column: "city", spellings: 2 });
    expect(merged.detail.added ?? merged.detail.moves ?? {}).toBeDefined();
    const found = (await thread(viewer)).findLast((m) => m.outcome === "propose_merge");
    expect(found.detail.groups[0].values.length).toBeGreaterThan(0);
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["dirty.city"] });
    try {
      for (const token of [viewer, editor]) {
        const hiddenThread = await thread(token);
        const f = hiddenThread.findLast((m) => m.outcome === "propose_merge");
        expect(f.detail).toEqual({ codeMade: true, kind: "merge", table: "dirty", column: "city" });
        // every detail about the hidden column has lost its spellings (the thread also holds other columns, whose values stay)
        expect(JSON.stringify(hiddenThread.map((m) => m.detail).filter((d) => d?.column === "city"))).not.toMatch(/Kiev|"values"|"added"|"moves"/);
      }
    } finally {
      await svc.api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: [] });
    }
    await withClient((c) => c.query("DELETE FROM value_rules"));
  });

  it("a column hidden since the finding is refused at the pick, and its rule view has no values", async () => {
    await withClient((c) => c.query("DELETE FROM value_rules"));
    const r = await send("treat Kiev and Київ as Kyiv");
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["dirty.city"] });
    try {
      const m = await pick({ messageId: r.body.assistant.id, action: "merge" }, editor);
      expect(m.status).toBe(422);
      expect(m.body.error).toBe("column_hidden");
      expect((await rules()).every((x: any) => x.values.length === 0)).toBe(true);
    } finally {
      await svc.api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: [] });
    }
  });
});

describe("a merge by hand takes the whole merged value (merge-values-on-rules-page)", () => {
  it("lists all spellings of both rules, leaves one rule, and Undo restores both", async () => {
    await withClient((c) => c.query("DELETE FROM value_rules"));
    await withClient((c) => c.query(`INSERT INTO value_rules (source_id, kind, table_name, column_name, name, "values") VALUES ($1, 'merge', 'dirty', 'city', 'Kyiv', '["Kyiv","kyiv"]'), ($1, 'merge', 'dirty', 'city', 'Kiev', '["Kiev","Київ"]')`, [srcId]));
    const r = await send("merge Kyiv and Kiev");
    const card = r.body.assistant.detail.groups[0];
    expect(card.values.map((v: any) => v.value).sort()).toEqual(["Kiev", "Kyiv", "kyiv", "Київ"].sort());
    expect((await pick({ messageId: r.body.assistant.id, action: "merge" }, editor)).status).toBe(200);
    const after = await rules();
    expect(after).toHaveLength(1);
    expect(after[0].values).toHaveLength(4);
    const v = (await versions())[0].version;
    expect((await svc.api("POST", `/api/v1/dashboards/${dashId}/revert`, { toVersion: v - 1, undoTurn: true })).status).toBe(200);
    expect((await rules()).map((x: any) => [x.name, x.values.map((y: any) => y.value).sort()]).sort()).toEqual([["Kiev", ["Kiev", "Київ"]], ["Kyiv", ["Kyiv", "kyiv"]]]);
    await withClient((c) => c.query("DELETE FROM value_rules"));
  });
});

describe("a pick of several groups (merged-spelling-fixes)", () => {
  it("marks its groups bulk; a pick of one group does not", async () => {
    await withClient((c) => c.query("DELETE FROM value_rules"));
    await admin("INSERT INTO crm.dirty (city) VALUES ('Lviv'), ('lviv'), ('Dnipro'), ('dnipro')", "pa_src");
    await dropCache();
    svc.script([say("ok")]);
    const f = (await send("sort again")).body.finding;
    expect(f.detail.groups.length).toBeGreaterThanOrEqual(3);
    const one = await pick({ messageId: f.id, action: "merge", groups: [0] }, editor);
    expect(one.body.finding.detail.groups[0].bulk).toBeUndefined();
    const rest = await pick({ messageId: f.id, action: "keep" }, editor);
    expect(rest.body.finding.detail.groups.map((g: any) => g.bulk ?? false)).toEqual(rest.body.finding.detail.groups.map((_: unknown, i: number) => i > 0));
  });
});
