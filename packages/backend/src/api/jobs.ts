import { randomUUID } from "node:crypto";
import type { FastifyRequest } from "fastify";
import type pg from "pg";
import type { Dashboard } from "@paneloom/catalog";
import type { JobKind, JobRow } from "../jobs/lease-types.js";
import { emailTarget } from "../jobs/outbox.js";
import { pruneRuns } from "../jobs/runs.js";
import { sendEmailNotice, sendWebhookTo, type Attempt } from "../jobs/deliver.js";
import { buildNotice, type Notice } from "../notify/notice.js";
import { renderJson } from "../notify/render-json.js";
import { checkRecipients } from "../notify/email.js";
import { audit, insertAudit } from "./access.js";
import { creatorLevel, meets, visibleJobs, type Authorized, type Principal } from "./grants.js";
import { findDashboard, readDocument, type DashboardRow } from "./store.js";
import type { ApiDeps } from "./context.js";
import { ApiError, invalid, isRecord, isUuid, pageOf, pageRows, publicLabel, type Issue } from "./util.js";

/** A `jobs` row with the times in epoch milliseconds, the attached destinations and the status of the last scheduled run. */
export type JobDb = {
  id: string; kind: JobKind; name: string; dashboard_id: string; widget_id: string | null; config: Record<string, unknown>; schedule: Record<string, unknown>; timezone: string;
  enabled: boolean; disabled_reason: string | null; state: "ok" | "triggered" | "error"; state_since: Date; streak: number; failures: number; notified_trigger: boolean;
  last_value: number | null; last_checked_at: Date | null; last_error_class: string | null; next_run_at: Date | null; recipients: string[];
  created_by_kind: string | null; created_by_label: string | null; created_at: Date; updated_at: Date;
  webhook_ids: string[] | null; last_status: string | null;
  anchor_ms: number; next_ms: number | null; trigger_ms: number | null; notice_ms: number | null; created_by_id: string | null;
  created_by_groups: string[]; created_by_role: string | null;
  /** Read-only fields of the job screens (alerts-ui): the dashboard's title and current version, its source's currency, the newest scheduled run of a report. */
  dashboard_title: string | null; dashboard_version: number | null; source_currency: string | null;
  /** The widgets of the dashboard's current version, read once per distinct dashboard by `withWidgets` (not a column). */
  widgets?: Dashboard["widgets"];
  last_run: { status: string; scheduledFor: string; finishedAt: string | null; outcome: Record<string, unknown> | null } | null;
};

const SELECT = `SELECT j.*, extract(epoch from j.anchor_at) * 1000 AS anchor_ms, extract(epoch from j.next_run_at) * 1000 AS next_ms,
  extract(epoch from j.last_trigger_at) * 1000 AS trigger_ms, extract(epoch from j.last_notice_at) * 1000 AS notice_ms,
  (SELECT array_agg(w.destination_id::text ORDER BY w.destination_id) FROM job_webhooks w WHERE w.job_id = j.id) AS webhook_ids,
  (SELECT r.status FROM job_runs r WHERE r.job_id = j.id AND r.trigger = 'scheduled' ORDER BY r.scheduled_for DESC LIMIT 1) AS last_status,
  CASE WHEN j.kind = 'report' THEN (SELECT json_build_object('status', r.status, 'scheduledFor', r.scheduled_for, 'finishedAt', r.finished_at, 'outcome', r.outcome)
    FROM job_runs r WHERE r.job_id = j.id AND r.trigger = 'scheduled' ORDER BY r.scheduled_for DESC LIMIT 1) END AS last_run,
  jdash.title AS dashboard_title, jdash.current_version AS dashboard_version, jsrc.currency AS source_currency
  FROM jobs j
  LEFT JOIN dashboards jdash ON jdash.id = j.dashboard_id
  LEFT JOIN sources jsrc ON jsrc.id = jdash.source_id`;
const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

/** With `actor`, a job whose dashboard the actor does not hold `edit` on is not found (design 12; the lists of runs). */
export async function findJob(deps: Pick<ApiDeps, "pool">, kind: JobKind, id: string, actor?: Principal | null): Promise<JobDb> {
  const v = actor === undefined ? { sql: "TRUE", params: [] as unknown[] } : actor === null ? { sql: "FALSE", params: [] as unknown[] } : visibleJobs(actor, "j", 3);
  const { rows } = isUuid(id) ? await deps.pool.query<JobDb>(`${SELECT} WHERE j.id = $1 AND j.kind = $2 AND ${v.sql}`, [id, kind, ...v.params]) : { rows: [] as JobDb[] };
  if (!rows[0]) throw new ApiError(404, `${kind}_not_found`, `No such ${kind}.`);
  return (await withWidgets(deps, rows))[0]!;
}

/**
 * The dashboard of a job for the caller of Run now or Test (design 8, 12): `edit` on it, looked up by the caller's own row, not the scheduler's loader.
 * A hidden dashboard is the job's own `404` (`alert_not_found`, `report_not_found`), so the answer cannot tell a hidden dashboard from a missing job.
 */
export async function dashboardOfJob(deps: Pick<ApiDeps, "pool">, req: FastifyRequest, r: JobDb): Promise<Authorized<DashboardRow>> {
  try {
    return await findDashboard(deps.pool, r.dashboard_id, { actor: req.actor, need: "edit" });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) throw new ApiError(404, `${r.kind}_not_found`, `No such ${r.kind}.`);
    throw err;
  }
}

/**
 * The job for a route with an `:id` (row J): `findJob`, then `edit` on its dashboard by the caller's own row (design 12, 19). A hidden dashboard is the job's own `404`
 * (the body of an unknown id), a `view` holder is `403`. The check comes before anything that depends on the body.
 */
export async function findJobFor(deps: Pick<ApiDeps, "pool">, req: FastifyRequest, kind: JobKind, id: string): Promise<JobDb> {
  const r = await findJob(deps, kind, id);
  await dashboardOfJob(deps, req, r);
  return r;
}

/**
 * Test refuses when the creator's live level fails the claim rule (corrections 2.1, 3.2): `edit` or above through the role ceiling, on a restricted dashboard only.
 * Decided before the source is touched; the two reads here are of the store (the token's current role, the grants).
 */
export async function refuseLostCreator(deps: Pick<ApiDeps, "pool">, r: JobDb, d: Authorized<DashboardRow>): Promise<void> {
  let role = r.created_by_role;
  if (r.created_by_kind === "token") {
    // liveness holds on an open dashboard too: the claim pauses a job whose creating token is revoked, expired or gone (`creatorRevoked`)
    const { rows } = await deps.pool.query<{ role: string }>("SELECT role FROM api_tokens WHERE id::text = $1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())", [r.created_by_id]);
    if (!rows[0]) throw new ApiError(409, "access_lost", "The creator of this job no longer has access to its dashboard.");
    role = rows[0].role;
  }
  // role and grant level are checked on a restricted dashboard only
  if (d.access !== "restricted") return;
  const { rows: g } = await deps.pool.query<{ kind: "user" | "group" | "token"; id: string; level: "view" | "edit" | "manage" }>("SELECT principal_kind AS kind, principal_id AS id, level FROM dashboard_grants WHERE dashboard_id = $1", [d.id]);
  const level = creatorLevel({ id: r.created_by_id, kind: r.created_by_kind, role, groups: r.created_by_groups }, { access: d.access, ownerId: d.owner_id, ownerKind: d.owner_kind, grants: g });
  if (!meets(level, "edit")) throw new ApiError(409, "access_lost", "The creator of this job no longer has access to its dashboard.");
}

/** The `JobRow` the handlers read, from a stored row. */
export const toJobRow = (r: JobDb): JobRow => ({
  id: r.id, kind: r.kind, name: r.name, dashboardId: r.dashboard_id, widgetId: r.widget_id, config: r.config, schedule: r.schedule, timezone: r.timezone,
  anchorAt: Math.round(Number(r.anchor_ms)), nextRunAt: Math.round(num(r.next_ms) ?? 0), recipients: r.recipients,
  alertState: { state: r.state, streak: r.streak, failures: r.failures, notifiedTrigger: r.notified_trigger, lastTriggerAt: num(r.trigger_ms), lastNoticeAt: num(r.notice_ms) },
  createdBy: { id: r.created_by_id, kind: r.created_by_kind },
});

const iso = (d: Date | null): string | null => (d === null ? null : d.toISOString());

/** The fields both kinds answer; `webhookIds` and the channel warnings are of the stored row. */
export function baseView(deps: Pick<ApiDeps, "config">, r: JobDb) {
  const { smtp, webhook } = deps.config.jobs;
  const warnings: { code: "channel_unavailable"; channel: "email" | "webhook" }[] = [];
  if (r.recipients.length > 0 && !smtp) warnings.push({ code: "channel_unavailable", channel: "email" });
  if ((r.webhook_ids?.length ?? 0) > 0 && webhook.allowedHosts.length === 0) warnings.push({ code: "channel_unavailable", channel: "webhook" });
  return {
    id: r.id, name: r.name, enabled: r.enabled, disabledReason: r.disabled_reason, dashboardId: r.dashboard_id,
    recipients: r.recipients, webhookIds: r.webhook_ids ?? [], state: r.state, stateSince: r.state_since.toISOString(),
    lastErrorClass: r.last_error_class, nextRunAt: iso(r.next_run_at),
    createdBy: { kind: r.created_by_kind, label: r.created_by_label }, createdAt: r.created_at.toISOString(), updatedAt: r.updated_at.toISOString(), warnings,
  };
}
export { iso };

/**
 * Sets `widgets` on each row: the current document of each distinct dashboard is read once, in one statement of the store (nothing runs against a source).
 * A document that does not read gives `[]` (widget null, cards 0); findDashboard answers its 500 on the job's own routes.
 */
async function withWidgets(deps: Pick<ApiDeps, "pool">, rows: JobDb[]): Promise<JobDb[]> {
  const ids = [...new Map(rows.filter((r) => r.dashboard_version !== null).map((r) => [r.dashboard_id, r.dashboard_version as number])).entries()];
  if (ids.length === 0) return rows;
  const { rows: docs } = await deps.pool.query<{ dashboard_id: string; document: unknown }>(
    "SELECT v.dashboard_id, v.document FROM dashboard_versions v JOIN unnest($1::uuid[], $2::int[]) AS k(id, version) ON v.dashboard_id = k.id AND v.version = k.version",
    [ids.map(([id]) => id), ids.map(([, v]) => v)],
  );
  const widgets = new Map<string, Dashboard["widgets"]>();
  for (const d of docs) {
    try {
      widgets.set(d.dashboard_id, readDocument(d.document).widgets);
    } catch {
      widgets.set(d.dashboard_id, []);
    }
  }
  for (const r of rows) r.widgets = widgets.get(r.dashboard_id) ?? [];
  return rows;
}

/** The widgets of the job's dashboard in its current version (see `withWidgets`). */
export const widgetsOf = (r: JobDb): Dashboard["widgets"] => r.widgets ?? [];

/** The recipients and destinations of a body (the keys given), checked as the spec says; the channels of the result must be at least one. */
export async function readChannels(
  deps: ApiDeps, body: Record<string, unknown>, current: { recipients: string[]; webhookIds: string[] } | undefined, issues: Issue[],
): Promise<{ recipients: string[]; webhookIds: string[]; recipientsGiven: boolean; webhooksGiven: boolean; refusal?: ApiError }> {
  const { smtp, webhook } = deps.config.jobs;
  let recipients = current?.recipients ?? [];
  let webhookIds = current?.webhookIds ?? [];
  let refusal: ApiError | undefined;
  const recipientsGiven = body["recipients"] !== undefined;
  const webhooksGiven = body["webhookIds"] !== undefined;
  if (recipientsGiven) {
    const list = body["recipients"];
    if (!Array.isArray(list)) issues.push({ path: "/recipients", message: "Must be a list of addresses." });
    else {
      const checked = checkRecipients(list as string[], smtp?.allowedDomains ?? []);
      if (checked.ok) recipients = checked.addresses;
      else if (checked.problem.reason === "recipient_not_allowed") refusal = new ApiError(422, "recipient_not_allowed", "The domain of this address is not allowed.", { path: checked.problem.path });
      else issues.push({ path: checked.problem.path, message: checked.problem.reason === "too_many" ? "At most 10 recipients." : checked.problem.reason === "duplicate" ? "Duplicate address." : "Must be an address such as ops@example.test." });
    }
  }
  if (webhooksGiven) {
    const ids = body["webhookIds"];
    if (!Array.isArray(ids) || ids.length > 3) issues.push({ path: "/webhookIds", message: "Must be a list of at most 3 destination ids." });
    else {
      const bad = ids.findIndex((v, i) => !isUuid(v) || ids.indexOf(v) !== i);
      if (bad >= 0) issues.push({ path: `/webhookIds/${bad}`, message: "Must be the distinct id of a destination." });
      else {
        const { rows } = await deps.pool.query<{ id: string }>("SELECT id FROM webhook_destinations WHERE id = ANY($1::uuid[])", [ids]);
        const known = new Set(rows.map((r) => r.id));
        const missing = (ids as string[]).findIndex((v) => !known.has(v));
        if (missing >= 0) issues.push({ path: `/webhookIds/${missing}`, message: "No such destination." });
        else webhookIds = [...(ids as string[])];
      }
    }
  }
  if (issues.length === 0 && !refusal && recipients.length === 0 && webhookIds.length === 0) issues.push({ path: "/recipients", message: "Give at least one recipient or one destination." });
  if (issues.length === 0 && !refusal) {
    if (recipientsGiven && recipients.length > 0 && !smtp) refusal = new ApiError(422, "channel_unavailable", "Email is not available on this server.", { channel: "email" });
    else if (webhooksGiven && webhookIds.length > 0 && webhook.allowedHosts.length === 0) refusal = new ApiError(422, "channel_unavailable", "Webhooks are not available on this server.", { channel: "webhook" });
  }
  return { recipients, webhookIds, recipientsGiven, webhooksGiven, ...(refusal ? { refusal } : {}) };
}

/** The store's own clock, in ms: every time a job is scheduled by is decided by the store, never by this replica. */
export const storeNow = async (db: Pick<pg.Pool, "query">): Promise<number> => Number((await db.query("SELECT (extract(epoch from now()) * 1000)::float8 AS n")).rows[0].n);
const at = (n: string): string => `to_timestamp(${n}::float8 / 1000.0)`;

export type NewJob = {
  kind: JobKind; name: string; dashboardId: string; widgetId: string | null; config: unknown; schedule: unknown; timezone: string; enabled: boolean;
  recipients: string[]; webhookIds: string[]; nextRun: (now: number) => number;
};

/** Stores a job, its destinations and its `job` audit entry in one transaction, unless `JOBS_MAX` is reached. */
export async function createJob(deps: ApiDeps, req: FastifyRequest, j: NewJob): Promise<string> {
  const client = await deps.pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('jobs', 0))");
    const count = Number((await client.query("SELECT count(*) AS n FROM jobs")).rows[0].n);
    if (count >= deps.config.jobs.max) throw new ApiError(409, "jobs_limit", `At most ${deps.config.jobs.max} alerts and reports.`);
    const now = await storeNow(client);
    const id = randomUUID();
    const a = req.actor;
    await client.query(
      `INSERT INTO jobs (id, kind, name, dashboard_id, widget_id, config, schedule, timezone, enabled, disabled_reason, anchor_at, next_run_at, recipients, created_by_id, created_by_kind, created_by_label, created_by_groups, created_by_role)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, ${at("$11")}, ${at("$12")}, $13, $14, $15, $16, $17, $18)`,
      [id, j.kind, j.name, j.dashboardId, j.widgetId, JSON.stringify(j.config), JSON.stringify(j.schedule), j.timezone, j.enabled, j.enabled ? null : "manual", now, j.nextRun(now), j.recipients, a?.id ?? null, a?.kind ?? null, a ? publicLabel(a.label) : null, a?.kind === "user" ? (a.groups ?? []) : [], a?.kind === "user" ? a.role : null],
    );
    for (const w of j.webhookIds) await client.query("INSERT INTO job_webhooks (job_id, destination_id) VALUES ($1, $2)", [id, w]);
    await insertAudit(client, { kind: "job", status: "ok", durationMs: 0, sourceId: null, dashboardId: j.dashboardId, ...(j.widgetId ? { widgetId: j.widgetId } : {}), text: `Created ${j.kind} ${id}`, traceId: req.traceId, actor: a });
    await client.query("COMMIT");
    return id;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export type Change = {
  /** Names of the fields that changed, for the audit text (never a value). */
  fields: string[];
  set: Record<string, unknown>;
  webhookIds?: string[];
  reset: boolean;
  /** Set when the schedule changed or the job was resumed: the next slot from the present moment. */
  nextRun?: (now: number) => number;
};

/**
 * Applies a change under the row lock and, in the same transaction, empties the lease: a fire that is running was started from the old row, so its commit (fenced on
 * `lease_owner`) is refused and cannot write the old `next_run_at` or state over the change; the slot, still due, is worked again from the start by the next tick.
 */
export async function updateJob(deps: ApiDeps, req: FastifyRequest, r: JobDb, c: Change): Promise<void> {
  const client = await deps.pool.connect();
  try {
    await client.query("BEGIN");
    const locked = await client.query("SELECT 1 FROM jobs WHERE id = $1 FOR UPDATE", [r.id]);
    if (locked.rowCount === 0) throw new ApiError(404, `${r.kind}_not_found`, `No such ${r.kind}.`);
    const now = await storeNow(client);
    const sets: string[] = ["lease_owner = NULL", "lease_until = NULL", "updated_at = clock_timestamp()"];
    const args: unknown[] = [r.id];
    const push = (col: string, v: unknown, cast = ""): void => {
      args.push(v);
      sets.push(`${col} = $${args.length}${cast}`);
    };
    for (const [col, v] of Object.entries(c.set)) push(col, col === "config" || col === "schedule" ? JSON.stringify(v) : v, col === "config" || col === "schedule" ? "::jsonb" : "");
    if (c.nextRun) {
      args.push(c.nextRun(now));
      sets.push(`next_run_at = ${at(`$${args.length}`)}`);
    }
    // admin takeover (design 8): the creator, its groups and role are replaced by the admin's; no other PATCH writes them
    const a = req.actor;
    const takeover = a?.role === "admin";
    if (a && takeover) {
      push("created_by_id", a.id);
      push("created_by_kind", a.kind);
      push("created_by_label", publicLabel(a.label));
      push("created_by_groups", a.kind === "user" ? (a.groups ?? []) : []);
      push("created_by_role", a.kind === "user" ? a.role : null);
    }
    if (c.reset) sets.push("state = 'ok'", "state_since = now()", "streak = 0", "failures = 0", "notified_trigger = false");
    await client.query(`UPDATE jobs SET ${sets.join(", ")} WHERE id = $1`, args);
    if (c.webhookIds) {
      await client.query("DELETE FROM job_webhooks WHERE job_id = $1", [r.id]);
      for (const w of c.webhookIds) await client.query("INSERT INTO job_webhooks (job_id, destination_id) VALUES ($1, $2)", [r.id, w]);
    }
    await insertAudit(client, {
      kind: "job", status: "ok", durationMs: 0, sourceId: null, dashboardId: r.dashboard_id, ...(r.widget_id ? { widgetId: r.widget_id } : {}),
      text: `Updated ${r.kind} ${r.id}: ${(takeover ? [...c.fields, "creator"] : c.fields).join(", ")}${c.reset ? "; state reset" : ""}`, traceId: req.traceId, actor: req.actor,
    });
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteJob(deps: ApiDeps, req: FastifyRequest, r: JobDb): Promise<void> {
  const client = await deps.pool.connect();
  try {
    await client.query("BEGIN");
    const gone = await client.query("DELETE FROM jobs WHERE id = $1", [r.id]);
    if (gone.rowCount === 0) throw new ApiError(404, `${r.kind}_not_found`, `No such ${r.kind}.`);
    await insertAudit(client, { kind: "job", status: "ok", durationMs: 0, sourceId: null, dashboardId: r.dashboard_id, text: `Deleted ${r.kind} ${r.id}`, traceId: req.traceId, actor: req.actor });
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/** A page of jobs of one kind, newest first, with the filters of the spec (a bad value is `400` at its name). */
export async function listJobs(deps: ApiDeps, actor: Principal | null, kind: JobKind, query: unknown, states: readonly string[]): Promise<{ rows: JobDb[]; next: number | null }> {
  const q = isRecord(query) ? query : {};
  const page = pageOf(query, 50);
  const where = ["j.kind = $1"];
  const args: unknown[] = [kind];
  const bad = (path: string, message: string) => invalid([{ path, message }]);
  if (q["dashboardId"] !== undefined) {
    if (!isUuid(q["dashboardId"])) throw bad("/dashboardId", "Must be a dashboard id.");
    args.push(q["dashboardId"]);
    where.push(`j.dashboard_id = $${args.length}`);
  }
  if (q["state"] !== undefined) {
    if (typeof q["state"] !== "string" || !states.includes(q["state"])) throw bad("/state", `Must be ${states.join(" or ")}.`);
    args.push(q["state"]);
    where.push(`j.state = $${args.length}`);
  }
  if (q["enabled"] !== undefined) {
    if (q["enabled"] !== "true" && q["enabled"] !== "false") throw bad("/enabled", "Must be true or false.");
    args.push(q["enabled"] === "true");
    where.push(`j.enabled = $${args.length}`);
  }
  // the visibility predicate sits in the WHERE, before ORDER BY ... LIMIT/OFFSET, so `next` and the page fill count visible rows only
  const vis = actor === null ? { sql: "FALSE", params: [] } : visibleJobs(actor, "j", args.length + 1);
  args.push(...vis.params);
  where.push(vis.sql);
  args.push(page.limit + 1, page.offset);
  const { rows } = await deps.pool.query<JobDb>(`${SELECT} WHERE ${where.join(" AND ")} ORDER BY j.created_at DESC, j.id LIMIT $${args.length - 1} OFFSET $${args.length}`, args);
  return pageRows(await withWidgets(deps, rows), page);
}

type RunDb = { id: string; scheduled_for: Date; started_at: Date; finished_at: Date | null; trigger: string; status: string; attempts: number; error_class: string | null; dashboard_version: number | null; outcome: Record<string, unknown> | null; trace_id: string | null };

/** The runs of a job, newest first, each with its deliveries; `extra` adds what is of its kind (the value of an alert, the lines of a report). */
export async function listRuns(deps: ApiDeps, req: FastifyRequest, kind: JobKind, id: string, query: unknown, extra: (outcome: Record<string, unknown>) => Record<string, unknown>) {
  await findJobFor(deps, req, kind, id);
  const page = pageOf(query, 50);
  const { rows: all } = await deps.pool.query<RunDb>("SELECT * FROM job_runs WHERE job_id = $1 ORDER BY scheduled_for DESC, started_at DESC, id LIMIT $2 OFFSET $3", [id, page.limit + 1, page.offset]);
  const { rows, next } = pageRows(all, page);
  const { rows: ds } = await deps.pool.query<{ run_id: string; id: string; channel: string; target: string; event: string; status: string; attempts: number; error_class: string | null; http_status: number | null; sent_at: Date | null }>(
    "SELECT * FROM deliveries WHERE run_id = ANY($1::uuid[]) ORDER BY created_at, id", [rows.map((r) => r.id)],
  );
  return {
    next,
    runs: rows.map((r) => ({
      id: r.id, scheduledFor: r.scheduled_for.toISOString(), startedAt: r.started_at.toISOString(), finishedAt: iso(r.finished_at), trigger: r.trigger, status: r.status,
      attempts: r.attempts, errorClass: r.error_class, dashboardVersion: r.dashboard_version, traceId: r.trace_id, ...extra(r.outcome ?? {}),
      // a webhook delivery names its destination; an email delivery names nothing (no address, no hash)
      deliveries: ds.filter((d) => d.run_id === r.id).map((d) => ({ id: d.id, channel: d.channel, target: d.channel === "webhook" ? d.target : null, event: d.event, status: d.status, attempts: d.attempts, errorClass: d.error_class, httpStatus: d.http_status, sentAt: iso(d.sent_at) })),
    })),
  };
}

/** A manual run is a record in the history (`trigger` manual, keyed by its start time) and nothing else: no state, no counter, no delivery. */
export async function recordManualRun(deps: ApiDeps, job: JobDb, run: { status: string; errorClass?: string | undefined; dashboardVersion?: number | undefined; outcome: Record<string, unknown>; traceId: string }): Promise<void> {
  await deps.pool.query(
    `INSERT INTO job_runs (job_id, scheduled_for, trigger, status, attempts, error_class, dashboard_version, outcome, trace_id, started_at, finished_at)
     VALUES ($1, clock_timestamp(), 'manual', $2, 1, $3, $4, $5, $6, clock_timestamp(), clock_timestamp())`,
    [job.id, run.status, run.errorClass ?? null, run.dashboardVersion ?? null, JSON.stringify(run.outcome), run.traceId],
  );
  await pruneRuns(deps.pool, job.id);
}

/** A test send: the notice (marked `test`) to every channel of the job once, with no retry, with an audit entry per channel. */
export async function sendTest(deps: ApiDeps, req: FastifyRequest, job: JobDb, notice: Notice): Promise<{ channel: "email" | "webhook"; target: string | null; status: "sent" | "failed" | "blocked"; class: string }[]> {
  const send = { api: deps, jobs: deps.config.jobs, ...(deps.config.publicUrl ? { publicUrl: deps.config.publicUrl } : {}), ...(deps.senders ? { senders: deps.senders } : {}) };
  const n = buildNotice({ ...notice, test: true });
  const at = new Date();
  const results: { channel: "email" | "webhook"; target: string | null; a: Attempt }[] = [];
  for (const to of job.recipients) results.push({ channel: "email", target: null, a: await sendEmailNotice(send, { to, target: emailTarget(to), notice: n, id: randomUUID(), at }) });
  for (const destId of job.webhook_ids ?? []) {
    const id = randomUUID();
    results.push({ channel: "webhook", target: destId, a: await sendWebhookTo(send, { destId, id, body: renderJson(n, { id, createdAt: at, ...(deps.config.publicUrl ? { publicUrl: deps.config.publicUrl } : {}) }) }) });
  }
  const out = [];
  for (const { channel, target, a } of results) {
    const status = a.type === "sent" ? "sent" : a.type === "failed" && a.status !== "blocked" ? "failed" : "blocked";
    const cls = a.type === "sent" ? (channel === "email" ? "sent" : "2xx") : a.class;
    await audit(deps, { kind: "notify", status: status === "sent" ? "ok" : status, durationMs: 0, sourceId: null, dashboardId: job.dashboard_id, ...(job.widget_id ? { widgetId: job.widget_id } : {}), text: `${channel} test: ${cls}, attempt 1`, traceId: req.traceId, actor: req.actor });
    out.push({ channel, target, status: status as "sent" | "failed" | "blocked", class: cls });
  }
  return out;
}

// the catalog's SAFE_TEXT rule: no control character, line or paragraph separator, zero-width or bidirectional control
// eslint-disable-next-line no-control-regex -- rejecting control characters is the point
const SAFE = new RegExp("^[^\\u0000-\\u001F\\u007F\\u2028\\u2029\\u200B-\\u200D\\uFEFF\\u202A-\\u202E\\u2066-\\u2069]*$");
export const readName = (v: unknown, issues: Issue[]): string => {
  if (typeof v !== "string" || v.length < 1 || v.length > 80 || !SAFE.test(v)) {
    issues.push({ path: "/name", message: "Must be 1 to 80 characters without control characters." });
    return "";
  }
  return v;
};
export const readEnabled = (v: unknown, issues: Issue[]): boolean => {
  if (typeof v !== "boolean") issues.push({ path: "/enabled", message: "Must be true or false." });
  return v === true;
};

/** Run now and test send are cancelled when the caller goes away. */
export const abortOnClose = (req: FastifyRequest): AbortSignal => {
  const ac = new AbortController();
  req.raw.once("close", () => ac.abort());
  return ac.signal;
};

export const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
