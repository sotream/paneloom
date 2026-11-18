import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { createAdapterRegistry } from "@paneloom/data";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp, createState } from "../src/app.js";
import type { ApiDeps } from "../src/api/context.js";
import { SourcePools } from "../src/api/pools.js";
import { loadConfig } from "../src/config.js";
import { createLimits } from "../src/limits/index.js";
import { createLogger } from "../src/logger.js";
import { Metrics } from "../src/metrics.js";
import { verifySignature } from "../src/notify/sign.js";
import type { EmailResult } from "../src/notify/smtp.js";
import { createFixtures, crmBody, D, KEY, TOKEN } from "./api-harness.js";
import { makeCert } from "./certs.js";
import { DATABASE_URL, withClient } from "./helpers.js";
import { freshStore, newPool } from "./jobs-db.js";

/**
 * The test sends through the API, in this process, to a local https server (a certificate made at run time, the name resolved by a hook to loopback):
 * the destination test sends `type: "test"`, the alert test sends a notice marked `[Test]` by mail and `test: true` by webhook.
 */
const NAME = "hooks.example.test";
const cert = makeCert(NAME, `DNS:${NAME}`);
const pool = newPool();
type Seen = { headers: Record<string, string | string[] | undefined>; body: string; url: string };
const seen: Seen[] = [];
const mails: { to: string; subject: string; text: string; deliveryId: string }[] = [];
let server: Server;
let app: ReturnType<typeof buildApp>;
let metrics: Metrics;
let dashboardId: string;

const call = async (method: "GET" | "POST", url: string, payload?: unknown) => {
  const r = await app.inject({ method, url, headers: { authorization: `Bearer ${TOKEN}`, ...(payload === undefined ? {} : { "content-type": "application/json" }) }, ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }) });
  return { status: r.statusCode, body: r.body === "" ? null : (JSON.parse(r.body) as Record<string, any>) }; // eslint-disable-line @typescript-eslint/no-explicit-any
};

beforeAll(async () => {
  await createFixtures();
  await freshStore();
  server = createServer({ cert: cert.cert, key: cert.key }, (req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      seen.push({ headers: req.headers, body: Buffer.concat(chunks).toString("utf8"), url: req.url ?? "" });
      res.writeHead(204).end();
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as AddressInfo).port;
  const config = loadConfig({
    DATABASE_URL, SECRET_KEY: KEY, AUTH_TOKEN: TOKEN, OLLAMA_HOST: "http://127.0.0.1:11434", OLLAMA_MODEL: "m", PUBLIC_URL: "http://127.0.0.1:8080",
    SMTP_HOST: "smtp.example.test", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test",
    WEBHOOK_ALLOWED_HOSTS: `${NAME}:${port}`, WEBHOOK_ALLOWED_NETWORKS: "127.0.0.0/8",
  }, "serve");
  const log = createLogger("silent");
  metrics = new Metrics("test");
  const email = async (_smtp: unknown, o: { to: string; subject: string; text: string; deliveryId: string }): Promise<EmailResult> => {
    mails.push(o);
    return { status: "sent", class: "sent", final: false };
  };
  const deps = {
    pool, config, log, metrics, provider: {} as never, adapter: createAdapterRegistry(), pools: new SourcePools(), version: "t", limits: createLimits(config, pool, log),
    auth: { mode: "token", staticToken: TOKEN, oidc: undefined, pool },
    senders: { resolve: async () => [{ address: "127.0.0.1" }], ca: cert.cert, email: email as never },
  } as unknown as ApiDeps;
  app = buildApp({ log, readiness: async () => ({ store: "ok", migrations: "ok" }), state: createState(), api: deps });
  await app.ready();
  const src = await call("POST", "/api/v1/sources", crmBody);
  expect(src.status).toBe(201);
  dashboardId = (await call("POST", "/api/v1/dashboards", { sourceId: src.body!.id, dashboard: D })).body!.id;
});
afterAll(async () => {
  await app?.close();
  await new Promise((r) => server?.close(r));
  metrics?.stop();
  await pool.end();
});

describe("a test send, through the API, to a local https receiver", () => {
  let hook: { id: string; secret: string };

  it("the destination test sends one signed request of type test with only the name and the time, and answers sent", async () => {
    const port = (server.address() as AddressInfo).port;
    const created = await call("POST", "/api/v1/webhooks", { name: "Local", url: `https://${NAME}:${port}/in/t` });
    expect(created.status).toBe(201);
    hook = { id: created.body!.id, secret: created.body!.secret };
    const r = await call("POST", `/api/v1/webhooks/${hook.id}/test`);
    expect(r).toMatchObject({ status: 200, body: { status: "sent", class: "2xx" } });
    expect(seen).toHaveLength(1);
    const req = seen[0]!;
    expect(req.url).toBe("/in/t");
    const body = JSON.parse(req.body) as Record<string, unknown>;
    expect(body).toMatchObject({ type: "test", test: true, name: "Local" });
    expect(Object.keys(body).sort()).toEqual(["createdAt", "id", "name", "test", "type"]);
    expect(verifySignature({ secrets: [hook.secret], header: String(req.headers["x-paneloom-signature"]), timestamp: String(req.headers["x-paneloom-timestamp"]), deliveryId: String(req.headers["x-paneloom-delivery"]), body: req.body })).toBe(true);
    expect(req.headers["x-paneloom-delivery"]).toBe(body["id"]);
  });

  it("the alert test sends a [Test] email and a webhook body with test: true, answers a result per channel, and changes no state", async () => {
    const a = await call("POST", "/api/v1/alerts", {
      name: "Leads low", dashboardId, widgetId: "leads-total", condition: { operator: "lt", threshold: 100 }, schedule: { everyMinutes: 15 },
      recipients: ["ops@example.test"], webhookIds: [hook.id],
    });
    expect(a.status).toBe(201);
    seen.length = 0;
    const r = await call("POST", `/api/v1/alerts/${a.body!.id}/test`);
    expect(r.status).toBe(200);
    expect(r.body!.results).toEqual([
      { channel: "email", target: null, status: "sent", class: "sent" },
      { channel: "webhook", target: hook.id, status: "sent", class: "2xx" },
    ]);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: "ops@example.test", subject: "[Test] [Paneloom] Alert triggered: Leads low" });
    expect(mails[0]!.text).toContain("Leads: 30");
    expect(seen).toHaveLength(1);
    const body = JSON.parse(seen[0]!.body) as Record<string, unknown>;
    expect(body).toMatchObject({ type: "alert.triggered", test: true, job: { name: "Leads low", kind: "alert" }, items: [{ title: "Leads", status: "ok", value: 30, formatted: "30" }] });
    expect(JSON.stringify(body)).not.toMatch(/SELECT|ops@example|CANARY/);
    expect((await call("GET", `/api/v1/alerts/${a.body!.id}`)).body).toMatchObject({ state: "ok", lastValue: null });
    expect(await withClient(async (c) => [Number((await c.query("SELECT count(*) AS n FROM deliveries")).rows[0].n), Number((await c.query("SELECT count(*) AS n FROM audit WHERE kind = 'notify' AND text LIKE '% test: %'")).rows[0].n)])).toEqual([0, 3]);
  });
});
