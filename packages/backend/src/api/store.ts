import { randomUUID } from "node:crypto";
import type pg from "pg";
import { migrateDashboard, validateDashboard, type Dashboard } from "@paneloom/catalog";
import { ApiError, isUuid } from "./util.js";
import type { SettingsRow, SourceRow } from "./context.js";

type Db = pg.Pool | pg.PoolClient;

/** `capabilities` is `{ estimate: false }` when the cost guard is on and the adapter of the source cannot estimate; otherwise `undefined` and the key is absent. */
export const sourceView = (r: SourceRow, capabilities?: { estimate: false }) => ({
  id: r.id,
  key: r.key,
  name: r.name,
  type: r.type,
  currency: r.currency,
  createdAt: r.created_at.toISOString(),
  ...(r.type === "postgres" || r.type === "mysql" ? { hasCaCertificate: r.ca_ciphertext !== null } : {}),
  ...(r.type === "mysql" && r.flavor ? { flavor: r.flavor } : {}),
  ...(capabilities ? { capabilities } : {}),
  ...(r.type === "csv" && r.dataset ? { dataset: r.dataset } : {}),
  // found when the source was connected and stored with it, so the list shows it after a reload
  ...(r.role_warnings && r.role_warnings.length > 0 ? { warnings: r.role_warnings } : {}),
});

export async function findSource(db: Db, id: string): Promise<SourceRow> {
  if (!isUuid(id)) throw new ApiError(404, "source_not_found", "No such source.");
  const { rows } = await db.query<SourceRow>("SELECT * FROM sources WHERE id = $1", [id]);
  if (!rows[0]) throw new ApiError(404, "source_not_found", "No such source.");
  return rows[0];
}

export async function getSettings(db: Db): Promise<SettingsRow> {
  const { rows } = await db.query<{ include_samples: boolean; redact_columns: string[]; category_values: boolean }>(
    "SELECT include_samples, redact_columns, category_values FROM settings WHERE id = 1",
  );
  return { includeSamples: rows[0]?.include_samples ?? false, redactColumns: rows[0]?.redact_columns ?? [], categoryValues: rows[0]?.category_values ?? true };
}

export type DashboardRow = {
  id: string;
  source_id: string;
  title: string;
  current_version: number;
  updated_at: Date;
  document: Dashboard;
};

/**
 * A stored document at the current dashboard version. Older versions are migrated here, when read; the stored row is never
 * rewritten. A document that does not migrate to a valid dashboard is `migration_failed`.
 */
export function readDocument(stored: unknown): Dashboard {
  const m = migrateDashboard(stored);
  const v = m.ok ? validateDashboard(m.value) : undefined;
  if (!v?.ok) throw new ApiError(500, "migration_failed", "A stored version of this dashboard could not be read.");
  return v.value;
}

export async function findDashboard(db: Db, id: string): Promise<DashboardRow> {
  if (!isUuid(id)) throw new ApiError(404, "dashboard_not_found", "No such dashboard.");
  const { rows } = await db.query<DashboardRow>(
    `SELECT d.id, d.source_id, d.title, d.current_version, d.updated_at, v.document
       FROM dashboards d JOIN dashboard_versions v ON v.dashboard_id = d.id AND v.version = d.current_version
      WHERE d.id = $1`,
    [id],
  );
  if (!rows[0]) throw new ApiError(404, "dashboard_not_found", "No such dashboard.");
  return { ...rows[0], document: readDocument(rows[0].document) };
}

/** Whether any version of the dashboard, the current or an earlier one, has held a widget: from then on its source cannot change (a revert restores an old document without checking it against the source). */
export async function hasHeldWidget(db: Db, id: string): Promise<boolean> {
  const { rowCount } = await db.query(
    "SELECT 1 FROM dashboard_versions WHERE dashboard_id = $1 AND jsonb_typeof(document->'widgets') = 'array' AND jsonb_array_length(document->'widgets') > 0 LIMIT 1",
    [id],
  );
  return (rowCount ?? 0) > 0;
}

export const dashboardView = (r: DashboardRow) => ({
  id: r.id,
  sourceId: r.source_id,
  title: r.title,
  version: r.current_version,
  updatedAt: r.updated_at.toISOString(),
  dashboard: r.document,
});

/** The widgets of a dashboard as the Dashboards page draws them: position, size and component, no title, query or data. */
export function layoutSummary(doc: Dashboard): { layout: { x: number; y: number; w: number; h: number; type: string }[]; widgetCount: number } {
  return { layout: doc.widgets.map((w) => ({ x: w.layout.col, y: w.layout.row, w: w.layout.w, h: w.layout.h, type: w.component })), widgetCount: doc.widgets.length };
}

/** What was typed to make a version; only a generation and an AI edit have it. */
export type VersionRequest = { request: string; widgetId?: string };

/** Who made a version (`Actor` of the auth layer, without its role and session). */
export type VersionActor = { id: string; kind: string; label: string };

/** What a person changed in a manual version (the `change` column); validated by `readChange`. */
export type VersionChange = { widgetId: string; action: "edit" | "pin" | "unpin" | "undo"; field?: string; value?: string };

/** Stores a new dashboard at version 1. */
export async function insertDashboard(
  pool: pg.Pool,
  sourceId: string,
  doc: Dashboard,
  reason: "create" | "generate",
  made?: VersionRequest,
  actor?: VersionActor,
): Promise<DashboardRow> {
  const id = randomUUID();
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("INSERT INTO dashboards (id, source_id, title, current_version) VALUES ($1, $2, $3, 1)", [id, sourceId, doc.title]);
    await c.query(
      "INSERT INTO dashboard_versions (dashboard_id, version, reason, document, request, widget_id, actor_id, actor_kind, actor_label) VALUES ($1, 1, $2, $3, $4, $5, $6, $7, $8)",
      [id, reason, JSON.stringify(doc), made?.request ?? null, made?.widgetId ?? null, actor?.id ?? null, actor?.kind ?? null, actor?.label ?? null],
    );
    await c.query("COMMIT");
  } catch (err) {
    await c.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    c.release();
  }
  return findDashboard(pool, id);
}

/** Versions kept per dashboard; older ones are deleted when a new one is written. */
export const VERSIONS_KEPT = 500;

/** Adds a version if the current one is still `base`; false when it is not. */
export async function addVersion(
  pool: pg.Pool,
  id: string,
  base: number,
  doc: unknown,
  reason: "save" | "edit" | "revert",
  title: string,
  made?: VersionRequest,
  change?: VersionChange,
  actor?: VersionActor,
  /** Runs in the same transaction, after the version is written (the chat turn stores its messages with it). */
  inTx?: (c: pg.PoolClient) => Promise<void>,
): Promise<boolean> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const r = await c.query(
      "UPDATE dashboards SET current_version = current_version + 1, title = $3, updated_at = now() WHERE id = $1 AND current_version = $2",
      [id, base, title],
    );
    if (r.rowCount !== 1) {
      await c.query("ROLLBACK");
      return false;
    }
    await c.query(
      "INSERT INTO dashboard_versions (dashboard_id, version, reason, document, request, widget_id, change, actor_id, actor_kind, actor_label) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
      [
        id,
        base + 1,
        reason,
        JSON.stringify(doc),
        made?.request ?? null,
        made?.widgetId ?? null,
        change === undefined ? null : JSON.stringify(change),
        actor?.id ?? null,
        actor?.kind ?? null,
        actor?.label ?? null,
      ],
    );
    // Audit L12: a dashboard keeps its newest VERSIONS_KEPT versions, so the history cannot grow without limit
    await c.query("DELETE FROM dashboard_versions WHERE dashboard_id = $1 AND version <= $2", [id, base + 1 - VERSIONS_KEPT]);
    await inTx?.(c);
    await c.query("COMMIT");
    return true;
  } catch (err) {
    await c.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    c.release();
  }
}
