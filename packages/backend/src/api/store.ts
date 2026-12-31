import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type pg from "pg";
import { migrateDashboard, validateDashboard, type Dashboard } from "@paneloom/catalog";
import { ApiError, isUuid } from "./util.js";
import type { SettingsRow, SourceRow } from "./context.js";
import { authorize, levelOf, meets, visibleDashboards, visibleSources, type Authorized, type DashboardLevel, type Grant, type Principal, type Runnable, type SourceLevel } from "./grants.js";

type Db = pg.Pool | pg.PoolClient;

/** `capabilities` is `{ estimate: false }` when the cost guard is on and the adapter of the source cannot estimate; otherwise `undefined` and the key is absent. */
export const sourceView = (r: SourceRow, capabilities?: { estimate: false }) => ({
  id: r.id,
  key: r.key,
  name: r.name,
  type: r.type,
  currency: r.currency,
  createdAt: r.created_at.toISOString(),
  ...(r.replaced_at ? { replacedAt: r.replaced_at.toISOString() } : {}),
  ...(r.type === "postgres" || r.type === "mysql" ? { hasCaCertificate: r.ca_ciphertext !== null } : {}),
  ...((r.type === "postgres" || r.type === "mysql") && typeof r.table_count === "number" ? { tableCount: r.table_count } : {}),
  ...(r.type === "mysql" && r.flavor ? { flavor: r.flavor } : {}),
  ...(capabilities ? { capabilities } : {}),
  ...(r.type === "csv" && r.dataset ? { dataset: r.dataset } : {}),
  // found when the source was connected and stored with it, so the list shows it after a reload
  ...(r.role_warnings && r.role_warnings.length > 0 ? { warnings: r.role_warnings } : {}),
});

const NO_SOURCE = () => new ApiError(404, "source_not_found", "No such source.");

/**
 * The source of `id` if the actor may use it: one statement filters and looks up, so a hidden source and an unknown id take the same path and
 * answer the same `404`. `need` is required (design 6); a source has the one level `use`, so no level is `404` and there is no `403` to give.
 */
export async function findSource(db: Db, id: string, by: { actor: Principal | null; need: SourceLevel }): Promise<Authorized<SourceRow>> {
  if (!isUuid(id) || by.actor === null) throw NO_SOURCE();
  const v = visibleSources(by.actor, "s", 2);
  const { rows } = await db.query<SourceRow>(`SELECT s.* FROM sources s WHERE s.id = $1 AND ${v.sql}`, [id, ...v.params]);
  if (!rows[0]) throw NO_SOURCE();
  return authorize(rows[0]);
}

/** Every source lookup that has no actor behind it: reached only through `sourceOfAuthorized`. */
async function findSourceUnchecked(db: Db, id: string): Promise<SourceRow> {
  if (!isUuid(id)) throw NO_SOURCE();
  const { rows } = await db.query<SourceRow>("SELECT * FROM sources WHERE id = $1", [id]);
  if (!rows[0]) throw NO_SOURCE();
  return rows[0];
}

/**
 * The source of an authorized dashboard (design 6). `"run"`: no second check, the dashboard grant lets a `view` holder run, export and copy
 * what is saved (design 4). `"use"`: the source grant is checked in the lookup, `404 source_not_found` without it; it needs the actor.
 */
export function sourceOfAuthorized(db: Db, d: Runnable<DashboardRow>, purpose: "run"): Promise<SourceRow>;
export function sourceOfAuthorized(db: Db, d: Authorized<DashboardRow>, purpose: "use", actor: Principal | null): Promise<SourceRow>;
export function sourceOfAuthorized(db: Db, d: Runnable<DashboardRow>, purpose: "run" | "use", actor?: Principal | null): Promise<SourceRow> {
  return purpose === "run" ? findSourceUnchecked(db, d.source_id) : findSource(db, d.source_id, { actor: actor ?? null, need: "use" });
}

/** Whether the caller holds `use` on the source of an authorized dashboard (no throw): for the answers that are cut without it (design 4). */
export async function mayUseSourceOf(db: Db, d: Authorized<DashboardRow>, actor: Principal | null): Promise<boolean> {
  if (actor === null || !isUuid(d.source_id)) return false;
  const v = visibleSources(actor, "s", 2);
  const { rowCount } = await db.query(`SELECT 1 FROM sources s WHERE s.id = $1 AND ${v.sql}`, [d.source_id, ...v.params]);
  return (rowCount ?? 0) > 0;
}

export async function getSettings(db: Db): Promise<SettingsRow> {
  const { rows } = await db.query<{ include_samples: boolean; redact_columns: string[]; category_values: boolean; quality_signals: boolean; rp_logout: boolean }>(
    "SELECT include_samples, redact_columns, category_values, quality_signals, rp_logout FROM settings WHERE id = 1",
  );
  return { includeSamples: rows[0]?.include_samples ?? false, redactColumns: rows[0]?.redact_columns ?? [], categoryValues: rows[0]?.category_values ?? true, qualitySignals: rows[0]?.quality_signals ?? true, rpLogout: rows[0]?.rp_logout ?? false };
}

export type DashboardRow = {
  id: string;
  source_id: string;
  title: string;
  current_version: number;
  /** Layout saves into the current version since it was stored (`PUT .../layout`); every new version sets it to 0. */
  layout_revision: number;
  updated_at: Date;
  document: Dashboard;
  access: "open" | "restricted";
  owner_id: string | null;
  owner_kind: string | null;
  /** The caller's own level, set by `findDashboard` only (the view's `access.level`). */
  level?: DashboardLevel;
};

/** The title a draft stores when the person typed no name: the marker of a dashboard nobody has named yet. */
export const UNTITLED_DASHBOARD = "Untitled dashboard";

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

/**
 * The version a restore `version` of the dashboard restored, while it still stands: it is a revert, the restored version still exists and the document
 * equals it, leaving out the title (a restore keeps the name, #943). Else undefined.
 */
export async function standingRestore(q: Pick<pg.Pool, "query">, id: string, version: number): Promise<number | undefined> {
  const { rows } = await q.query<{ document: unknown; reason: string; restored_from: number | null }>("SELECT document, reason, restored_from FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2", [id, version]);
  const cur = rows[0];
  if (cur?.reason !== "revert" || cur.restored_from === null) return undefined;
  const from = (await q.query<{ document: unknown }>("SELECT document FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2", [id, cur.restored_from])).rows[0];
  if (!from) return undefined;
  return isDeepStrictEqual({ ...readDocument(cur.document), title: "" }, { ...readDocument(from.document), title: "" }) ? cur.restored_from : undefined;
}

const NO_DASHBOARD = () => new ApiError(404, "dashboard_not_found", "No such dashboard.");
const COLUMNS = "d.id, d.source_id, d.title, d.current_version, d.layout_revision, d.updated_at, d.access, d.owner_id, d.owner_kind, v.document";
const FROM = "FROM dashboards d JOIN dashboard_versions v ON v.dashboard_id = d.id AND v.version = d.current_version";

/**
 * The dashboard of `id` for an actor who needs `need` on it (design 5, 6). One statement filters and looks up at `view`, so a hidden dashboard and
 * an unknown id answer the same `404`; a level below `need` is `403 forbidden`. The row comes back branded with the actor's level.
 */
export async function findDashboard(db: Db, id: string, by: { actor: Principal | null; need: DashboardLevel }): Promise<Authorized<DashboardRow>> {
  if (!isUuid(id) || by.actor === null) throw NO_DASHBOARD();
  const v = visibleDashboards(by.actor, "view", "d", 2);
  const { rows } = await db.query<DashboardRow & { grants: { kind: Grant["kind"]; id: string; level: Grant["level"] }[] }>(
    `SELECT ${COLUMNS},
            COALESCE((SELECT json_agg(json_build_object('kind', g.principal_kind, 'id', g.principal_id, 'level', g.level)) FROM dashboard_grants g WHERE g.dashboard_id = d.id), '[]'::json) AS grants
       ${FROM} WHERE d.id = $1 AND ${v.sql}`,
    [id, ...v.params],
  );
  const r = rows[0];
  if (!r) throw NO_DASHBOARD();
  const level = levelOf(by.actor, { access: r.access, ownerId: r.owner_id, ownerKind: r.owner_kind, grants: r.grants });
  if (level === null) throw NO_DASHBOARD();
  if (!meets(level, by.need)) throw new ApiError(403, "forbidden");
  return authorize({ id: r.id, source_id: r.source_id, title: r.title, current_version: r.current_version, layout_revision: r.layout_revision, updated_at: r.updated_at, access: r.access, owner_id: r.owner_id, owner_kind: r.owner_kind, level, document: readDocument(r.document) });
}

/**
 * The dashboard of `id` with no actor behind the lookup, as a plain row with no brand. Only `insertDashboard` (here) and the scheduler's loader
 * (`jobs/job-loader.ts`, which brands it `JobLoaded`) read it; a route cannot get a branded row from it.
 */
export async function readDashboardRow(db: Db, id: string): Promise<DashboardRow> {
  if (!isUuid(id)) throw NO_DASHBOARD();
  const { rows } = await db.query<DashboardRow>(`SELECT ${COLUMNS} ${FROM} WHERE d.id = $1`, [id]);
  if (!rows[0]) throw NO_DASHBOARD();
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
  layoutRevision: r.layout_revision,
  updatedAt: r.updated_at.toISOString(),
  dashboard: r.document,
  // the caller's own level and the mode; never the list of grants
  ...(r.level ? { access: { mode: r.access, level: r.level } } : {}),
});

/** The widgets of a dashboard as the Dashboards page draws and searches them: position, size, component and the widget's own name (its title, a Filter's label; absent with neither), no query or data. */
export function layoutSummary(doc: Dashboard): { layout: { x: number; y: number; w: number; h: number; type: string; title?: string }[]; widgetCount: number } {
  const own = (w: Dashboard["widgets"][number]) => {
    const p = w.props as { title?: unknown; label?: unknown };
    return [p.title, p.label].find((t): t is string => typeof t === "string" && t !== "");
  };
  return {
    layout: doc.widgets.map((w) => ({ x: w.layout.col, y: w.layout.row, w: w.layout.w, h: w.layout.h, type: w.component, ...(own(w) ? { title: own(w) } : {}) })),
    widgetCount: doc.widgets.length,
  };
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
  /** `RESOURCE_ACCESS_DEFAULT`: the mode of a dashboard on an open source. */
  defaultMode: "open" | "restricted" = "open",
): Promise<Authorized<DashboardRow>> {
  const id = randomUUID();
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    // design 18: the source row first (FOR SHARE: creates do not block each other, a source restriction waits for this commit), the dashboard row second.
    // A dashboard on a restricted source is restricted, whatever the default says; the mode is read from the locked row.
    const src = (await c.query<{ access: string }>("SELECT access FROM sources WHERE id = $1 FOR SHARE", [sourceId])).rows[0];
    if (!src) throw NO_SOURCE();
    const mode = src.access === "restricted" ? "restricted" : defaultMode;
    // the owner is a person, a token or the static token; a job never owns a dashboard (design 3)
    const owner = actor && (actor.kind === "user" || actor.kind === "token" || actor.kind === "static") ? actor : undefined;
    await c.query("INSERT INTO dashboards (id, source_id, title, current_version, access, owner_id, owner_kind) VALUES ($1, $2, $3, 1, $4, $5, $6)", [
      id, sourceId, doc.title, mode, owner?.id ?? null, owner?.kind ?? null,
    ]);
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
  // the creator holds what it just made: the row is read back without a lookup by level
  return authorize(await readDashboardRow(pool, id));
}

/** Versions kept per dashboard; older ones are deleted when a new one is written. */
export const VERSIONS_KEPT = 500;

/**
 * Adds a version if the current one is still `base` (and, when `base` gives one, the layout revision is still `layoutRevision`); false when it is not.
 * The new version starts at layout revision 0.
 */
export async function addVersion(
  pool: pg.Pool,
  id: string,
  baseOf: number | { version: number; layoutRevision?: number | undefined },
  doc: unknown,
  reason: "save" | "edit" | "revert" | "merge",
  title: string,
  made?: VersionRequest,
  change?: VersionChange,
  actor?: VersionActor,
  /** Runs in the same transaction, after the version is written (the chat turn stores its messages with it). */
  inTx?: (c: pg.PoolClient) => Promise<void>,
  /** A source move (design 18): the target source row is locked FOR SHARE before the dashboard row, and a restricted target restricts the dashboard in the same statement. */
  moveTo?: string,
  /** A revert: the version it restored and that version's creation time, copied so it survives the version's deletion. */
  restored?: { version: number; at: Date },
): Promise<boolean | "unchanged"> {
  const base = typeof baseOf === "number" ? baseOf : baseOf.version;
  const revision = typeof baseOf === "number" ? null : (baseOf.layoutRevision ?? null);
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    let restrict = false;
    if (moveTo !== undefined) {
      const src = (await c.query<{ access: string }>("SELECT access FROM sources WHERE id = $1 FOR SHARE", [moveTo])).rows[0];
      if (!src) throw NO_SOURCE();
      restrict = src.access === "restricted";
    }
    // the dashboard row is locked first, so the checks of a revert and its write see one state (a layout saved in place cannot land between them)
    const locked = (await c.query<{ current_version: number }>("SELECT current_version FROM dashboards WHERE id = $1 FOR UPDATE", [id])).rows[0];
    if (locked?.current_version !== base) {
      await c.query("ROLLBACK");
      return false;
    }
    let dropCurrent = false;
    if (reason === "revert" && restored) {
      // just restored and unchanged since: the same revert (or a revert of the current row) adds nothing, another one replaces that restore row
      const standing = await standingRestore(c, id, base);
      if (standing !== undefined) {
        if (standing === restored.version || restored.version === base) {
          await c.query("ROLLBACK");
          return "unchanged";
        }
        dropCurrent = true;
      }
    }
    if (reason === "revert" && restored) {
      // the restored document is read again under the lock: a layout saved into that version a moment ago is the one copied (dashboard-versions "Restore")
      const fresh = (await c.query<{ document: unknown }>("SELECT document FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2", [id, restored.version])).rows[0];
      if (fresh) doc = { ...readDocument(fresh.document), title }; // the name is the one decided by the caller (#943)
    }
    const r = await c.query(
      "UPDATE dashboards SET current_version = current_version + 1, layout_revision = 0, title = $3, updated_at = now(), source_id = COALESCE($4::uuid, source_id), access = CASE WHEN $5::boolean THEN 'restricted' ELSE access END WHERE id = $1 AND current_version = $2 AND ($6::integer IS NULL OR layout_revision = $6)",
      [id, base, title, moveTo ?? null, restrict, revision],
    );
    if (r.rowCount !== 1) {
      await c.query("ROLLBACK");
      return false;
    }
    await c.query(
      "INSERT INTO dashboard_versions (dashboard_id, version, reason, document, request, widget_id, change, actor_id, actor_kind, actor_label, restored_from, restored_from_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)",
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
        restored?.version ?? null,
        restored?.at ?? null,
      ],
    );
    // Audit L12: a dashboard keeps its newest VERSIONS_KEPT versions, so the history cannot grow without limit
    // (rows, not numbers: a replaced restore row leaves a gap and does not use up the limit)
    if (dropCurrent) await c.query("DELETE FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2", [id, base]);
    await c.query("DELETE FROM dashboard_versions WHERE dashboard_id = $1 AND version NOT IN (SELECT version FROM dashboard_versions WHERE dashboard_id = $1 ORDER BY version DESC LIMIT $2)", [id, VERSIONS_KEPT]);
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

/**
 * Saves widget layouts into the current version (`PUT .../layout`): only while the current version and the layout revision are still the ones given,
 * adding 1 to the revision; the version's document gets the new layouts and nothing else. False when no row matched (nothing is written).
 */
export async function saveLayout(pool: pg.Pool, id: string, base: { version: number; layoutRevision: number }, layouts: Record<string, Dashboard["widgets"][number]["layout"]>): Promise<boolean> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const r = await c.query(
      "UPDATE dashboards SET layout_revision = layout_revision + 1, updated_at = now() WHERE id = $1 AND current_version = $2 AND layout_revision = $3",
      [id, base.version, base.layoutRevision],
    );
    if (r.rowCount !== 1) {
      await c.query("ROLLBACK");
      return false;
    }
    // the stored document as it is (an older dashboard version stays as stored): each widget's layout replaced, nothing else
    const { rows } = await c.query<{ document: { widgets: { id: string; layout: unknown }[] } }>(
      "SELECT document FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2 FOR UPDATE",
      [id, base.version],
    );
    const doc = rows[0]!.document;
    const next = { ...doc, widgets: doc.widgets.map((w) => (Object.hasOwn(layouts, w.id) ? { ...w, layout: layouts[w.id] } : w)) };
    await c.query("UPDATE dashboard_versions SET document = $3 WHERE dashboard_id = $1 AND version = $2", [id, base.version, JSON.stringify(next)]);
    await c.query("COMMIT");
    return true;
  } catch (err) {
    await c.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    c.release();
  }
}
