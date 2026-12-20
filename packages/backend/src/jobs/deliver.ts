import { audit } from "../api/access.js";
import { keyringOf } from "../crypto.js";
import type { ApiDeps } from "../api/context.js";
import type { JobsConfig } from "../config.js";
import { takeSend } from "../limits/send.js";
import { buildNotice, type Notice } from "../notify/notice.js";
import { sendEmail, type EmailResult } from "../notify/smtp.js";
import { renderJson } from "../notify/render-json.js";
import { renderText } from "../notify/render-text.js";
import { liveSecrets, unseal, webhookHeaders } from "../notify/sign.js";
import { parseAllowedHosts } from "../notify/url.js";
import { sendWebhook, type WebhookResult } from "../notify/webhook.js";
import { emailTarget } from "./outbox.js";
import { afterDeliveryFailure, isStaleDelivery } from "./policy.js";
import { jobActor } from "./run-widget.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type DeliveryRow = { id: string; runId: string; jobId: string; channel: "email" | "webhook"; target: string; event: string; attempts: number; createdAt: number; now: number };

/** What one attempt came to, in the fixed words of the spec: never a body, header, address, status text or upstream message. */
export type Attempt =
  | { type: "sent"; httpStatus?: number }
  | { type: "dropped"; class: string }
  | { type: "failed"; class: string; final: boolean; status?: "blocked"; httpStatus?: number };

export type DeliveryDeps = {
  api: ApiDeps;
  /** The id of this process, written to `deliveries.lease_owner`. */
  owner: string;
  jobs: JobsConfig;
  publicUrl?: string;
  /** Test seams: the senders, and a CA / resolver for the webhook sender. */
  senders?: { webhook?: typeof sendWebhook; email?: typeof sendEmail; resolve?: Parameters<typeof sendWebhook>[0]["resolve"]; ca?: string };
};

/**
 * The claim of the outbox: pending, due, unleased, `FOR UPDATE SKIP LOCKED`; the lease is `leaseMs` from the store's now(). The claim counts the attempt, so a claimer
 * that dies after the send has used one of the five: the delivery is claimed again and sent again with the same id and body.
 */
export async function claimDeliveries(api: Pick<ApiDeps, "pool">, owner: string, limit: number, leaseMs: number): Promise<DeliveryRow[]> {
  if (limit <= 0) return [];
  const { rows } = await api.pool.query<{ id: string; run_id: string; job_id: string; channel: "email" | "webhook"; target: string; event: string; attempts: number; created_ms: number; now_ms: number }>(
    `UPDATE deliveries SET attempts = attempts + 1, lease_owner = $1, lease_until = now() + ($3::float8 * interval '1 millisecond')
      WHERE id IN (SELECT id FROM deliveries WHERE status = 'pending' AND next_attempt_at <= now() AND (lease_until IS NULL OR lease_until <= now())
                    ORDER BY next_attempt_at LIMIT $2 FOR UPDATE SKIP LOCKED)
      RETURNING id, run_id, job_id, channel, target, event, attempts, (extract(epoch from created_at) * 1000)::float8 AS created_ms, (extract(epoch from now()) * 1000)::float8 AS now_ms`,
    [owner, limit, leaseMs],
  );
  return rows.map((r) => ({ id: r.id, runId: r.run_id, jobId: r.job_id, channel: r.channel, target: r.target, event: r.event, attempts: r.attempts, createdAt: Math.round(r.created_ms), now: Math.round(r.now_ms) }));
}

const fromEmail = (r: EmailResult): Attempt => (r.status === "sent" ? { type: "sent" } : { type: "failed", class: r.class, final: r.final, ...(r.status === "blocked" ? { status: "blocked" as const } : {}) });
const fromWebhook = (r: WebhookResult): Attempt =>
  r.status === "sent"
    ? { type: "sent", ...(r.httpStatus ? { httpStatus: r.httpStatus } : {}) }
    : { type: "failed", class: r.status === "blocked" ? (r.reason ?? "blocked") : r.class, final: r.final, ...(r.status === "blocked" ? { status: "blocked" as const } : {}), ...(r.httpStatus ? { httpStatus: r.httpStatus } : {}) };

const limited: Attempt = { type: "failed", class: "limit", final: false, status: "blocked" };
export type SendDeps = Pick<DeliveryDeps, "api" | "jobs" | "publicUrl" | "senders">;
const refused = async ({ api }: SendDeps, kind: "notify_email" | "notify_email_recipient" | "notify_webhook", key: string, limit: number) =>
  !(await takeSend(api.limits.budgets, api.metrics, kind, key, limit)).ok;

/** One message to one recipient: the notice rendered, the two email units taken (the hourly one is given back when the recipient's is refused), the send. `target` is the address hash. */
export async function sendEmailNotice(deps: SendDeps, o: { to: string; target: string; notice: Notice; id: string; at: Date }): Promise<Attempt> {
  const { api, jobs } = deps;
  const smtp = jobs.smtp;
  if (!smtp) return { type: "dropped", class: "channel_unavailable" };
  const msg = renderText(o.notice, { at: o.at, ...(deps.publicUrl ? { publicUrl: deps.publicUrl } : {}) });
  if (!msg.ok) return { type: "failed", class: msg.class, final: true };
  if (await refused(deps, "notify_email", "all", jobs.notify.emailPerHour)) return limited;
  if (await refused(deps, "notify_email_recipient", o.target, jobs.notify.emailPerRecipientDay)) {
    await api.limits.budgets.record("notify_email", "all", -1); // the global unit was not used
    return limited;
  }
  return fromEmail(await (deps.senders?.email ?? sendEmail)(smtp, { to: o.to, subject: msg.subject, text: msg.text, deliveryId: o.id, ...(deps.senders?.ca ? { ca: deps.senders.ca } : {}) }));
}

/**
 * One signed POST to a destination: unsealed, the hourly unit taken, the URL and the addresses checked by the sender. `body` is the JSON text (the same bytes on every
 * retry of one delivery). A previous secret past its 24 hours is discarded here, so it is gone from the store.
 */
export async function sendWebhookTo(deps: SendDeps, o: { destId: string; id: string; body: string }): Promise<Attempt> {
  const { api, jobs } = deps;
  const hosts = parseAllowedHosts(jobs.webhook.allowedHosts.join(","));
  if (jobs.webhook.allowedHosts.length === 0 || !hosts.ok) return { type: "dropped", class: "channel_unavailable" };
  if (!UUID.test(o.destId)) return { type: "dropped", class: "destination_gone" };
  const { rows: dr } = await api.pool.query<{ url_ciphertext: string; secret_ciphertext: string; previous_secret_ciphertext: string | null; previous_secret_until: Date | null; live: boolean }>(
    "SELECT url_ciphertext, secret_ciphertext, previous_secret_ciphertext, previous_secret_until, COALESCE(previous_secret_until > now(), false) AS live FROM webhook_destinations WHERE id = $1",
    [o.destId],
  );
  const dest = dr[0];
  if (!dest) return { type: "dropped", class: "destination_gone" };
  if (dest.previous_secret_ciphertext && !dest.live) await purgePreviousSecrets(api.pool);
  const key = keyringOf(api.config);
  const url = unseal(key, o.destId, "webhook-url", dest.url_ciphertext);
  const secret = unseal(key, o.destId, "webhook-secret", dest.secret_ciphertext);
  if (!url.ok || !secret.ok) {
    api.log.warn({ destination: o.destId, delivery: o.id }, "webhook destination unreadable");
    return { type: "failed", class: "secret_unreadable", final: true };
  }
  const prev = dest.live && dest.previous_secret_ciphertext ? unseal(key, o.destId, "webhook-secret-prev", dest.previous_secret_ciphertext) : undefined;
  if (await refused(deps, "notify_webhook", o.destId, jobs.notify.webhookPerHour)) return limited;
  const headers = webhookHeaders({ deliveryId: o.id, secrets: liveSecrets(secret.value, prev?.ok ? prev.value : undefined, dest.previous_secret_until ?? undefined, new Date()), body: o.body, version: api.version, now: new Date() });
  const nets = jobs.webhook.allowedNetworks;
  return fromWebhook(
    await (deps.senders?.webhook ?? sendWebhook)({
      url: url.value, allowedHosts: hosts.hosts, headers, body: o.body, timeoutMs: jobs.webhook.timeoutMs,
      ...(nets ? { networks: nets } : {}),
      ...(deps.senders?.resolve ? { resolve: deps.senders.resolve } : {}),
      ...(deps.senders?.ca ? { ca: deps.senders.ca } : {}),
    }),
  );
}

/** A previous secret whose 24 hours are over is removed from the store. */
export const purgePreviousSecrets = (pool: Pick<ApiDeps["pool"], "query">): Promise<unknown> =>
  pool.query("UPDATE webhook_destinations SET previous_secret_ciphertext = NULL, previous_secret_until = NULL WHERE previous_secret_ciphertext IS NOT NULL AND previous_secret_until <= now()");

/** Everything one attempt needs, then the send. Returns a fixed class; throws only on a bug or a store failure (the lease then expires and the delivery is claimed again). */
async function attemptDelivery(deps: DeliveryDeps, d: DeliveryRow): Promise<Attempt> {
  const { api } = deps;
  const { rows: jr } = await api.pool.query<{ name: string; recipients: string[] }>("SELECT name, recipients FROM jobs WHERE id = $1", [d.jobId]);
  const job = jr[0];
  if (!job) return { type: "dropped", class: "job_gone" };
  if (isStaleDelivery(d.createdAt, d.now)) return { type: "dropped", class: "stale" };
  const { rows: nr } = await api.pool.query<{ notice: Notice | null }>("SELECT outcome -> 'notice' AS notice FROM job_runs WHERE id = $1", [d.runId]);
  if (!nr[0]?.notice) return { type: "dropped", class: "job_gone" };
  const notice = buildNotice(nr[0].notice);
  const created = new Date(d.createdAt);
  if (d.channel === "email") {
    if (!deps.jobs.smtp) return { type: "dropped", class: "channel_unavailable" };
    const to = job.recipients.find((a) => emailTarget(a) === d.target);
    if (!to) return { type: "dropped", class: "recipient_removed" };
    return sendEmailNotice(deps, { to, target: d.target, notice, id: d.id, at: created });
  }
  if (!UUID.test(d.target)) return { type: "dropped", class: "destination_gone" };
  const { rowCount } = await api.pool.query("SELECT 1 FROM job_webhooks WHERE job_id = $1 AND destination_id = $2", [d.jobId, d.target]);
  if (rowCount === 0) return { type: "dropped", class: "destination_gone" };
  return sendWebhookTo(deps, { destId: d.target, id: d.id, body: renderJson(notice, { id: d.id, createdAt: created, ...(deps.publicUrl ? { publicUrl: deps.publicUrl } : {}) }) });
}

/** Marks the row after the attempt, fenced by the lease, and writes the audit entry and the metric of a final outcome. */
async function settle(deps: DeliveryDeps, d: DeliveryRow, a: Attempt): Promise<void> {
  const { api } = deps;
  const n = d.attempts;
  let status: "sent" | "failed" | "blocked" | "dropped" | "pending";
  let cls: string | null = null;
  let delayMs = 0;
  if (a.type === "sent") status = "sent";
  else if (a.type === "dropped") {
    status = "dropped";
    cls = a.class;
  }
  else {
    cls = a.class;
    const next = a.final ? ({ status: "failed" } as const) : afterDeliveryFailure(n, false);
    if (next.status === "retry") {
      status = "pending";
      delayMs = next.delayMs;
    } else status = a.final && a.status === "blocked" ? "blocked" : "failed";
  }
  const { rowCount } = await api.pool.query(
    `UPDATE deliveries SET status = $3, attempts = $4, error_class = $5, lease_owner = NULL, lease_until = NULL,
            next_attempt_at = CASE WHEN $3 = 'pending' THEN now() + ($6::float8 * interval '1 millisecond') ELSE next_attempt_at END,
            sent_at = CASE WHEN $3 = 'sent' THEN now() ELSE sent_at END, http_status = $7
      WHERE id = $1 AND lease_owner = $2`,
    [d.id, deps.owner, status, n, cls, delayMs, a.type === "dropped" ? null : (a.httpStatus ?? null)],
  );
  if (rowCount !== 1) return; // the lease was lost: the claimer that has it settles it
  const retry = status === "pending";
  api.metrics.notification(d.channel, retry ? (cls === "limit" ? "blocked" : "retry") : (status as "sent" | "failed" | "blocked" | "dropped"));
  api.log.info({ delivery: d.id, run: d.runId, job: d.jobId, channel: d.channel, status, class: cls, attempt: n }, "delivery attempt");
  if (retry) return;
  const { rows } = await api.pool.query<{ dashboard_id: string; widget_id: string | null }>("SELECT dashboard_id, widget_id FROM jobs WHERE id = $1", [d.jobId]);
  await audit(api, {
    kind: "notify", status: status === "sent" ? "ok" : status, durationMs: 0, sourceId: null, dashboardId: rows[0]?.dashboard_id ?? null,
    ...(rows[0]?.widget_id ? { widgetId: rows[0].widget_id } : {}),
    text: `${d.channel} ${d.event}: ${status === "sent" ? (d.channel === "email" ? "sent" : "2xx") : cls}, attempt ${n}`, actor: jobActor(d.jobId),
  });
}

/** One claimed delivery, start to finish. A throw leaves the lease to expire: the delivery is claimed again and sent again with the same id and body (at least once). */
export async function processDelivery(deps: DeliveryDeps, d: DeliveryRow): Promise<void> {
  await settle(deps, d, await attemptDelivery(deps, d));
}

export type WorkerOptions = {
  concurrency?: number;
  tickMs?: number;
  jitterMs?: number;
  leaseMs?: number;
  /** Counted in the service's in-flight count that decides when the process may exit. */
  inflight: { begin: () => void; end: () => void };
};

/** The outbox worker: every replica claims due deliveries by itself (`FOR UPDATE SKIP LOCKED`) and sends them, a few at once. */
export class DeliveryWorker {
  private readonly running = new Set<Promise<void>>();
  private stopping = false;
  private started = false;
  private timer: NodeJS.Timeout | undefined;
  private tickDone: Promise<void> = Promise.resolve();
  private readonly leaseMs: number;

  constructor(private readonly deps: DeliveryDeps, private readonly o: WorkerOptions) {
    // longer than the slowest attempt (the senders are bounded by their timeouts)
    this.leaseMs = o.leaseMs ?? Math.max(deps.jobs.smtp?.timeoutMs ?? 0, deps.jobs.webhook.timeoutMs) + 60_000;
  }

  start(): void {
    if (this.stopping || this.started) return;
    this.started = true;
    const loop = (): void => {
      if (this.stopping) return;
      this.tickDone = this.tick().finally(() => {
        if (!this.stopping) this.timer = setTimeout(loop, (this.o.tickMs ?? 5000) + Math.random() * (this.o.jitterMs ?? 1000));
      });
    };
    loop();
  }

  async tick(): Promise<void> {
    if (this.stopping) return;
    this.o.inflight.begin();
    try {
      await purgePreviousSecrets(this.deps.api.pool).catch(() => undefined);
      const free = (this.o.concurrency ?? 4) - this.running.size;
      for (const d of await claimDeliveries(this.deps.api, this.deps.owner, free, this.leaseMs)) {
        if (this.stopping) {
          await this.release(d);
          continue;
        }
        this.launch(d);
      }
    } catch (err) {
      this.deps.api.log.warn({ err: { name: (err as Error).name } }, "delivery tick failed");
    } finally {
      this.o.inflight.end();
    }
  }

  private release(d: DeliveryRow): Promise<unknown> {
    return this.deps.api.pool.query("UPDATE deliveries SET lease_until = now(), lease_owner = NULL WHERE id = $1 AND lease_owner = $2", [d.id, this.deps.owner]).catch(() => undefined);
  }

  private launch(d: DeliveryRow): void {
    this.o.inflight.begin();
    const p: Promise<void> = processDelivery(this.deps, d)
      .catch((err: unknown) => this.deps.api.log.error({ delivery: d.id, err: { name: (err as Error).name } }, "delivery failed unexpectedly"))
      .finally(() => {
        this.running.delete(p);
        this.o.inflight.end();
      });
    this.running.add(p);
  }

  /** Stops claiming and lets the attempts in flight finish within `deadlineMs`; the rest stays pending and is claimed by another replica. */
  async stop(deadlineMs: number): Promise<void> {
    this.stopping = true;
    clearTimeout(this.timer);
    const settled = Promise.all([this.tickDone, ...this.running]);
    await Promise.race([settled, new Promise((r) => setTimeout(r, deadlineMs).unref())]);
  }
}
