import type pg from "pg";
import type { VersionActor } from "./store.js";

/** Messages kept per dashboard; the model sees the last `promptLimits.historyTurns` of them. */
export const MAX_MESSAGES = 500;

export type Row = {
  id: string;
  role: "user" | "assistant";
  text: string;
  outcome: string | null;
  widget_id: string | null;
  version: number | null;
  base_version: number | null;
  detail: unknown;
  actor_id: string | null;
  actor_label: string | null;
  at: Date;
  /** The order of the conversation (`bigint`, as text). */
  seq: string;
};

/** A message as the panel draws it. No actor id leaves the server: `you` and the label, as for `choices`. */
export const view = (r: Row, me: string | undefined, widget?: { title: string; type: string }) => ({
  id: r.id,
  role: r.role,
  text: r.text,
  at: r.at.toISOString(),
  ...(r.widget_id !== null && { widgetId: r.widget_id }),
  ...(widget && { widget }),
  ...(r.outcome !== null && { outcome: r.outcome }),
  ...(r.version !== null && { version: r.version }),
  ...(r.detail !== null && { detail: r.detail }),
  ...(r.role === "user" && r.actor_id !== null && { actor: { you: r.actor_id === me, label: r.actor_label ?? "" } }),
});

export const COLUMNS = "id, role, text, outcome, widget_id, version, base_version, detail, actor_id, actor_label, at, seq";

export type Pending = { role: "user" | "assistant"; text: string; outcome?: string; widgetId?: string; version?: number; baseVersion?: number; detail?: unknown; actor?: VersionActor };

/** Appends messages and drops the oldest ones beyond the cap, in the transaction of `c`. Returns the stored rows. */
export async function append(c: pg.PoolClient, dashboardId: string, messages: Pending[]): Promise<Row[]> {
  const out: Row[] = [];
  // one writer per dashboard at a time: concurrent turns would otherwise each trim against a snapshot that lacks the others' rows
  await c.query("SELECT id FROM dashboards WHERE id = $1 FOR UPDATE", [dashboardId]);
  for (const m of messages) {
    const r = await c.query<Row>(
      `INSERT INTO dashboard_messages (dashboard_id, role, text, outcome, widget_id, version, base_version, detail, actor_id, actor_kind, actor_label)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING ${COLUMNS}`,
      [dashboardId, m.role, m.text, m.outcome ?? null, m.widgetId ?? null, m.version ?? null, m.baseVersion ?? null, m.detail === undefined ? null : JSON.stringify(m.detail), m.actor?.id ?? null, m.actor?.kind ?? null, m.actor?.label ?? null],
    );
    out.push(r.rows[0]!);
  }
  await c.query(
    `DELETE FROM dashboard_messages WHERE id IN (
       SELECT id FROM (SELECT id, row_number() OVER (ORDER BY seq DESC) rn FROM dashboard_messages WHERE dashboard_id = $1) t WHERE rn > ${MAX_MESSAGES})`,
    [dashboardId],
  );
  return out;
}

