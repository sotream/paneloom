import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Writable } from "node:stream";
import { pino } from "pino";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { ApiDeps } from "../src/api/context.js";
import { loadConfig } from "../src/config.js";
import { encryptSecret } from "../src/crypto.js";
import { claimDeliveries, DeliveryWorker, processDelivery, type DeliveryDeps } from "../src/jobs/deliver.js";
import { emailTarget } from "../src/jobs/outbox.js";
import { createLimits } from "../src/limits/index.js";
import { Metrics } from "../src/metrics.js";
import { buildNotice } from "../src/notify/notice.js";
import type { EmailResult } from "../src/notify/smtp.js";
import type { WebhookResult } from "../src/notify/webhook.js";
import { verifySignature } from "../src/notify/sign.js";
import { DATABASE_URL, withClient } from "./helpers.js";
import { addJob, freshStore, newPool } from "./jobs-db.js";

const KEY_HEX = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";
const BASE = { DATABASE_URL: "postgres://u:p@localhost:5432/db", SECRET_KEY: KEY_HEX, AUTH_TOKEN: "ab12CD34ef56GH78ij90KL12mn34OP56", OLLAMA_HOST: "http://127.0.0.1:11434", OLLAMA_MODEL: "m" };
const SMTP = { SMTP_HOST: "smtp.example.test", SMTP_FROM: "alerts@example.test", SMTP_USER: "mailer", SMTP_PASSWORD: "CANARY-SMTP", WEBHOOK_ALLOWED_HOSTS: "hooks.example.test" };
const URL_SECRET = "https://hooks.example.test/hook/CANARY-PATH";
const WH_SECRET = "whsec_CANARYSECRETCANARYSECRETCANARYSECRET12345";
const RECIPIENT = "canary@example.test";

const pool = newPool();
afterAll(() => pool.end());
let dashboardId = "";
let logs: string[] = [];
let metrics: Metrics;
beforeEach(async () => {
  ({ dashboardId } = await freshStore());
  logs = [];
  metrics = new Metrics("test");
});

function setup(env: Record<string, string> = {}, senders: DeliveryDeps["senders"] = {}) {
  const config = loadConfig({ ...BASE, ...SMTP, ...env }, "serve");
  const log = pino({ level: "trace" }, new Writable({ write(c, _e, cb) { logs.push(String(c)); cb(); } }));
  const api = { pool, config, log, metrics, limits: createLimits(config, pool, log), version: "9.9.9" } as unknown as ApiDeps;
  const deps: DeliveryDeps = { api, owner: "replica-1", jobs: config.jobs, publicUrl: "https://paneloom.example.test", senders };
  return { api, deps, config, log };
}
/** Claims what is due and works it, as a worker tick does. */
const work = async (deps: DeliveryDeps, owner = deps.owner) => {
  const rows = await claimDeliveries(deps.api, owner, 10, 60_000);
  // a throw leaves the lease to expire, as the worker does
  for (const d of rows) await processDelivery({ ...deps, owner }, d).catch(() => undefined);
  return rows.length;
};
const sealed = (id: string, field: string, v: string) => encryptSecret({ current: Buffer.from(KEY_HEX, "hex") }, `${id}:${field}`, v);

async function seed(o: { channel?: "email" | "webhook"; recipients?: string[]; destination?: boolean; ageHours?: number; name?: string } = {}) {
  const jobId = await addJob(dashboardId, { dueSecondsAgo: -3600 });
  await withClient((c) => c.query("UPDATE jobs SET name = $2, recipients = $3 WHERE id = $1", [jobId, o.name ?? "CANARY-NAME", o.recipients ?? [RECIPIENT]]));
  const notice = buildNotice({
    event: "alert.triggered", job: { id: jobId, kind: "alert", name: o.name ?? "CANARY-NAME" }, dashboard: { id: dashboardId, title: "Sales" },
    items: [{ title: "Leads", status: "ok", value: 5, formatted: "5" }], alert: { operator: "gt", threshold: 1, state: "triggered", previousState: "ok" }, test: false,
  });
  const runId = await withClient(async (c) => (await c.query("INSERT INTO job_runs (job_id, scheduled_for, trigger, status, outcome) VALUES ($1, now(), 'scheduled', 'ok', $2) RETURNING id", [jobId, JSON.stringify({ notice })])).rows[0].id as string);
  let destId: string | undefined;
  if (o.destination !== false) {
    destId = randomUUID();
    await withClient(async (c) => {
      await c.query("INSERT INTO webhook_destinations (id, name, url_ciphertext, host, port, secret_ciphertext) VALUES ($1, $2, $3, 'hooks.example.test', 443, $4)", [destId, `d-${destId}`, sealed(destId!, "webhook-url", URL_SECRET), sealed(destId!, "webhook-secret", WH_SECRET)]);
      await c.query("INSERT INTO job_webhooks (job_id, destination_id) VALUES ($1, $2)", [jobId, destId]);
    });
  }
  const add = (channel: "email" | "webhook", target: string) =>
    withClient(async (c) => (await c.query("INSERT INTO deliveries (run_id, job_id, channel, target, event, created_at) VALUES ($1, $2, $3, $4, 'alert.triggered', now() - ($5::float8 * interval '1 hour')) RETURNING id", [runId, jobId, channel, target, o.ageHours ?? 0])).rows[0].id as string);
  return { jobId, runId, destId, notice, hook: () => add("webhook", destId!), mail: (addr = RECIPIENT) => add("email", emailTarget(addr)) };
}
const row = (id: string) => withClient(async (c) => (await c.query("SELECT * FROM deliveries WHERE id = $1", [id])).rows[0]);
const due = (id: string) => withClient((c) => c.query("UPDATE deliveries SET next_attempt_at = now() WHERE id = $1", [id]));
const audits = () => withClient(async (c) => (await c.query("SELECT kind, status, text, actor_id, sql, params FROM audit WHERE kind = 'notify' ORDER BY at")).rows);
const series = (name: string) => metrics.render().split("\n").filter((l) => l.startsWith(name)).join("\n");

type Seen = { headers: Record<string, string>; body: string; url: string };
const webhookSender = (answers: (WebhookResult | "throw")[]) => {
  const seen: Seen[] = [];
  const fn = (async (o: { url: string; headers: Record<string, string>; body: Buffer | string }) => {
    seen.push({ headers: o.headers, body: String(o.body), url: o.url });
    const a = answers[Math.min(seen.length - 1, answers.length - 1)]!;
    if (a === "throw") throw new Error("the claimer died after the response");
    return a;
  }) as never;
  return { seen, fn };
};
const SENT: WebhookResult = { status: "sent", class: "2xx", final: false };
const fail = (cls: WebhookResult["class"], final = false): WebhookResult => ({ status: "failed", class: cls, final });

describe("a webhook delivery", () => {
  it("is sent signed with its own id, marked sent, audited by class, and nothing of it leaks", async () => {
    const wh = webhookSender([SENT]);
    const { deps } = setup({}, { webhook: wh.fn });
    const s = await seed();
    const id = await s.hook();
    expect(await work(deps)).toBe(1);
    expect(await row(id)).toMatchObject({ status: "sent", attempts: 1, error_class: null, lease_owner: null });
    const [req] = wh.seen;
    expect(req!.url).toBe(URL_SECRET); // the decrypted URL goes to the sender only
    expect(req!.headers["X-Paneloom-Delivery"]).toBe(id);
    expect(verifySignature({ secrets: [WH_SECRET], header: req!.headers["X-Paneloom-Signature"]!, timestamp: req!.headers["X-Paneloom-Timestamp"]!, deliveryId: id, body: req!.body })).toBe(true);
    expect(JSON.parse(req!.body)).toMatchObject({ id, type: "alert.triggered", job: { name: "CANARY-NAME" }, dashboard: { title: "Sales", url: `https://paneloom.example.test/#/dashboards/${dashboardId}` } });
    const a = await audits();
    expect(a).toEqual([expect.objectContaining({ kind: "notify", status: "ok", text: "webhook alert.triggered: 2xx, attempt 1", actor_id: `job:${s.jobId}`, sql: null, params: null })]);
    expect(series("paneloom_notifications_total")).toContain('{channel="webhook",status="sent"} 1');
  });

  it("503 five times: tried at 1 min, 5 min, 30 min and 2 hours, then failed (5xx) with one audit entry", async () => {
    const wh = webhookSender([fail("5xx")]);
    const { deps } = setup({}, { webhook: wh.fn });
    const id = await (await seed()).hook();
    const delays: number[] = [];
    for (let i = 1; i <= 5; i++) {
      expect(await work(deps)).toBe(1);
      const r = await row(id);
      expect(r.attempts).toBe(i);
      if (r.status === "pending") {
        delays.push(await withClient(async (c) => Math.round(Number((await c.query("SELECT extract(epoch from next_attempt_at - now()) AS s FROM deliveries WHERE id = $1", [id])).rows[0].s) / 60)));
        await due(id);
      }
    }
    expect(delays).toEqual([1, 5, 30, 120]);
    expect(await row(id)).toMatchObject({ status: "failed", attempts: 5, error_class: "5xx" });
    expect(wh.seen).toHaveLength(5);
    expect(new Set(wh.seen.map((s) => s.headers["X-Paneloom-Delivery"])).size).toBe(1);
    expect(new Set(wh.seen.map((s) => s.body)).size).toBe(1);
    expect(await audits()).toEqual([expect.objectContaining({ status: "failed", text: "webhook alert.triggered: 5xx, attempt 5" })]);
    expect(series("paneloom_notifications_total")).toMatch(/status="retry"} 4/);
    expect(await work(deps)).toBe(0);
  });

  it("a 410 is tried once and ends failed (4xx)", async () => {
    const wh = webhookSender([fail("4xx", true)]);
    const { deps } = setup({}, { webhook: wh.fn });
    const id = await (await seed()).hook();
    await work(deps);
    expect(await row(id)).toMatchObject({ status: "failed", attempts: 1, error_class: "4xx" });
  });

  it("stores the receiver's status with the outcome: 502 three times reads 502, a later timeout reads null, an email null", async () => {
    const wh = webhookSender([{ ...fail("5xx"), httpStatus: 502 }, { ...fail("5xx"), httpStatus: 502 }, { ...fail("5xx"), httpStatus: 502 }, fail("timeout")]);
    const { deps } = setup({}, { webhook: wh.fn, email: (async () => ({ status: "sent" })) as never });
    const s = await seed();
    const id = await s.hook();
    const mail = await s.mail();
    for (let i = 1; i <= 3; i++) {
      await work(deps);
      await due(id);
    }
    expect(await row(id)).toMatchObject({ attempts: 3, error_class: "5xx", http_status: 502 });
    expect((await row(mail)).http_status).toBeNull();
    await work(deps);
    expect(await row(id)).toMatchObject({ attempts: 4, error_class: "timeout", http_status: null });
  });

  it("a blocked address or host is final and `blocked`", async () => {
    const wh = webhookSender([{ status: "blocked", class: "blocked", reason: "address_blocked", final: true }]);
    const { deps } = setup({}, { webhook: wh.fn });
    const id = await (await seed()).hook();
    await work(deps);
    expect(await row(id)).toMatchObject({ status: "blocked", attempts: 1, error_class: "address_blocked" });
    expect(series("paneloom_notifications_total")).toContain('{channel="webhook",status="blocked"} 1');
  });

  it("REPRO: a claimer that dies after the response leaves the row leased; the next claimer sends again with the SAME id and body, and the row ends sent with attempts 2", async () => {
    const dies = webhookSender(["throw"]);
    const first = setup({}, { webhook: dies.fn });
    const id = await (await seed()).hook();
    await work(first.deps, "replica-a"); // the request was answered, the row is never updated
    expect(await row(id)).toMatchObject({ status: "pending", attempts: 1, lease_owner: "replica-a" });
    expect(await work(first.deps, "replica-b")).toBe(0); // the lease is alive
    await withClient((c) => c.query("UPDATE deliveries SET lease_until = now() - interval '1 second' WHERE id = $1", [id]));
    const ok = webhookSender([SENT]);
    const second = setup({}, { webhook: ok.fn });
    expect(await work(second.deps, "replica-b")).toBe(1);
    expect(await row(id)).toMatchObject({ status: "sent", attempts: 2 });
    expect(ok.seen[0]!.headers["X-Paneloom-Delivery"]).toBe(dies.seen[0]!.headers["X-Paneloom-Delivery"]);
    expect(ok.seen[0]!.body).toBe(dies.seen[0]!.body);
    expect(Number(ok.seen[0]!.headers["X-Paneloom-Timestamp"])).toBeGreaterThanOrEqual(Number(dies.seen[0]!.headers["X-Paneloom-Timestamp"]));
    expect(verifySignature({ secrets: [WH_SECRET], header: ok.seen[0]!.headers["X-Paneloom-Signature"]!, timestamp: ok.seen[0]!.headers["X-Paneloom-Timestamp"]!, deliveryId: id, body: ok.seen[0]!.body })).toBe(true);
  });

  it("REPRO, a real kill: a process SIGKILLed between the response and the update; another sends again with the same id and body", async () => {
    const dist = resolve(import.meta.dirname, "../dist");
    const script = join(dist, `kill-child-${process.pid}.mjs`);
    const out = join(tmpdir(), `sent-${process.pid}.json`);
    writeFileSync(script, `
      import { writeFileSync } from "node:fs";
      import pg from "pg";
      import { pino } from "pino";
      import { loadConfig } from "./config.js";
      import { createLimits } from "./limits/index.js";
      import { Metrics } from "./metrics.js";
      import { claimDeliveries, processDelivery } from "./jobs/deliver.js";
      const config = loadConfig(process.env, "serve");
      const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
      const log = pino({ level: "silent" });
      const api = { pool, config, log, metrics: new Metrics("t"), limits: createLimits(config, pool, log), version: "9.9.9" };
      // the request was answered 200; the process dies before it can mark the row
      const webhook = async (o) => { writeFileSync(process.env.OUT, JSON.stringify({ headers: o.headers, body: String(o.body) })); process.kill(process.pid, "SIGKILL"); await new Promise(() => {}); };
      for (const d of await claimDeliveries(api, "doomed", 5, 60000)) await processDelivery({ api, owner: "doomed", jobs: config.jobs, publicUrl: config.publicUrl, senders: { webhook } }, d);
    `);
    try {
      const id = await (await seed()).hook();
      const child = spawn("node", [script], { env: { PATH: process.env.PATH ?? "", ...BASE, ...SMTP, DATABASE_URL, PUBLIC_URL: "https://paneloom.example.test", OUT: out }, stdio: "ignore" });
      const signal = await new Promise<string | null>((r) => child.on("exit", (_c, sig) => r(sig)));
      expect(signal).toBe("SIGKILL");
      expect(await row(id)).toMatchObject({ status: "pending", attempts: 1, lease_owner: "doomed" });
      await withClient((c) => c.query("UPDATE deliveries SET lease_until = now() - interval '1 second' WHERE id = $1", [id]));
      const ok = webhookSender([SENT]);
      await work(setup({}, { webhook: ok.fn }).deps, "survivor");
      expect(await row(id)).toMatchObject({ status: "sent", attempts: 2 });
      const first = JSON.parse(readFileSync(out, "utf8")) as { headers: Record<string, string>; body: string };
      expect(ok.seen[0]!.headers["X-Paneloom-Delivery"]).toBe(first.headers["X-Paneloom-Delivery"]);
      expect(ok.seen[0]!.body).toBe(first.body);
    } finally {
      rmSync(script, { force: true });
      rmSync(out, { force: true });
    }
  });

  it("two replicas claim one delivery once", async () => {
    const { api } = setup();
    await (await seed()).hook();
    const [a, b] = await Promise.all([claimDeliveries(api, "a", 5, 60_000), claimDeliveries(api, "b", 5, 60_000)]);
    expect(a.length + b.length).toBe(1);
  });

  it("a destination under another SECRET_KEY, or a moved ciphertext, fails finally as secret_unreadable and logs the destination id only", async () => {
    const wh = webhookSender([SENT]);
    const { deps } = setup({ SECRET_KEY: "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90" }, { webhook: wh.fn });
    const s = await seed();
    const id = await s.hook();
    await work(deps);
    expect(await row(id)).toMatchObject({ status: "failed", error_class: "secret_unreadable", attempts: 1 });
    expect(wh.seen).toHaveLength(0);
    expect(logs.join("")).toContain(s.destId!);
    // a ciphertext copied into the other column of the same row
    const { deps: right } = setup({}, { webhook: wh.fn });
    await withClient((c) => c.query("UPDATE webhook_destinations SET secret_ciphertext = url_ciphertext WHERE id = $1", [s.destId]));
    await withClient((c) => c.query("UPDATE deliveries SET status = 'pending', attempts = 0, next_attempt_at = now() WHERE id = $1", [id]));
    await work(right);
    expect(await row(id)).toMatchObject({ status: "failed", error_class: "secret_unreadable" });
    expect(wh.seen).toHaveLength(0);
  });
});

describe("limits that fail closed", () => {
  it("a spent webhook budget is blocked (class limit), counted, and retried later", async () => {
    const wh = webhookSender([SENT]);
    const { deps } = setup({ NOTIFY_WEBHOOK_PER_HOUR: "1" }, { webhook: wh.fn });
    const s = await seed();
    const a = await s.hook();
    // a second run of the same job to a second delivery to the same destination
    const run2 = await withClient(async (c) => (await c.query("INSERT INTO job_runs (job_id, scheduled_for, trigger, status, outcome) VALUES ($1, now() + interval '1 minute', 'scheduled', 'ok', $2) RETURNING id", [s.jobId, JSON.stringify({ notice: s.notice })])).rows[0].id as string);
    const b = await withClient(async (c) => (await c.query("INSERT INTO deliveries (run_id, job_id, channel, target, event) VALUES ($1, $2, 'webhook', $3, 'alert.triggered') RETURNING id", [run2, s.jobId, s.destId])).rows[0].id as string);
    await work(deps);
    const [ra, rb] = [await row(a), await row(b)];
    const [went, held] = ra.status === "sent" ? [ra, rb] : [rb, ra];
    expect(went.status).toBe("sent");
    expect(held).toMatchObject({ status: "pending", attempts: 1, error_class: "limit" });
    const heldId = held.id as string;
    expect(series("paneloom_budget_rejected_total")).toContain('{budget="notify_webhook"} 1');
    expect(series("paneloom_notifications_total")).toContain('{channel="webhook",status="blocked"} 1');
    expect(wh.seen).toHaveLength(1);
    await due(heldId);
    await work(deps); // still spent: blocked again, still pending, one more attempt
    expect(await row(heldId)).toMatchObject({ status: "pending", attempts: 2 });
  });

  it("a mail bomb: three messages go for NOTIFY_EMAIL_PER_RECIPIENT_DAY=3, the fourth is blocked, and `usage` holds no address", async () => {
    const sent: string[] = [];
    const email = (async (_smtp: unknown, o: { to: string }): Promise<EmailResult> => (sent.push(o.to), { status: "sent", class: "sent", final: false })) as never;
    const { deps } = setup({ NOTIFY_EMAIL_PER_RECIPIENT_DAY: "3" }, { email });
    const s = await seed();
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      const run = await withClient(async (c) => (await c.query("INSERT INTO job_runs (job_id, scheduled_for, trigger, status, outcome) VALUES ($1, now() + ($2::int * interval '1 minute'), 'scheduled', 'ok', $3) RETURNING id", [s.jobId, i + 1, JSON.stringify({ notice: s.notice })])).rows[0].id as string);
      ids.push(await withClient(async (c) => (await c.query("INSERT INTO deliveries (run_id, job_id, channel, target, event) VALUES ($1, $2, 'email', $3, 'alert.triggered') RETURNING id", [run, s.jobId, emailTarget(RECIPIENT)])).rows[0].id as string));
    }
    await work(deps);
    expect(sent).toEqual([RECIPIENT, RECIPIENT, RECIPIENT]);
    const statuses = await Promise.all(ids.map(async (id) => (await row(id)).error_class));
    expect(statuses.filter((c) => c === "limit")).toHaveLength(1);
    const usage = await withClient(async (c) => JSON.stringify((await c.query("SELECT * FROM usage")).rows));
    expect(usage).not.toContain("canary");
    expect(usage).toContain(emailTarget(RECIPIENT));
    // the refused one gave its global unit back: 3 sent = 3 of the hourly budget
    expect(await withClient(async (c) => Number((await c.query("SELECT sum(amount) AS n FROM usage WHERE kind = 'notify_email'")).rows[0].n))).toBe(3);
  });

  it("a budget that cannot be counted refuses the send: blocked, not sent, retried", async () => {
    const wh = webhookSender([SENT]);
    const { deps, api } = setup({}, { webhook: wh.fn });
    (api.limits as { budgets: unknown }).budgets = { reserve: async () => ({ ok: false, retryAfter: 5, unavailable: true }), record: async () => undefined };
    const id = await (await seed()).hook();
    await work(deps);
    expect(await row(id)).toMatchObject({ status: "pending", error_class: "limit", attempts: 1 });
    expect(wh.seen).toHaveLength(0);
  });
});

describe("what ends a delivery without a send", () => {
  it("older than 24 hours is dropped (stale); a job, a destination, a recipient or a channel that is gone is dropped", async () => {
    const wh = webhookSender([SENT]);
    const email = (async () => ({ status: "sent", class: "sent", final: false })) as never;
    const { deps } = setup({}, { webhook: wh.fn, email });
    const stale = await (await seed({ ageHours: 25 })).hook();
    const noDest = await seed();
    const orphan = await noDest.hook();
    await withClient((c) => c.query("DELETE FROM job_webhooks WHERE job_id = $1", [noDest.jobId]));
    const noRecipient = await (await seed({ recipients: ["other@example.test"] })).mail();
    await work(deps);
    expect(await row(stale)).toMatchObject({ status: "dropped", error_class: "stale" });
    expect(await row(orphan)).toMatchObject({ status: "dropped", error_class: "destination_gone" });
    expect(await row(noRecipient)).toMatchObject({ status: "dropped", error_class: "recipient_removed" });
    const unavailable = setup({ WEBHOOK_ALLOWED_HOSTS: "" }, { webhook: wh.fn });
    delete (unavailable.deps.jobs as { smtp?: unknown }).smtp;
    const w = await seed();
    const a = await w.hook();
    const b = await w.mail();
    await work(unavailable.deps);
    expect([(await row(a)).error_class, (await row(b)).error_class]).toEqual(["channel_unavailable", "channel_unavailable"]);
    expect(wh.seen).toHaveLength(0);
    const finals = await audits();
    expect(finals.every((e) => e.status === "dropped")).toBe(true);
    const dropped = [...series("paneloom_notifications_total").matchAll(/status="dropped"} (\d+)/g)].reduce((n, m) => n + Number(m[1]), 0);
    expect(dropped).toBe(5);
  });

  it("an email goes to the resolved address with the delivery id, and an unsafe name fails finally", async () => {
    const calls: { to: string; subject: string; deliveryId: string }[] = [];
    const email = (async (_s: unknown, o: { to: string; subject: string; deliveryId: string }): Promise<EmailResult> => (calls.push(o), { status: "sent", class: "sent", final: false })) as never;
    const { deps } = setup({}, { email });
    const good = await seed();
    const id = await good.mail();
    const bad = await seed({ name: "x\r\nBcc: v@example.test" });
    const badId = await bad.mail();
    await work(deps);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ to: RECIPIENT, deliveryId: id, subject: "[Paneloom] Alert triggered: CANARY-NAME" });
    expect(await row(id)).toMatchObject({ status: "sent" });
    expect(await row(badId)).toMatchObject({ status: "failed", error_class: "unsafe_text", attempts: 1 });
  });
});

describe("no content in logs, audit or metrics", () => {
  it("canaries of the address, the path, the name and the SMTP password never appear after sends, failures and blocks", async () => {
    const wh = webhookSender([SENT, fail("5xx"), { status: "blocked", class: "blocked", reason: "host_not_allowed", final: true }, fail("timeout")]);
    const email = (async (): Promise<EmailResult> => ({ status: "failed", class: "5xx", final: true })) as never;
    const { deps } = setup({ LOG_LEVEL: "trace" }, { webhook: wh.fn, email });
    for (let i = 0; i < 4; i++) await (await seed()).hook();
    await (await seed()).mail();
    await work(deps);
    const all = [logs.join(""), JSON.stringify(await audits()), metrics.render(), await withClient(async (c) => JSON.stringify((await c.query("SELECT * FROM audit")).rows))].join("\n");
    for (const canary of ["canary@example.test", "CANARY-PATH", "CANARY-NAME", "CANARY-SMTP", WH_SECRET, "hooks.example.test"]) expect(all, canary).not.toContain(canary);
    expect(logs.length).toBeGreaterThan(0);
  });
});

describe("the worker", () => {
  it("claims on its tick, sends, and stops claiming when stopped", async () => {
    const wh = webhookSender([SENT]);
    const { deps } = setup({}, { webhook: wh.fn });
    const id = await (await seed()).hook();
    let open = 0;
    const worker = new DeliveryWorker(deps, { inflight: { begin: () => void open++, end: () => void open-- }, tickMs: 50, jitterMs: 1 });
    worker.start();
    await new Promise((r) => setTimeout(r, 400));
    await worker.stop(5000);
    expect(await row(id)).toMatchObject({ status: "sent" });
    expect(open).toBe(0);
    const later = await (await seed()).hook();
    await new Promise((r) => setTimeout(r, 200));
    expect((await row(later)).status).toBe("pending");
  });
});
