import { afterEach, describe, expect, it } from "vitest";
import { withClient } from "./helpers.js";
import { crmBody, createFixtures, D, json, startService, TOKEN, type Service } from "./api-harness.js";

const USAGE = { ...json(D), promptEvalCount: 400, evalCount: 200 } as ReturnType<typeof json>;
const CANARY = "CANARY-REQUEST";
let svcs: Service[] = [];
afterEach(async () => {
  await Promise.all(svcs.map((s) => s.stop()));
  svcs = [];
});

/** A running service with one source and one dashboard, and limits as given. */
async function setup(env: Record<string, string | undefined> = {}, reply: ReturnType<typeof json> = USAGE) {
  await createFixtures();
  const svc = await startService(env);
  svcs.push(svc);
  svc.script([reply]);
  const src = await svc.api("POST", "/api/v1/sources", crmBody);
  expect(src.status).toBe(201);
  const dash = await svc.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: D });
  expect(dash.status).toBe(201);
  const run = () => svc.api("POST", `/api/v1/dashboards/${dash.body.id}/widgets/${D.widgets[0]!.id}/run`, {});
  const generate = (request = "Show leads per stage") => svc.api("POST", "/api/v1/generate", { sourceId: src.body.id, request });
  const edit = () => svc.api("POST", `/api/v1/dashboards/${dash.body.id}/widgets/${D.widgets[0]!.id}/edit`, { instruction: "rename it" });
  const audit = async () => (await svc.api("GET", "/api/v1/runs?limit=200")).body.runs as { kind: string; status: string; traceId: string | null; sql?: string }[];
  return { svc, src: src.body.id as string, dash: dash.body.id as string, run, generate, edit, audit };
}

describe("request limits", () => {
  it("refuses over the limit before the body is read, and leaves probes and the document alone", async () => {
    const { svc } = await setup({ RATE_LIMIT_REQUESTS: "8" });
    // setup used 2 of 8 (source, dashboard): six left
    for (let i = 0; i < 6; i++) expect((await svc.api("GET", "/api/v1/session")).status).toBe(200);
    const over = await svc.api("GET", "/api/v1/session");
    expect(over.status).toBe(429);
    expect(over.body).toEqual({ error: "rate_limited" });
    expect(Number(over.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    const bad = await svc.api("POST", "/api/v1/generate", undefined, { raw: "not json", headers: { "content-type": "application/json" } });
    expect(bad.status).toBe(429);
    expect((await fetch(`http://127.0.0.1:${svc.port}/livez`)).status).toBe(200);
    expect((await svc.api("GET", "/api/v1/openapi.json", undefined, { token: null })).status).toBe(200);
  });

  it("limits model calls separately", async () => {
    const { svc, generate } = await setup({ RATE_LIMIT_MODEL: "1" });
    expect((await generate()).status).toBe(200);
    const second = await generate();
    expect(second.status).toBe(429);
    expect(second.body).toEqual({ error: "rate_limited" });
    expect((await svc.api("GET", "/api/v1/dashboards")).status).toBe(200);
  });
});

describe("failed sign-ins", () => {
  it("slow guessing to the limit per address: the address waits out the window, even with the right token (M4)", async () => {
    const { svc } = await setup({ RATE_LIMIT_AUTH_FAILURES: "10" });
    for (let i = 0; i < 10; i++) {
      const r = await svc.api("GET", "/api/v1/session", undefined, { token: `wrong-${i}`, headers: { "x-forwarded-for": `198.51.100.${i}` } });
      expect(r.status).toBe(401);
    }
    const more = await svc.api("GET", "/api/v1/session", undefined, { token: "wrong-again" });
    expect(more.status).toBe(429);
    expect(more.headers.get("retry-after")).toBeTruthy();
    // over the limit, nothing is compared: the right token waits too
    const right = await svc.api("GET", "/api/v1/session");
    expect(right.status).toBe(429);
    expect(right.headers.get("retry-after")).toBeTruthy();
    // a request with no credential is a plain 401 that does not count
    expect((await svc.api("GET", "/api/v1/session", undefined, { token: null })).status).toBe(401);
    expect((await fetch(`http://127.0.0.1:${svc.port}/livez`)).status).toBe(200);
  });

  it("counts by the forwarded address only behind a trusted proxy", async () => {
    const { svc } = await setup({ RATE_LIMIT_AUTH_FAILURES: "3", TRUST_PROXY: "loopback" });
    const via = (ip: string, token?: string) => svc.api("GET", "/api/v1/session", undefined, { ...(token ? { token } : {}), headers: { "x-forwarded-for": ip } });
    for (let i = 0; i < 3; i++) expect((await via("203.0.113.9", "wrong")).status).toBe(401);
    expect((await via("203.0.113.9", "wrong")).status).toBe(429);
    expect((await via("203.0.113.9", TOKEN)).status).toBe(429);
    expect((await via("198.51.100.1", TOKEN)).status).toBe(200);
  });

  it("successes do not count", async () => {
    const { svc } = await setup({ RATE_LIMIT_AUTH_FAILURES: "3" });
    for (let i = 0; i < 20; i++) expect((await svc.api("GET", "/api/v1/session")).status).toBe(200);
    expect((await svc.api("GET", "/api/v1/session", undefined, { token: "wrong" })).status).toBe(401);
  });
});

describe("source query budget", () => {
  it("refuses the run that goes over, writes a rejected entry and leaves other sources alone", async () => {
    const { svc, src, run, audit } = await setup({ SOURCE_QUERY_BUDGET: "2" });
    expect((await run()).status).toBe(200);
    expect((await run()).status).toBe(200);
    const third = await run();
    expect(third.status).toBe(429);
    expect(third.body).toEqual({ error: "budget_exceeded", budget: "source_queries" });
    expect(Number(third.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    const runs = (await audit()).filter((e) => e.kind === "run");
    expect(runs.filter((e) => e.status === "ok")).toHaveLength(2);
    const rejected = runs.filter((e) => e.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect(rejected[0]!.sql).toBeUndefined();
    // audit-log "A rejected entry names its reason": the class is on the rejected entry only
    expect(rejected[0]).toMatchObject({ reason: "budget_exceeded" });
    expect(runs.filter((e) => e.status === "ok").every((e) => !("reason" in e))).toBe(true);
    // a second source has its own count
    const other = await svc.api("POST", "/api/v1/sources", { ...crmBody, key: "crm2", name: "CRM 2" });
    const d2 = await svc.api("POST", "/api/v1/dashboards", { sourceId: other.body.id, dashboard: JSON.parse(JSON.stringify(D).replaceAll('"source":"crm"', '"source":"crm2"')) });
    expect(d2.status).toBe(201);
    expect((await svc.api("POST", `/api/v1/dashboards/${d2.body.id}/widgets/${D.widgets[0]!.id}/run`, {})).status).toBe(200);
    expect(src).not.toBe(other.body.id);
  });

  it("is off by default", async () => {
    const { run } = await setup();
    for (let i = 0; i < 5; i++) expect((await run()).status).toBe(200);
  });
});

describe("model token budget", () => {
  it("counts reported tokens, refuses before the model is called, and shares the budget with edits", async () => {
    const { svc, generate, edit, audit } = await setup({ MODEL_TOKEN_BUDGET: "1000" });
    const chats = () => svc.fake.requests.filter((r) => r.path === "/api/chat").length;
    expect((await generate()).status).toBe(200);
    expect((await generate()).status).toBe(200);
    expect(chats()).toBe(2);
    const third = await generate(CANARY);
    expect(third.status).toBe(429);
    expect(third.body).toEqual({ error: "budget_exceeded", budget: "model_tokens" });
    expect((await edit()).status).toBe(429);
    expect(chats()).toBe(2);
    const entries = await audit();
    expect(entries.filter((e) => e.status === "rejected").map((e) => e.kind).sort()).toEqual(["edit", "generate"]);
    // the code `budget_exceeded` is tied to the source budget only: a model-token refusal has no reason
    expect(entries.every((e) => !("reason" in e))).toBe(true);
    const used = await withClient((c) => c.query("SELECT sum(amount)::int AS n FROM usage WHERE kind = 'model_tokens'"));
    expect(used.rows[0].n).toBe(1200);
  });

  // audit L11: the count is taken when the call starts, so calls that arrive together cannot all pass
  it("does not let calls that arrive together overshoot the budget", async () => {
    const { svc, generate } = await setup({ MODEL_TOKEN_BUDGET: "1000" }, { ...USAGE, evalCount: 200, delayMs: 800 } as ReturnType<typeof json>);
    const chats = () => svc.fake.requests.filter((r) => r.path === "/api/chat").length;
    const answers = await Promise.all(Array.from({ length: 8 }, () => generate()));
    expect(answers.filter((a) => a.status === 200)).toHaveLength(1);
    expect(answers.filter((a) => a.status === 429).every((a) => a.body.error === "budget_exceeded")).toBe(true);
    expect(chats()).toBe(1);
    // the reservation was replaced by what the provider reported
    const used = await withClient((c) => c.query("SELECT sum(amount)::int AS n FROM usage WHERE kind = 'model_tokens'"));
    expect(used.rows[0].n).toBe(600);
  });

  it("gives the reservation back when the call fails, so a failed call costs nothing", async () => {
    const { svc, generate } = await setup({ MODEL_TOKEN_BUDGET: "1000" });
    svc.script([{ status: 500, body: {} }]);
    expect((await generate()).body).toMatchObject({ status: "failed" });
    const used = await withClient((c) => c.query("SELECT COALESCE(sum(amount), 0)::int AS n FROM usage WHERE kind = 'model_tokens'"));
    expect(used.rows[0].n).toBe(0);
  });

  it("fails closed: when the count cannot be read or written the model is not called", async () => {
    const { svc, generate, edit } = await setup({ MODEL_TOKEN_BUDGET: "1000" });
    const chats = () => svc.fake.requests.filter((r) => r.path === "/api/chat").length;
    await withClient((c) => c.query("ALTER TABLE usage RENAME TO usage_away"));
    try {
      const r = await generate();
      expect([r.status, r.body.error]).toEqual([503, "budget_unavailable"]);
      expect(Number(r.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
      expect((await edit()).status).toBe(503);
      expect(chats()).toBe(0);
    } finally {
      await withClient((c) => c.query("ALTER TABLE usage_away RENAME TO usage"));
    }
    expect((await generate()).status).toBe(200);
  });

  it("is not asked when the budget is off, even if the count cannot be reached", async () => {
    const { generate } = await setup();
    await withClient((c) => c.query("ALTER TABLE usage RENAME TO usage_away"));
    try {
      expect((await generate()).status).toBe(200);
    } finally {
      await withClient((c) => c.query("ALTER TABLE usage_away RENAME TO usage"));
    }
  });

  it("does not refuse a provider that reports no usage, and says so once", async () => {
    const { svc, generate } = await setup({ MODEL_TOKEN_BUDGET: "1" }, json(D));
    for (let i = 0; i < 3; i++) expect((await generate()).status).toBe(200);
    expect(svc.proc.stdout().split("reports no token usage").length - 1).toBe(1);
  });
});

describe("metrics", () => {
  it("is off by default and served on its own port when asked", async () => {
    const off = await setup();
    const main = await off.svc.api("GET", "/metrics", undefined, { token: null });
    expect([main.status, main.body]).toEqual([404, { error: "not_found" }]);

    const { svc, generate, run } = await setup({ METRICS_PORT: "{metricsPort}", SOURCE_QUERY_BUDGET: "1" });
    const port = svc.metricsPort;
    await generate(CANARY);
    await run();
    await run();
    expect((await svc.api("GET", "/metrics", undefined, { token: null })).status).toBe(404);
    const res = await fetch(`http://127.0.0.1:${port}/metrics`);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('paneloom_runs_total{kind="generate",status="ok"} 1');
    expect(text).toContain('paneloom_runs_total{kind="run",status="ok"} 1');
    expect(text).toContain('paneloom_budget_rejected_total{budget="source_queries"} 1');
    expect(text).toContain('paneloom_model_tokens_total{direction="input"} 400');
    expect(text).toContain('paneloom_model_tokens_total{direction="output"} 200');
    expect(text).toContain('paneloom_http_requests_total{method="POST",route="/api/v1/generate",status_class="2xx"} 1');
    expect(text).toContain("paneloom_store_pool");
    for (const secret of [CANARY, "127.0.0.1", "wrong", "CANARY-SAMPLE"]) expect(text).not.toContain(secret);
    // random paths do not make new series
    const before = text.split("\n").filter((l) => l.startsWith("paneloom_http_requests_total")).length;
    for (let i = 0; i < 20; i++) await svc.api("GET", `/api/v1/nothing-${i}?x=${i}`);
    const after = (await (await fetch(`http://127.0.0.1:${port}/metrics`)).text()).split("\n").filter((l) => l.startsWith("paneloom_http_requests_total")).length;
    expect(after).toBeLessThanOrEqual(before + 1);
  });
});

describe("trace context", () => {
  const TRACE = "4bf92f3577b34da6a3ce929d0e0e4736";
  const header = `00-${TRACE}-00f067aa0ba902b7-01`;

  it("keeps the caller's trace id in the response, the log, the audit entry and the call to the model, not the source", async () => {
    const { svc, src } = await setup();
    const g = await svc.api("POST", "/api/v1/generate", { sourceId: src, request: "x" }, { headers: { traceparent: header } });
    expect(g.status).toBe(200);
    const echoed = g.headers.get("traceparent") ?? "";
    expect(echoed).toMatch(new RegExp(`^00-${TRACE}-[0-9a-f]{16}-01$`));
    expect(echoed).not.toContain("00f067aa0ba902b7");
    const entries = (await svc.api("GET", "/api/v1/runs?kind=generate")).body.runs as { traceId: string }[];
    expect(entries[0]!.traceId).toBe(TRACE);
    const chat = svc.fake.requests.filter((r) => r.path === "/api/chat").at(-1)!;
    expect(chat.headers["traceparent"]).toMatch(new RegExp(`^00-${TRACE}-[0-9a-f]{16}-01$`));
    expect(chat.headers["traceparent"]).not.toBe(echoed);
    expect(svc.proc.stdout()).toContain(`"traceId":"${TRACE}"`);
  });

  it("makes a new id for a missing or invalid header", async () => {
    const { svc } = await setup();
    for (const h of [undefined, "junk", `00-${"0".repeat(32)}-00f067aa0ba902b7-01`]) {
      const r = await svc.api("GET", "/api/v1/session", undefined, h ? { headers: { traceparent: h } } : {});
      expect(r.status).toBe(200);
      expect(r.headers.get("traceparent")).toMatch(/^00-(?!0{32})[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    }
  });
});
