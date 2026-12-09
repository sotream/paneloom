import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, json, SRC_URL, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/*
 * Black-box tests of openspec/changes/change-source-in-chat (#930), written by the tester from its delta specs (dashboards-api "A source
 * change keeps the conversation", chat-panel "The model sees only the messages after a source change", audit-log, resource-access, roles)
 * and docs/api.md only. The model is the harness's scripted fake (no billed call); what it is sent is read from `fake.requests`. A
 * difference from the spec is `it.fails("BUG: ...")`. Source modes and grants are set with SQL, as the other access suites do.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const tok: Record<string, { token: string; id: string }> = {};
const as = (who: string) => ({ token: tok[who]!.token });
let A = "";
let B = "";
let R = ""; // restricted by default

const doc = (title: string, widgets: Any[] = []) => ({ version: 2, title, widgets });
const KPI = (id: string) => ({
  id, component: "KpiCard", props: { title: "Count" }, confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 2 },
  query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
});
let n = 0;
const newDash = async (src: string, title = `cs ${++n}`, who?: string) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: doc(title) }, who ? as(who) : {});
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return { id: r.body.id as string, title, version: r.body.version as number };
};
const dashOf = async (id: string, who?: string) => (await s.api("GET", `/api/v1/dashboards/${id}`, undefined, who ? as(who) : {})).body;
const thread = async (id: string, who?: string) => (await s.api("GET", `/api/v1/dashboards/${id}/chat`, undefined, who ? as(who) : {})).body.messages as Any[];
const versions = async (id: string) => {
  const b = (await s.api("GET", `/api/v1/dashboards/${id}/versions`)).body;
  return (b.versions ?? b) as Any[];
};
const move = (id: string, body: unknown, who?: string) => s.api("POST", `/api/v1/dashboards/${id}/source`, body, who ? as(who) : {});
const say = (id: string, message: string, version: number, who?: string) => s.api("POST", `/api/v1/dashboards/${id}/chat`, { message, baseVersion: version }, who ? as(who) : {});
const text = (t: string) => json({ outcome: "message", text: t });
const ask = (q: string) => json({ clarification: { question: q, options: ["stage", "name"] } });
/** Two turns (4 messages) on a dashboard. */
async function converse(id: string, version: number, tag: string, who?: string) {
  s.script([text(`answer-${tag}-1`), text(`answer-${tag}-2`)]);
  for (const i of [1, 2]) {
    const r = await say(id, `request-${tag}-${i}`, version, who);
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
    expect(r.body.status).toBe("ok");
  }
}
const mode = (src: string, m: "open" | "restricted") => q("UPDATE sources SET access = $2 WHERE id = $1", [src, m]);
const restrict = (id: string) => q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [id]);
const accessOf = async (id: string) => (await q("SELECT access FROM dashboards WHERE id = $1", [id]))[0].access as string;
const grantDash = (id: string, who: string, level: string) =>
  q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, $3) ON CONFLICT (dashboard_id, principal_kind, principal_id) DO UPDATE SET level = EXCLUDED.level", [id, tok[who]!.id, level]);
const useOn = (src: string, who: string, on: boolean) =>
  on
    ? q("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use') ON CONFLICT DO NOTHING", [src, tok[who]!.id])
    : q("DELETE FROM source_grants WHERE source_id = $1 AND principal_id = $2", [src, tok[who]!.id]);
const audits = async (kind = "access") => ((await s.api("GET", `/api/v1/runs?kind=${kind}&limit=200`)).body.runs ?? []) as Any[];
const auditTexts = async () => (await audits()).map((a) => String(a.text ?? ""));
const sourceChanged = async (title: string) => (await auditTexts()).filter((t) => t === `Changed the source of dashboard ${title}`);
const cleared = async (title: string) => (await auditTexts()).filter((t) => t === `Cleared the chat of dashboard ${title} (source changed)`);
/** The last request the fake model got, as text. */
const lastRequest = () => JSON.stringify(s.fake.requests.at(-1)!.body);
/** The data block of the <history> tag in the last request (the system text names the tag too, so the last block). */
const historyOf = (req: string) => req.split("<history>").at(-1)?.split("</history>")[0] ?? "";

beforeAll(async () => {
  await createFixtures();
  s = await startService();
  const mk = async (name: string, key: string) => {
    const r = await s.api("POST", "/api/v1/sources", { name, key, type: "postgres", url: SRC_URL, schema: "crm" });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    return r.body.id as string;
  };
  A = await mk("Shop", "crm");
  B = await mk("CRM", "crm_b");
  R = await mk("Finance", "crm_r");
  await mode(R, "restricted");
  for (const [name, role] of [["viewer", "viewer"], ["editor", "editor"], ["editor2", "editor"]] as const) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-cs-${name}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[name] = { token: t.body.token, id: t.body.id };
  }
}, 180_000);
afterAll(async () => {
  await s?.stop();
});

describe("a move that keeps the chat", () => {
  it("200 with the new source and chatCleared false; the version, the versions, the messages and updatedAt are as before; chat_from_seq is set", async () => {
    const d = await newDash(A, "cs keep");
    await converse(d.id, d.version, "k");
    const before = await dashOf(d.id);
    const msgs = await thread(d.id);
    expect(msgs).toHaveLength(4);
    const vers = await versions(d.id);
    const r = await move(d.id, { baseVersion: d.version, sourceId: B });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.chatCleared).toBe(false);
    expect(r.body.sourceId, "the dashboard view carries the new source").toBe(B);
    expect(r.body.version).toBe(before.version);
    const after = await dashOf(d.id);
    expect(after.sourceId).toBe(B);
    expect(after.version).toBe(before.version);
    expect(after.dashboard).toEqual(before.dashboard);
    expect(after.updatedAt, "updatedAt is not bumped").toBe(before.updatedAt);
    expect((await versions(d.id)).length, "no version").toBe(vers.length);
    expect(await thread(d.id), "GET /chat returns the messages unchanged and marks nothing").toEqual(msgs);
    expect((await q("SELECT current_version, chat_from_seq FROM dashboards WHERE id = $1", [d.id]))[0]).toMatchObject({ current_version: before.version });
    const maxSeq = (await q("SELECT max(seq)::int AS m FROM dashboard_messages WHERE dashboard_id = $1", [d.id]))[0].m;
    expect(Number((await q("SELECT chat_from_seq FROM dashboards WHERE id = $1", [d.id]))[0].chat_from_seq)).toBe(maxSeq);
  });

  it("a dashboard with no message gets chat_from_seq 0 (and keeps the nothing it had)", async () => {
    const d = await newDash(A, "cs empty chat");
    const r = await move(d.id, { baseVersion: d.version, sourceId: B });
    expect(r.status).toBe(200);
    expect(r.body.chatCleared).toBe(false);
    expect(Number((await q("SELECT chat_from_seq FROM dashboards WHERE id = $1", [d.id]))[0].chat_from_seq)).toBe(0);
  });

  it("a dashboard that never changed its source has no cut (chat_from_seq is NULL)", async () => {
    const d = await newDash(A, "cs no cut");
    await converse(d.id, d.version, "nc");
    expect((await q("SELECT chat_from_seq FROM dashboards WHERE id = $1", [d.id]))[0].chat_from_seq).toBeNull();
  });

  it("the dashboard can be moved again and again (back to the first source): each move keeps the chat and adds no version", async () => {
    const d = await newDash(A, "cs back and forth");
    await converse(d.id, d.version, "bf");
    for (const to of [B, A, B]) {
      const r = await move(d.id, { baseVersion: d.version, sourceId: to });
      expect([r.status, r.body.chatCleared, r.body.sourceId]).toEqual([200, false, to]);
    }
    expect(await thread(d.id)).toHaveLength(4);
    expect((await versions(d.id)).length).toBe(1);
  });
});

describe("the audit entry", () => {
  it("one access entry 'Changed the source of dashboard <title>' with the actor and the new source as sourceId; no ids, counts or chat text", async () => {
    const d = await newDash(A, "cs audit keep");
    await converse(d.id, d.version, "au", "editor");
    const before = (await audits()).length;
    await move(d.id, { baseVersion: d.version, sourceId: B }, "editor");
    expect(await sourceChanged(d.title)).toHaveLength(1);
    expect((await audits()).length).toBe(before + 1);
    const e = (await audits()).find((a) => a.text === `Changed the source of dashboard ${d.title}`)!;
    expect(e.kind).toBe("access");
    expect(e.status).toBe("ok");
    expect(String(e.text)).not.toContain(d.id);
    expect(e.dashboardId).toBe(d.id);
    expect(String(e.text)).not.toMatch(/request-au|answer-au|\b4\b|[0-9a-f]{8}-[0-9a-f]{4}/);
    expect(e.sourceId ?? e.source?.id ?? e.source_id).toBe(B);
    expect(JSON.stringify(e.actor ?? e)).toContain("pt-cs-editor");
  });

  it("a refused change (404, 409, 403, 400) writes no entry; the same source writes none", async () => {
    const d = await newDash(A, "cs audit refused");
    const base = (await audits()).length;
    expect((await move(d.id, { baseVersion: 99, sourceId: B })).status).toBe(409);
    expect((await move(d.id, { baseVersion: d.version, sourceId: "00000000-0000-4000-8000-000000000000" })).status).toBe(404);
    expect((await move(d.id, { baseVersion: 0, sourceId: B })).status).toBe(400);
    expect((await move(d.id, { baseVersion: d.version, sourceId: B }, "viewer")).status).toBe(403);
    expect((await move(d.id, { baseVersion: d.version, sourceId: A })).status).toBe(200);
    expect((await audits()).length).toBe(base);
  });

  it("the clearing case writes 'Cleared the chat of dashboard <title> (source changed)' and not the other text", async () => {
    await mode(R, "restricted");
    const d = await newDash(R, "cs audit cleared");
    await converse(d.id, d.version, "ac");
    await mode(B, "open");
    const r = await move(d.id, { baseVersion: d.version, sourceId: B });
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
    expect(await cleared(d.title)).toHaveLength(1);
    expect(await sourceChanged(d.title)).toHaveLength(0);
    const e = (await audits()).find((a) => a.text === `Cleared the chat of dashboard ${d.title} (source changed)`)!;
    expect(e.sourceId ?? e.source?.id ?? e.source_id).toBe(B);
  });
});

describe("a restricted old source", () => {
  it("clears the chat (and chat_from_seq); chatCleared true; still no version", async () => {
    const d = await newDash(R, "cs restricted old");
    await converse(d.id, d.version, "ro");
    expect(await thread(d.id)).toHaveLength(4);
    await q("UPDATE dashboards SET chat_from_seq = 3 WHERE id = $1", [d.id]);
    const r = await move(d.id, { baseVersion: d.version, sourceId: B });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.chatCleared).toBe(true);
    expect(r.body.sourceId).toBe(B);
    expect(await thread(d.id)).toEqual([]);
    expect((await q("SELECT count(*)::int AS n FROM dashboard_messages WHERE dashboard_id = $1", [d.id]))[0].n).toBe(0);
    expect((await q("SELECT chat_from_seq FROM dashboards WHERE id = $1", [d.id]))[0].chat_from_seq).toBeNull();
    expect((await versions(d.id)).length).toBe(1);
  });

  it("an editor with use on both sources and edit on the restricted dashboard gets the same", async () => {
    const d = await newDash(R, "cs restricted editor");
    await converse(d.id, d.version, "re");
    await restrict(d.id);
    await grantDash(d.id, "editor", "edit");
    await useOn(R, "editor", true);
    try {
      const r = await move(d.id, { baseVersion: d.version, sourceId: B }, "editor");
      expect([r.status, r.body.chatCleared]).toEqual([200, true]);
      expect(await thread(d.id)).toEqual([]);
    } finally {
      await useOn(R, "editor", false);
    }
  });
});

describe("access", () => {
  it("an editor with edit on the dashboard and use on both: moves (open sources need no grant)", async () => {
    const d = await newDash(A, "cs editor open", "editor");
    const r = await move(d.id, { baseVersion: d.version, sourceId: B }, "editor");
    expect([r.status, r.body.sourceId]).toEqual([200, B]);
  });

  it("a source the caller cannot use as the target: 404 source_not_found and nothing changes (chat, source, audit)", async () => {
    const d = await newDash(A, "cs no use target");
    await converse(d.id, d.version, "nt");
    await restrict(d.id);
    await grantDash(d.id, "editor", "edit");
    const msgs = await thread(d.id);
    const base = (await audits()).length;
    const r = await move(d.id, { baseVersion: d.version, sourceId: R }, "editor");
    expect([r.status, r.body.error]).toEqual([404, "source_not_found"]);
    expect((await dashOf(d.id)).sourceId).toBe(A);
    expect(await thread(d.id)).toEqual(msgs);
    expect((await audits()).length).toBe(base);
    await useOn(R, "editor", true);
    try {
      const ok = await move(d.id, { baseVersion: d.version, sourceId: R }, "editor");
      expect([ok.status, ok.body.sourceId], JSON.stringify(ok.body).slice(0, 200)).toEqual([200, R]);
    } finally {
      await useOn(R, "editor", false);
    }
  });

  it("no use on the source the dashboard leaves: 404 source_not_found and nothing changes", async () => {
    const d = await newDash(R, "cs no use old");
    await converse(d.id, d.version, "no");
    await restrict(d.id);
    await grantDash(d.id, "editor", "edit");
    const msgs = await thread(d.id);
    const base = (await audits()).length;
    const r = await move(d.id, { baseVersion: d.version, sourceId: B }, "editor");
    expect([r.status, r.body.error]).toEqual([404, "source_not_found"]);
    expect((await dashOf(d.id)).sourceId).toBe(R);
    expect(await thread(d.id)).toEqual(msgs);
    expect((await audits()).length).toBe(base);
  });

  it("a viewer, and an editor with only view on the dashboard: 403 forbidden, nothing changes", async () => {
    const d = await newDash(A, "cs viewer");
    await restrict(d.id);
    await grantDash(d.id, "viewer", "edit");
    await grantDash(d.id, "editor2", "view");
    for (const who of ["viewer", "editor2"]) {
      const r = await move(d.id, { baseVersion: d.version, sourceId: B }, who);
      expect([r.status, r.body], who).toEqual([403, { error: "forbidden" }]);
    }
    expect((await dashOf(d.id)).sourceId).toBe(A);
  });

  it("the role guard runs before the body: a viewer posting a body that is not JSON gets 403, an editor gets 400", async () => {
    const d = await newDash(A, "cs guard");
    const v = await s.api("POST", `/api/v1/dashboards/${d.id}/source`, undefined, { ...as("viewer"), raw: "{not json", headers: { "content-type": "application/json" } });
    expect(v.status).toBe(403);
    const e = await s.api("POST", `/api/v1/dashboards/${d.id}/source`, undefined, { ...as("editor"), raw: "{not json", headers: { "content-type": "application/json" } });
    expect(e.status).toBe(400);
  });

  it("a dashboard the caller cannot see: 404 dashboard_not_found", async () => {
    const d = await newDash(A, "cs hidden");
    await restrict(d.id);
    const r = await move(d.id, { baseVersion: d.version, sourceId: B }, "editor");
    expect([r.status, r.body.error]).toEqual([404, "dashboard_not_found"]);
    const none = await move("00000000-0000-4000-8000-000000000000", { baseVersion: 1, sourceId: B });
    expect([none.status, none.body.error]).toEqual([404, "dashboard_not_found"]);
  });
});

describe("the checks, in order", () => {
  it("400 invalid_request for a bad body, before the lookups", async () => {
    const d = await newDash(A, "cs body");
    const bad: unknown[] = [
      {}, { baseVersion: d.version }, { sourceId: B }, { baseVersion: 0, sourceId: B }, { baseVersion: -1, sourceId: B }, { baseVersion: 1.5, sourceId: B },
      { baseVersion: "1", sourceId: B }, { baseVersion: d.version, sourceId: 5 }, { baseVersion: d.version, sourceId: "" }, { baseVersion: d.version, sourceId: "not-an-id" }, [],
    ];
    for (const b of bad) {
      const r = await move(d.id, b);
      expect([r.status, r.body.error], JSON.stringify(b)).toEqual([400, "invalid_request"]);
    }
    // the body comes before the dashboard lookup
    const none = await move("00000000-0000-4000-8000-000000000000", { baseVersion: 0, sourceId: B });
    expect([none.status, none.body.error]).toEqual([400, "invalid_request"]);
    expect((await dashOf(d.id)).sourceId).toBe(A);
  });

  it("404 source_not_found for an unknown source", async () => {
    const d = await newDash(A, "cs unknown src");
    const r = await move(d.id, { baseVersion: d.version, sourceId: "00000000-0000-4000-8000-000000000000" });
    expect([r.status, r.body.error]).toEqual([404, "source_not_found"]);
  });

  it("409 version_conflict with currentVersion for a stale baseVersion; the lookups come before it (a bad source is 404 even when stale)", async () => {
    const d = await newDash(A, "cs stale");
    const put = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: d.version, dashboard: doc("cs stale 2") });
    expect(put.status).toBe(200);
    const cur = (await dashOf(d.id)).version;
    expect(cur).toBe(d.version + 1);
    const r = await move(d.id, { baseVersion: d.version, sourceId: B });
    expect([r.status, r.body.error, r.body.currentVersion]).toEqual([409, "version_conflict", cur]);
    expect((await dashOf(d.id)).sourceId).toBe(A);
    const nosrc = await move(d.id, { baseVersion: d.version, sourceId: "00000000-0000-4000-8000-000000000000" });
    expect([nosrc.status, nosrc.body.error]).toEqual([404, "source_not_found"]);
    expect((await move(d.id, { baseVersion: cur, sourceId: B })).status).toBe(200);
  });

  it("409 source_locked after a widget, even one later removed; nothing changes", async () => {
    const d = await newDash(A, "cs locked");
    const put = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: d.version, dashboard: doc("cs locked", [KPI("w1")]) });
    expect(put.status, JSON.stringify(put.body).slice(0, 300)).toBe(200);
    const back = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: (await dashOf(d.id)).version, dashboard: doc("cs locked") });
    expect(back.status).toBe(200);
    expect((await dashOf(d.id)).sourceLocked).toBe(true);
    const cur = (await dashOf(d.id)).version;
    const base = (await audits()).length;
    const r = await move(d.id, { baseVersion: cur, sourceId: B });
    expect([r.status, r.body.error]).toEqual([409, "source_locked"]);
    expect((await dashOf(d.id)).sourceId).toBe(A);
    expect((await audits()).length).toBe(base);
  });

  it("the same source: 200, the chat, chat_from_seq and the audit log are as before", async () => {
    const d = await newDash(A, "cs same");
    await converse(d.id, d.version, "sm");
    const msgs = await thread(d.id);
    const base = (await audits()).length;
    const r = await move(d.id, { baseVersion: d.version, sourceId: A });
    expect(r.status).toBe(200);
    expect(r.body.sourceId).toBe(A);
    expect(await thread(d.id)).toEqual(msgs);
    expect((await q("SELECT chat_from_seq FROM dashboards WHERE id = $1", [d.id]))[0].chat_from_seq).toBeNull();
    expect((await audits()).length).toBe(base);
    expect((await versions(d.id)).length).toBe(1);
  });
});

describe("a move onto a restricted source", () => {
  it("restricts the open dashboard in the same call", async () => {
    const d = await newDash(A, "cs to restricted");
    expect(await accessOf(d.id)).toBe("open");
    const r = await move(d.id, { baseVersion: d.version, sourceId: R });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(await accessOf(d.id)).toBe("restricted");
  });
});

describe("the PUT move of the start screen stays as it is", () => {
  it("it stores a version and clears the chat, on an open source too", async () => {
    const d = await newDash(A, "cs put move");
    await converse(d.id, d.version, "pm");
    const put = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: d.version, sourceId: B, dashboard: doc("cs put move") });
    expect(put.status, JSON.stringify(put.body).slice(0, 300)).toBe(200);
    expect(await thread(d.id)).toEqual([]);
    expect((await versions(d.id)).length).toBe(2);
    expect((await dashOf(d.id)).sourceId).toBe(B);
    expect((await q("SELECT chat_from_seq FROM dashboards WHERE id = $1", [d.id]))[0].chat_from_seq).toBeNull();
  });
});

describe("the model sees only the messages after the change", () => {
  it("the first request after a change reaches the model with an empty history, and GET /chat has the old turns and the new one", async () => {
    const d = await newDash(A, "cs cut first");
    await converse(d.id, d.version, "c1");
    expect((await move(d.id, { baseVersion: d.version, sourceId: B })).status).toBe(200);
    s.script([text("answer-after-1")]);
    const r = await say(d.id, "Revenue by region", d.version);
    expect(r.body.status).toBe("ok");
    const req = lastRequest();
    expect(req).toContain("Revenue by region");
    const hist = historyOf(req);
    expect(hist, "empty history").not.toMatch(/request-c1|answer-c1/);
    expect(hist.replace(/\\n|\s/g, "").length, `history: ${hist}`).toBeLessThan(40);
    const t = await thread(d.id);
    expect(t.map((m) => m.text)).toEqual(expect.arrayContaining(["request-c1-1", "answer-c1-1", "request-c1-2", "answer-c1-2", "Revenue by region", "answer-after-1"]));
    expect(t).toHaveLength(6);
  });

  it("later requests: the history holds the first request after the change and its answer, and nothing older", async () => {
    const d = await newDash(A, "cs cut later");
    await converse(d.id, d.version, "c2");
    expect((await move(d.id, { baseVersion: d.version, sourceId: B })).status).toBe(200);
    s.script([text("answer-after-a"), text("answer-after-b")]);
    await say(d.id, "first-after", d.version);
    await say(d.id, "second-after", d.version);
    const hist = historyOf(lastRequest());
    expect(hist).toContain("first-after");
    expect(hist).toContain("answer-after-a");
    expect(hist).not.toMatch(/request-c2|answer-c2/);
    expect(lastRequest()).toContain("second-after");
  });

  it("a second change cuts again: only the messages after the last change are sent", async () => {
    const d = await newDash(A, "cs cut twice");
    await converse(d.id, d.version, "c3");
    await move(d.id, { baseVersion: d.version, sourceId: B });
    s.script([text("answer-mid")]);
    await say(d.id, "request-mid", d.version);
    await move(d.id, { baseVersion: d.version, sourceId: A });
    s.script([text("answer-last")]);
    await say(d.id, "request-last", d.version);
    const hist = historyOf(lastRequest());
    expect(hist).not.toMatch(/request-c3|answer-c3|request-mid|answer-mid/);
    expect((await thread(d.id)).length).toBe(8);
  });

  it("the questions answered by a question in a row are counted after the cut", async () => {
    const d = await newDash(A, "cs cut questions");
    s.script([ask("Which one 1?"), ask("Which one 2?")]);
    expect((await say(d.id, "q-one", d.version)).body.outcome).toBe("clarify");
    expect((await say(d.id, "q-two", d.version)).body.outcome).toBe("clarify");
    // a third in a row is refused without a change (see tester-chat)
    s.script([ask("Which one 3?")]);
    expect((await say(d.id, "q-three", d.version)).body.status).toBe("failed");
    expect((await move(d.id, { baseVersion: d.version, sourceId: B })).status).toBe(200);
    s.script([ask("Which one 4?"), ask("Which one 5?")]);
    const a = await say(d.id, "q-four", d.version);
    expect([a.body.status, a.body.outcome], JSON.stringify(a.body).slice(0, 300)).toEqual(["ok", "clarify"]);
    const b = await say(d.id, "q-five", d.version);
    expect([b.body.status, b.body.outcome]).toEqual(["ok", "clarify"]);
  });

  it("no change, no cut: a dashboard whose source never changed sends its last turns; the same source call does not cut", async () => {
    const d = await newDash(A, "cs no cut hist");
    await converse(d.id, d.version, "c4");
    await move(d.id, { baseVersion: d.version, sourceId: A });
    s.script([text("answer-nc")]);
    await say(d.id, "request-nc", d.version);
    expect(historyOf(lastRequest())).toContain("request-c4-1");
    expect(historyOf(lastRequest())).toContain("answer-c4-2");
  });

  it("a restricted old source: the chat is cleared, so the first request has an empty history as well", async () => {
    const d = await newDash(R, "cs cut restricted");
    await converse(d.id, d.version, "c5");
    await move(d.id, { baseVersion: d.version, sourceId: B });
    s.script([text("answer-r")]);
    await say(d.id, "request-r", d.version);
    expect(historyOf(lastRequest())).not.toMatch(/request-c5|answer-c5/);
    expect(await thread(d.id)).toHaveLength(2);
  });

  it("the prompt text is the same: the system text of a request after a change equals that of a request on a dashboard that never changed", async () => {
    const plain = await newDash(B, "cs prompt plain");
    s.script([text("p-answer")]);
    await say(plain.id, "same request", plain.version);
    const sys = (req: Any) => JSON.stringify((req.body.messages ?? []).filter((m: Any) => m.role === "system"));
    const plainSys = sys(s.fake.requests.at(-1));
    const d = await newDash(A, "cs prompt cut");
    await converse(d.id, d.version, "c6");
    await move(d.id, { baseVersion: d.version, sourceId: B });
    s.script([text("p-answer-2")]);
    await say(d.id, "same request", d.version);
    expect(plainSys.length).toBeGreaterThan(100);
    expect(sys(s.fake.requests.at(-1))).toBe(plainSys);
  });

  it("the cut survives a restart of the service (it is stored, not in memory)", async () => {
    const d = await newDash(A, "cs cut restart");
    await converse(d.id, d.version, "c7");
    await move(d.id, { baseVersion: d.version, sourceId: B });
    await s.stop();
    s = await startService({}, { reset: false });
    s.script([text("answer-after-restart")]);
    await say(d.id, "request-after-restart", d.version);
    expect(historyOf(lastRequest())).not.toMatch(/request-c7|answer-c7/);
  });
});

describe("no new route is unguarded", () => {
  it("a token of role viewer gets 403 for the route with a valid body (the permission table has it as editor)", async () => {
    const d = await newDash(A, "cs table");
    const r = await move(d.id, { baseVersion: d.version, sourceId: B }, "viewer");
    expect([r.status, r.body]).toEqual([403, { error: "forbidden" }]);
    expect((await s.api("POST", `/api/v1/dashboards/${d.id}/source`, { baseVersion: d.version, sourceId: B }, { token: null })).status).toBe(401);
  });
});
