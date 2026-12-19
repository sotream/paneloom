import { randomUUID } from "node:crypto";
import type pg from "pg";
import type { FireResult, JobKind, JobLeaseStore, JobRow } from "./lease-types.js";
import { creatorLevel, meets, type Grant } from "../api/grants.js";
import { pruneRuns } from "./runs.js";

/** A random id of this process, written to `jobs.lease_owner`. */
export const newReplicaId = (): string => randomUUID();

const ms = (col: string): string => `(extract(epoch from ${col}) * 1000)::float8`;
const at = (n: string): string => `to_timestamp(${n}::float8 / 1000.0)`;

type Row = {
  id: string; kind: JobKind; name: string; dashboard_id: string; widget_id: string | null; config: unknown; schedule: unknown; timezone: string;
  anchor_ms: number; next_ms: number; recipients: string[]; state: "ok" | "triggered" | "error"; streak: number; failures: number; notified_trigger: boolean;
  trigger_ms: number | null; notice_ms: number | null; created_by_id: string | null; created_by_kind: string | null;
  takeover: boolean; revoked: boolean; now_ms: number;
};

const rowOf = (r: Row): JobRow => ({
  id: r.id, kind: r.kind, name: r.name, dashboardId: r.dashboard_id, widgetId: r.widget_id, config: r.config, schedule: r.schedule, timezone: r.timezone,
  anchorAt: Math.round(r.anchor_ms), nextRunAt: Math.round(r.next_ms), recipients: r.recipients,
  alertState: {
    state: r.state, streak: r.streak, failures: r.failures, notifiedTrigger: r.notified_trigger,
    lastTriggerAt: r.trigger_ms === null ? null : Math.round(r.trigger_ms), lastNoticeAt: r.notice_ms === null ? null : Math.round(r.notice_ms),
  },
  createdBy: { id: r.created_by_id, kind: r.created_by_kind },
});

type Facts = {
  id: string; created_by_id: string | null; created_by_kind: string | null; person_role: string | null; person_groups: string[] | null; token_role: string | null;
  access: "open" | "restricted"; owner_id: string | null; owner_kind: string | null; grants: Grant[];
};

/**
 * The ids among `ids` whose creator no longer holds `edit` on the job's dashboard, open or restricted (security-before-public): the live level is the lower of the role
 * ceiling (static: admin; token: its current `api_tokens.role`; person: `people.role` and `people.groups` as of the last sign-in, no row or NULL: below editor)
 * and the access level. The one function of the claim, the recheck inside a slot and Test. A grant changed between this check and the fire is not rechecked.
 * `asRestricted` asks what would happen after the dashboard is restricted (`jobsAtRisk`).
 */
export async function creatorsLost(pool: pg.Pool | pg.PoolClient, ids: string[], asRestricted = false): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { rows } = await pool.query<Facts>(
    `SELECT j.id, j.created_by_id, j.created_by_kind, p.role AS person_role, p.groups AS person_groups, d.access, d.owner_id, d.owner_kind,
            (SELECT t.role FROM api_tokens t WHERE j.created_by_kind = 'token' AND t.id::text = j.created_by_id AND t.revoked_at IS NULL AND (t.expires_at IS NULL OR t.expires_at > now())) AS token_role,
            COALESCE((SELECT json_agg(json_build_object('kind', g.principal_kind, 'id', g.principal_id, 'level', g.level)) FROM dashboard_grants g WHERE g.dashboard_id = d.id), '[]'::json) AS grants
       FROM jobs j JOIN dashboards d ON d.id = j.dashboard_id
       LEFT JOIN people p ON j.created_by_kind = 'user' AND p.id = j.created_by_id
      WHERE j.id = ANY($1::uuid[])`,
    [ids],
  );
  return new Set(rows.filter((f) => {
    const role = f.created_by_kind === "token" ? f.token_role : f.person_role;
    return !meets(creatorLevel({ id: f.created_by_id, kind: f.created_by_kind, role, groups: f.person_groups ?? [] }, { access: asRestricted ? "restricted" : f.access, ownerId: f.owner_id, ownerKind: f.owner_kind, grants: f.grants }), "edit");
  }).map((f) => f.id));
}

/** Per dashboard, how many of its jobs would fail the claim's live-level rule if it were restricted now (design 18: the body of `409 dashboards_open`). */
export async function jobsAtRisk(db: pg.Pool | pg.PoolClient, dashboardIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (dashboardIds.length === 0) return out;
  const { rows } = await db.query<{ id: string; dashboard_id: string }>("SELECT id, dashboard_id FROM jobs WHERE dashboard_id = ANY($1::uuid[])", [dashboardIds]);
  const lost = await creatorsLost(db, rows.map((r) => r.id), true);
  for (const r of rows) if (lost.has(r.id)) out.set(r.dashboard_id, (out.get(r.dashboard_id) ?? 0) + 1);
  return out;
}

/**
 * The lease of spec job-scheduler on the `jobs` table. Every comparison with `next_run_at` and `lease_until` runs in SQL against the store's
 * `now()`; this file never reads a local clock. `leaseMs` is `QUERY_TIMEOUT` plus 60 s.
 */
export function createLeaseStore(pool: pg.Pool, leaseMs: number): JobLeaseStore {
  return {
    async claim(replicaId, limit, kinds) {
      if (limit <= 0 || kinds.length === 0) return [];
      const { rows } = await pool.query<Row>(
        `WITH due AS (
           SELECT id, lease_owner AS prev_owner FROM jobs
            WHERE enabled AND next_run_at <= now() AND (lease_until IS NULL OR lease_until <= now()) AND kind = ANY($3)
            ORDER BY next_run_at LIMIT $2 FOR UPDATE SKIP LOCKED
         )
         UPDATE jobs j SET lease_owner = $1, lease_until = now() + ($4::float8 * interval '1 millisecond')
           FROM due WHERE j.id = due.id
         RETURNING j.id, j.kind, j.name, j.dashboard_id, j.widget_id, j.config, j.schedule, j.timezone, j.recipients, j.state, j.streak, j.failures,
                   j.notified_trigger, j.created_by_id, j.created_by_kind,
                   ${ms("j.anchor_at")} AS anchor_ms, ${ms("j.next_run_at")} AS next_ms, ${ms("j.last_trigger_at")} AS trigger_ms, ${ms("j.last_notice_at")} AS notice_ms,
                   due.prev_owner IS NOT NULL AS takeover,
                   COALESCE(j.created_by_kind = 'token' AND NOT EXISTS (
                      SELECT 1 FROM api_tokens t WHERE t.id::text = j.created_by_id AND t.revoked_at IS NULL AND (t.expires_at IS NULL OR t.expires_at > now())
                   ), false) AS revoked,
                   ${ms("now()")} AS now_ms`,
        [replicaId, limit, kinds, leaseMs],
      );
      const lost = await creatorsLost(pool, rows.map((r) => r.id));
      return rows.map((r) => ({ id: r.id, kind: r.kind, slot: Math.round(r.next_ms), now: Math.round(r.now_ms), leaseOwner: replicaId, row: rowOf(r), takeover: r.takeover, creatorRevoked: r.revoked, creatorLost: lost.has(r.id) }));
    },

    async recheck(job) {
      const { rows } = await pool.query<{ revoked: boolean }>(
        `SELECT COALESCE(created_by_kind = 'token' AND NOT EXISTS (
            SELECT 1 FROM api_tokens t WHERE t.id::text = created_by_id AND t.revoked_at IS NULL AND (t.expires_at IS NULL OR t.expires_at > now())
         ), false) AS revoked FROM jobs WHERE id = $1`,
        [job.id],
      );
      if (rows[0]?.revoked) return "creator_token_revoked";
      return (await creatorsLost(pool, [job.id])).has(job.id) ? "access_lost" : null;
    },

    async lag(kinds) {
      if (kinds.length === 0) return 0;
      const { rows } = await pool.query<{ lag: number }>(
        `SELECT COALESCE(max(${ms("now()")} - ${ms("next_run_at")}), 0)::float8 AS lag FROM jobs
          WHERE enabled AND next_run_at <= now() AND (lease_until IS NULL OR lease_until <= now()) AND kind = ANY($1)`,
        [kinds],
      );
      return Math.max(0, rows[0]?.lag ?? 0);
    },

    async extend(job) {
      const r = await pool.query("UPDATE jobs SET lease_until = now() + ($3::float8 * interval '1 millisecond') WHERE id = $1 AND lease_owner = $2", [job.id, job.leaseOwner, leaseMs]);
      return r.rowCount === 1;
    },

    async commit(job, result: FireResult) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        // the fence: nothing is written unless the lease is still this replica's
        const a = result.alert;
        const sets = ["next_run_at = " + at("$3"), "lease_owner = NULL", "lease_until = NULL", "last_error_class = $4", "updated_at = clock_timestamp()"];
        const args: unknown[] = [job.id, job.leaseOwner, result.nextRunAt, result.run.errorClass ?? null];
        if (result.run.status !== "skipped") sets.push("last_checked_at = now()");
        if (a) {
          const n = args.length;
          sets.push(
            `state_since = CASE WHEN state <> $${n + 1} THEN now() ELSE state_since END`, `state = $${n + 1}`, `streak = $${n + 2}`, `failures = $${n + 3}`,
            `notified_trigger = $${n + 4}`, `last_trigger_at = ${at(`$${n + 5}`)}`, `last_notice_at = ${at(`$${n + 6}`)}`,
          );
          args.push(a.state.state, a.state.streak, a.state.failures, a.state.notifiedTrigger, a.state.lastTriggerAt, a.state.lastNoticeAt);
          if (a.lastValue !== undefined) {
            sets.push(`last_value = $${args.length + 1}`);
            args.push(a.lastValue);
          }
        }
        const fenced = await client.query(`UPDATE jobs SET ${sets.join(", ")} WHERE id = $1 AND lease_owner = $2`, args);
        if (fenced.rowCount !== 1) {
          await client.query("ROLLBACK");
          return false;
        }
        const run = result.run;
        const outcome = { ...(run.misfire ? { folded: run.misfire.folded, ...(run.misfire.reason ? { reason: run.misfire.reason } : {}) } : {}), ...run.outcome };
        const ins = await client.query<{ id: string }>(
          `INSERT INTO job_runs (job_id, scheduled_for, trigger, status, attempts, error_class, dashboard_version, outcome, trace_id, started_at, finished_at)
           VALUES ($1, ${at("$2")}, 'scheduled', $3, $4, $5, $6, $7, $8, ${at("$9")}, now()) RETURNING id`,
          [job.id, run.scheduledFor, run.status, run.attempts, run.errorClass ?? null, run.dashboardVersion ?? null, Object.keys(outcome).length > 0 ? JSON.stringify(outcome) : null, run.traceId ?? null, job.now],
        );
        for (const d of result.deliveries ?? []) {
          await client.query("INSERT INTO deliveries (run_id, job_id, channel, target, event) VALUES ($1, $2, $3, $4, $5)", [ins.rows[0]!.id, job.id, d.channel, d.target, d.event]);
        }
        await pruneRuns(client, job.id);
        await client.query("COMMIT");
        return true;
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    },

    async release(job) {
      await pool.query("UPDATE jobs SET lease_until = now(), lease_owner = NULL WHERE id = $1 AND lease_owner = $2", [job.id, job.leaseOwner]);
    },

    async pause(job, reason) {
      const r = await pool.query(
        "UPDATE jobs SET enabled = false, disabled_reason = $3, lease_until = NULL, lease_owner = NULL, updated_at = clock_timestamp() WHERE id = $1 AND lease_owner = $2",
        [job.id, job.leaseOwner, reason],
      );
      return r.rowCount === 1;
    },
  };
}
