import pg from "pg";
import { DATABASE_URL, resetDatabase, spawnCli, withClient } from "./helpers.js";

/** A migrated store with one source and one dashboard, and a way to add jobs due `dueSecondsAgo` seconds ago (negative: in the future). */
export async function freshStore(): Promise<{ dashboardId: string }> {
  await resetDatabase();
  if ((await spawnCli(["migrate"], { DATABASE_URL }).exit) !== 0) throw new Error("migrate failed");
  return withClient(async (c) => {
    const s = await c.query("INSERT INTO sources (key, name, type) VALUES ('s', 's', 'csv') RETURNING id");
    const d = await c.query("INSERT INTO dashboards (source_id, title, current_version) VALUES ($1, 't', 1) RETURNING id", [s.rows[0].id]);
    return { dashboardId: d.rows[0].id as string };
  });
}

export type NewJob = {
  kind?: "alert" | "report";
  dueSecondsAgo?: number;
  schedule?: unknown;
  timezone?: string;
  createdBy?: { id: string; kind: string };
  anchorSecondsAgo?: number;
  enabled?: boolean;
};

export const addJob = (dashboardId: string, j: NewJob = {}): Promise<string> =>
  withClient(async (c) => {
    const kind = j.kind ?? "alert";
    const r = await c.query(
      `INSERT INTO jobs (kind, name, dashboard_id, widget_id, schedule, timezone, enabled, anchor_at, next_run_at, created_by_id, created_by_kind)
       VALUES ($1, 'j', $2, 'w', $3, $4, $5, now() - ($6::float8 * interval '1 second'), now() - ($7::float8 * interval '1 second'), $8, $9) RETURNING id`,
      [kind, dashboardId, JSON.stringify(j.schedule ?? (kind === "alert" ? { everyMinutes: 5 } : { frequency: "daily", time: "08:00" })), j.timezone ?? "UTC", j.enabled ?? true,
       j.anchorSecondsAgo ?? 86_400, j.dueSecondsAgo ?? 1, j.createdBy?.id ?? null, j.createdBy?.kind ?? null],
    );
    return r.rows[0].id as string;
  });

export const jobRow = (id: string) => withClient(async (c) => (await c.query("SELECT * FROM jobs WHERE id = $1", [id])).rows[0]);
export const count = (table: string) => withClient(async (c) => Number((await c.query(`SELECT count(*) FROM ${table}`)).rows[0].count));
export const dbNowMs = () => withClient(async (c) => Number((await c.query("SELECT (extract(epoch from now()) * 1000)::float8 AS n")).rows[0].n));
export const newPool = () => new pg.Pool({ connectionString: DATABASE_URL, max: 4 });
