import { filterCompileOptions, filterRunQuery } from "./filter-run.js";
import type { FastifyInstance } from "fastify";
import { DataError, displaySql, mysqlDialect, postgresDialect, type Schema } from "@paneloom/data";
import { buildForAiParts, sqlForReading, type RequestLine } from "../copy.js";
import { checkDocument, insertAudit, introspect, wantsRelations } from "./access.js";
import { adapterFor, type ApiDeps } from "./context.js";
import type { Route } from "./sources.js";
import { visibleDashboards, visibleJobs } from "./grants.js";
import { validateDashboard, type ValidationIssue } from "@paneloom/catalog";
import { addVersion, dashboardView, findDashboard, findSource, getSettings, hasHeldWidget, insertDashboard, layoutSummary, mayUseSourceOf, readDocument, saveLayout, standingRestore, UNTITLED_DASHBOARD, sourceOfAuthorized, type DashboardRow, type VersionChange } from "./store.js";
import { applyFilters, parseFilters } from "./dashboard-filters.js";
import { affectedWidgets } from "./replace.js";
import { callerOf, executeWidget } from "./execute-widget.js";
import { withValueRules } from "./value-rules.js";
import { undoMerge } from "./findings.js";
import { undoRowRules } from "./row-rules.js";
import { ApiError, actorOf, bodyObject, invalid, isRecord, isUuid, pageOf, pageRows } from "./util.js";

type Params = { id: string; widgetId?: string; version?: string };

/** `409 version_conflict` with the current version and layout revision. */
const conflict = (message: string, now: Pick<DashboardRow, "current_version" | "layout_revision">): ApiError =>
  new ApiError(409, "version_conflict", message, { currentVersion: now.current_version, currentLayoutRevision: now.layout_revision });
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const LAYOUT_KEYS = ["col", "row", "w", "h"] as const;

/** A request as the history shows it: at most 80 characters. */
const cut = (text: string): string => (text.length > 80 ? `${text.slice(0, 79)}…` : text);

/** Versions read to find who pinned a field. */
const CHOICES_SCAN = 200;

const ACTIONS = ["edit", "pin", "unpin", "undo"] as const;
const WIDGET_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const FIELD = /^(?:title|polarity|sort|polarity:[a-z][a-z0-9_]{0,62})$/;
// eslint-disable-next-line no-control-regex -- rejecting control characters is the point
const UNSAFE = new RegExp("[\\u0000-\\u001F\\u007F\\u2028\\u2029\\u200B-\\u200D\\uFEFF\\u202A-\\u202E\\u2066-\\u2069]");

/** The optional `change` of a save or a revert: a closed shape, a widget of the saved document, or a 400. */
function readChange(value: unknown, doc: { widgets: { id: string }[] }): VersionChange | undefined {
  if (value === undefined) return undefined;
  const bad = (path: string, message: string) => invalid([{ path: `/change${path}`, message }]);
  if (!isRecord(value)) throw bad("", "Must be an object.");
  for (const k of Object.keys(value)) if (!["widgetId", "action", "field", "value"].includes(k)) throw bad(`/${k}`, "Unknown key.");
  const { widgetId, action, field, value: text } = value;
  if (typeof widgetId !== "string" || !WIDGET_ID.test(widgetId) || !doc.widgets.some((w) => w.id === widgetId)) throw bad("/widgetId", "Must be the id of a widget of the dashboard.");
  if (typeof action !== "string" || !(ACTIONS as readonly string[]).includes(action)) throw bad("/action", `Must be one of ${ACTIONS.join(", ")}.`);
  if (field !== undefined && (typeof field !== "string" || !FIELD.test(field))) throw bad("/field", "Must be title, polarity, sort or polarity:<alias>.");
  if (text !== undefined && (typeof text !== "string" || text.length < 1 || text.length > 80 || UNSAFE.test(text))) throw bad("/value", "Must be a text of 1 to 80 characters without control characters.");
  return { widgetId, action: action as VersionChange["action"], ...(field !== undefined && { field: field as string }), ...(text !== undefined && { value: text as string }) };
}

/** The schema with only the named tables, and only the relations between them. */
export function cutSchema(schema: Schema, tables: readonly string[]): Schema {
  const keep = new Set(tables);
  const { relations, ...rest } = schema;
  return { ...rest, tables: schema.tables.filter((t) => keep.has(t.name)), ...(relations && { relations: relations.filter((r) => keep.has(r.from) && keep.has(r.to)) }) };
}

/** Widgets of the current version that no longer fit the stored columns of a CSV source (the check of a replacement); 0 for any other source. Computed on every list, never stored. */
function brokenWidgets(r: { id: string; title: string; document: unknown; source_type: string; source_key: string; source_dataset: { table: string; columns: { name: string; type: string }[] } | null }): number {
  if (r.source_type !== "csv" || !r.source_dataset) return 0;
  return affectedWidgets([r], r.source_key, r.source_dataset.table, r.source_dataset.columns).affected;
}

export function dashboardRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const pool = deps.pool;

  route("/api/v1/dashboards", {
    GET: async (req) => {
      const sourceId = (req.query as Record<string, unknown>)["sourceId"];
      if (sourceId !== undefined && !isUuid(sourceId)) throw invalid([{ path: "/sourceId", message: "Must be a source id." }]);
      const page = pageOf(req.query);
      // the visibility predicate is in the WHERE, before ORDER BY ... LIMIT/OFFSET: a page is filled with visible rows and `next` is over them
      const first = sourceId === undefined ? 3 : 4;
      const none = { sql: "FALSE", params: [] as unknown[] };
      const vis = req.actor === null ? none : visibleDashboards(req.actor, "view", "d", first);
      // the caller's own level, in the same select: the same predicates at manage and edit (levelOf is the oracle in the tests)
      const man = req.actor === null ? none : visibleDashboards(req.actor, "manage", "d", first + vis.params.length);
      const edt = req.actor === null ? none : visibleDashboards(req.actor, "edit", "d", first + vis.params.length + man.params.length);
      const { rows: all } = await pool.query(
        `SELECT d.id, d.source_id, d.title, d.current_version, (SELECT MIN(created_at) FROM dashboard_versions WHERE dashboard_id = d.id) AS created_at, d.updated_at, d.access, v.document, s.type AS source_type, s.key AS source_key, CASE WHEN ${man.sql} OR ${edt.sql} THEN s.dataset END AS source_dataset,
                CASE WHEN ${man.sql} THEN 'manage' WHEN ${edt.sql} THEN 'edit' ELSE 'view' END AS level
           FROM dashboards d JOIN dashboard_versions v ON v.dashboard_id = d.id AND v.version = d.current_version JOIN sources s ON s.id = d.source_id
          WHERE ${sourceId === undefined ? "" : "d.source_id = $3 AND "}${vis.sql} ORDER BY d.updated_at DESC, d.id LIMIT $1 OFFSET $2`,
        [page.limit + 1, page.offset, ...(sourceId === undefined ? [] : [sourceId]), ...vis.params, ...man.params, ...edt.params],
      );
      const { rows, next } = pageRows(all, page);
      return {
        next,
        dashboards: rows.map((r) => {
          // a stored document that no longer reads must not take the whole list down: it is listed with no thumbnail
          let summary: ReturnType<typeof layoutSummary> = { layout: [], widgetCount: 0 };
          try {
            summary = layoutSummary(readDocument(r.document));
          } catch {
            // see above
          }
          return { id: r.id, sourceId: r.source_id, title: r.title, version: r.current_version, createdAt: (r.created_at as Date).toISOString(), updatedAt: (r.updated_at as Date).toISOString(), restricted: r.access === "restricted", level: r.level, ...summary, ...(r.level !== "view" && { brokenWidgets: brokenWidgets(r) }) };
        }),
      };
    },
    POST: async (req, reply) => {
      const body = bodyObject(req.body, ["sourceId", "dashboard"], ["sourceId", "dashboard"]);
      if (!isUuid(body["sourceId"])) throw invalid([{ path: "/sourceId", message: "Must be a source id." }]);
      const source = await findSource(pool, body["sourceId"], { actor: req.actor, need: "use" });
      const doc = await checkDocument(deps, source, body["dashboard"]);
      return reply.code(201).send(dashboardView({ ...(await insertDashboard(pool, source.id, doc, "create", undefined, actorOf(req), deps.config.resourceAccessDefault)), level: "manage" }));
    },
  });

  route("/api/v1/dashboards/:id", {
    GET: async (req) => {
      const d = await findDashboard(pool, (req.params as Params).id, { actor: req.actor, need: "view" });
      // the same rule as the `source_locked` check of PUT
      return { ...dashboardView(d), sourceLocked: await hasHeldWidget(pool, d.id) };
    },
    PUT: async (req) => {
      const id = (req.params as Params).id;
      const body = bodyObject(req.body, ["baseVersion", "layoutRevision", "dashboard", "change", "sourceId", "appliesMessageId"], ["baseVersion", "dashboard"]);
      const base = body["baseVersion"];
      if (typeof base !== "number" || !Number.isInteger(base) || base < 1) throw invalid([{ path: "/baseVersion", message: "Must be a positive integer." }]);
      const revision = body["layoutRevision"];
      if (revision !== undefined && !isCount(revision)) throw invalid([{ path: "/layoutRevision", message: "Must be an integer of 0 or more." }]);
      const wanted = body["sourceId"];
      if (wanted !== undefined && !isUuid(wanted)) throw invalid([{ path: "/sourceId", message: "Must be a source id." }]);
      const applies = body["appliesMessageId"];
      if (applies !== undefined && !isUuid(applies)) throw invalid([{ path: "/appliesMessageId", message: "Must be a message id." }]);
      const current = await findDashboard(pool, id, { actor: req.actor, need: "edit" });
      // a removal proposal of this dashboard that no save has claimed yet
      if (applies !== undefined && (await pool.query("SELECT 1 FROM dashboard_messages WHERE id = $1 AND dashboard_id = $2 AND outcome = 'propose_remove' AND version IS NULL", [applies, id])).rowCount !== 1)
        throw invalid([{ path: "/appliesMessageId", message: "Must be a removal proposal of this dashboard that is not applied yet." }]);
      const moves = wanted !== undefined && wanted !== current.source_id;
      // the move's target comes from the body, so it is looked up on its own id; without a move the dashboard's own source is read through the authorized row
      const source = moves ? await findSource(pool, wanted, { actor: req.actor, need: "use" }) : await sourceOfAuthorized(pool, current, "use", req.actor);
      // a move needs `use` on the source it leaves too (design 4)
      if (moves) await sourceOfAuthorized(pool, current, "use", req.actor);
      // without layoutRevision (an API client written before it) the layout revision is not checked
      if (base !== current.current_version || (revision !== undefined && revision !== current.layout_revision)) throw conflict("The dashboard changed since this version.", current);
      // a different source: only while no version has ever held a widget (a revert restores an old document without checking it against the source)
      if (moves) {
        const sent = body["dashboard"];
        const sentWidgets = isRecord(sent) && Array.isArray(sent["widgets"]) ? sent["widgets"].length : 0;
        if (sentWidgets > 0 || (await hasHeldWidget(pool, id))) throw new ApiError(409, "source_locked", "The source of a dashboard that has had a widget cannot change.");
      }
      // a move checks everything: its document holds no widget anyway
      const doc = await checkDocument(deps, source, body["dashboard"], moves ? undefined : current.document);
      const change = readChange(body["change"], doc);
      if (!(await addVersion(pool, id, { version: base, layoutRevision: revision as number | undefined }, doc, "save", doc.title, undefined, change, actorOf(req), moves || applies !== undefined
          ? async (c) => {
              // the version of an applied removal is kept with its proposal, in the save's own transaction
              if (applies !== undefined) {
                const r = await c.query("UPDATE dashboard_messages SET version = $3 WHERE id = $1 AND dashboard_id = $2 AND version IS NULL", [applies, id, base + 1]);
                // a concurrent save claimed it first: the whole save rolls back
                if (r.rowCount !== 1) throw invalid([{ path: "/appliesMessageId", message: "Must be a removal proposal of this dashboard that is not applied yet." }]);
              }
              if (!moves) return;
              // the owner's rule: a move to another source drops the thread (and with it the removal proposals it holds), in the move's own transaction; the versions stay
              await c.query("DELETE FROM dashboard_messages WHERE dashboard_id = $1", [id]);
              await insertAudit(c, { kind: "access", status: "ok", durationMs: 0, sourceId: source.id, dashboardId: id, text: `Cleared the chat of dashboard ${doc.title} (source changed)`, traceId: req.traceId, actor: req.actor });
            }
          : undefined, moves ? source.id : undefined))) {
        throw conflict("The dashboard changed since this version.", await findDashboard(pool, id, { actor: req.actor, need: "view" }));
      }
      return dashboardView(await findDashboard(pool, id, { actor: req.actor, need: "view" }));
    },
    DELETE: async (req, reply) => {
      const d = await findDashboard(pool, (req.params as Params).id, { actor: req.actor, need: "edit" });
      const started = performance.now();
      // the row and its audit entry go together, as when a source is deleted
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        // its alerts and reports go with it (ON DELETE CASCADE); the entry says how many
        const jobs = Number((await client.query("SELECT count(*) AS n FROM jobs WHERE dashboard_id = $1", [d.id])).rows[0].n);
        const gone = await client.query("DELETE FROM dashboards WHERE id = $1", [d.id]);
        if (gone.rowCount === 0) throw new ApiError(404, "dashboard_not_found", "No such dashboard.");
        await insertAudit(client, { kind: "delete", status: "ok", durationMs: performance.now() - started, sourceId: d.source_id, dashboardId: d.id, text: `Deleted dashboard ${d.title}${jobs > 0 ? `, and ${jobs} alerts and reports` : ""}`, traceId: req.traceId, actor: req.actor });
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
      return reply.code(204).send();
    },
  });

  // a move or a resize: the layouts of the current version saved in place, no version, no query, no source read (dashboards-api "Save the layout into the current version")
  route("/api/v1/dashboards/:id/layout", {
    PUT: async (req) => {
      const id = (req.params as Params).id;
      const d = await findDashboard(pool, id, { actor: req.actor, need: "edit" });
      const body = bodyObject(req.body, ["baseVersion", "layoutRevision", "layout"], ["baseVersion", "layoutRevision", "layout"]);
      const issues: { path: string; message: string }[] = [];
      const base = body["baseVersion"];
      const revision = body["layoutRevision"];
      const layout = body["layout"];
      if (typeof base !== "number" || !Number.isInteger(base) || base < 1) issues.push({ path: "/baseVersion", message: "Must be a positive integer." });
      if (!isCount(revision)) issues.push({ path: "/layoutRevision", message: "Must be an integer of 0 or more." });
      if (!isRecord(layout)) issues.push({ path: "/layout", message: "Must be an object of widget ids." });
      else
        for (const [wid, l] of Object.entries(layout)) {
          const at = `/layout/${wid.replace(/~/g, "~0").replace(/\//g, "~1")}`;
          if (!isRecord(l) || Object.keys(l).length !== 4 || !LAYOUT_KEYS.every((k) => Number.isInteger(l[k])))
            issues.push({ path: at, message: "Must be { col, row, w, h } of integers." });
        }
      if (issues.length > 0) throw invalid(issues);
      if (base !== d.current_version || revision !== d.layout_revision) throw conflict("The dashboard changed since this version.", d);
      const given = layout as Record<string, { col: number; row: number; w: number; h: number }>;
      const ids = new Set(d.document.widgets.map((w) => w.id));
      for (const w of d.document.widgets) if (!Object.hasOwn(given, w.id)) issues.push({ path: `/layout/${w.id}`, message: "Required: every widget of the current version." });
      for (const wid of Object.keys(given)) if (!ids.has(wid)) issues.push({ path: `/layout/${wid.replace(/~/g, "~0").replace(/\//g, "~1")}`, message: "Not a widget of the current version." });
      if (issues.length > 0) throw invalid(issues);
      const layouts = Object.fromEntries(d.document.widgets.map((w) => {
        const l = given[w.id]!;
        return [w.id, { col: l.col, row: l.row, w: l.w, h: l.h }];
      }));
      // only the layout rules can fail: the rest of the stored document passed when it was read, and no schema is read
      const r = validateDashboard({ ...d.document, widgets: d.document.widgets.map((w) => ({ ...w, layout: layouts[w.id] })) });
      if (!r.ok) throw new ApiError(422, "invalid_dashboard", "The dashboard is not valid.", { issues: r.errors as ValidationIssue[] });
      if (!(await saveLayout(pool, id, { version: base as number, layoutRevision: revision as number }, layouts)))
        throw conflict("The dashboard changed since this version.", await findDashboard(pool, id, { actor: req.actor, need: "view" }));
      return dashboardView(await findDashboard(pool, id, { actor: req.actor, need: "view" }));
    },
  });

  // A source change from the chat (change change-source-in-chat): no version; an open old source keeps the chat and cuts the model's history, a restricted one clears it
  route("/api/v1/dashboards/:id/source", {
    POST: async (req) => {
      const id = (req.params as Params).id;
      const body = bodyObject(req.body, ["baseVersion", "sourceId"], ["baseVersion", "sourceId"]);
      const base = body["baseVersion"];
      if (typeof base !== "number" || !Number.isInteger(base) || base < 1) throw invalid([{ path: "/baseVersion", message: "Must be a positive integer." }]);
      const wanted = body["sourceId"];
      if (!isUuid(wanted)) throw invalid([{ path: "/sourceId", message: "Must be a source id." }]);
      const current = await findDashboard(pool, id, { actor: req.actor, need: "edit" });
      const target = await findSource(pool, wanted, { actor: req.actor, need: "use" });
      const old = await sourceOfAuthorized(pool, current, "use", req.actor);
      if (base !== current.current_version) throw conflict("The dashboard changed since this version.", current);
      if (await hasHeldWidget(pool, id)) throw new ApiError(409, "source_locked", "The source of a dashboard that has had a widget cannot change.");
      if (target.id === current.source_id) return { ...dashboardView(await findDashboard(pool, id, { actor: req.actor, need: "view" })), chatCleared: false };
      let clears: boolean;
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        // both source rows are locked FOR SHARE, in id order (no deadlock), before the dashboard row; the old source's mode is read from the locked row
        const modes = new Map<string, string>();
        for (const sid of [old.id, target.id].sort()) {
          const row = (await c.query<{ access: string }>("SELECT access FROM sources WHERE id = $1 FOR SHARE", [sid])).rows[0];
          if (!row) throw new ApiError(404, "source_not_found", "No such source.");
          modes.set(sid, row.access);
        }
        clears = modes.get(old.id) === "restricted";
        const src = { access: modes.get(target.id) };
        if (clears) await c.query("DELETE FROM dashboard_messages WHERE dashboard_id = $1", [id]);
        const r = await c.query(
          `UPDATE dashboards SET source_id = $3, access = CASE WHEN $4::boolean THEN 'restricted' ELSE access END,
             chat_from_seq = ${clears ? "NULL" : "(SELECT COALESCE(max(seq), 0) FROM dashboard_messages WHERE dashboard_id = $1)"}
           WHERE id = $1 AND current_version = $2`,
          [id, base, target.id, src.access === "restricted"],
        );
        if (r.rowCount !== 1) {
          await c.query("ROLLBACK");
          throw conflict("The dashboard changed since this version.", await findDashboard(pool, id, { actor: req.actor, need: "view" }));
        }
        await insertAudit(c, { kind: "access", status: "ok", durationMs: 0, sourceId: target.id, dashboardId: id, text: clears ? `Cleared the chat of dashboard ${current.title} (source changed)` : `Changed the source of dashboard ${current.title}`, traceId: req.traceId, actor: req.actor });
        await c.query("COMMIT");
      } catch (err) {
        await c.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        c.release();
      }
      return { ...dashboardView(await findDashboard(pool, id, { actor: req.actor, need: "view" })), chatCleared: clears };
    },
  });

  // the notice of the delete dialog: what `edit` on the dashboard may already list through `GET /alerts` and `GET /reports` (same predicate), read-only
  route("/api/v1/dashboards/:id/job-counts", {
    GET: async (req) => {
      const d = await findDashboard(pool, (req.params as Params).id, { actor: req.actor, need: "edit" });
      const v = visibleJobs(req.actor!, "j", 2);
      const { rows } = await pool.query<{ kind: string; n: string }>(`SELECT j.kind, count(*) AS n FROM jobs j WHERE j.dashboard_id = $1 AND ${v.sql} GROUP BY j.kind`, [d.id, ...v.params]);
      const of = (k: string) => Number(rows.find((r) => r.kind === k)?.n ?? 0);
      return { alerts: of("alert"), reports: of("report") };
    },
  });

  route("/api/v1/dashboards/:id/versions", {
    GET: async (req) => {
      const d = await findDashboard(pool, (req.params as Params).id, { actor: req.actor, need: "view" });
      const wanted = (req.query as Record<string, unknown>)["widgetId"];
      if (wanted !== undefined && (typeof wanted !== "string" || !WIDGET_ID.test(wanted))) throw invalid([{ path: "/widgetId", message: "Must be a widget id." }]);
      // a widget's versions: those that changed it (a manual change or an AI edit) and the generation that created it
      const page = pageOf(req.query);
      const { rows: all } = await pool.query(
        `SELECT version, reason, created_at, request, widget_id, change, actor_id, actor_label, restored_from, restored_from_at FROM dashboard_versions
          WHERE dashboard_id = $1
            AND ($2::text IS NULL OR change->>'widgetId' = $2 OR widget_id = $2 OR (reason = 'generate' AND document->'widgets' @> jsonb_build_array(jsonb_build_object('id', $2::text))))
          ORDER BY version DESC LIMIT $3 OFFSET $4`,
        [d.id, wanted ?? null, page.limit + 1, page.offset],
      );
      const { rows, next } = pageRows(all, page);
      const top = rows.find((r) => r.version === d.current_version);
      const restoredUnchanged = top !== undefined && (await standingRestore(pool, d.id, top.version)) !== undefined;
      return {
        next,
        versions: rows.map((r) => ({
          version: r.version,
          reason: r.reason,
          createdAt: (r.created_at as Date).toISOString(),
          widgetId: ((r.change as VersionChange | null)?.widgetId ?? r.widget_id ?? null) as string | null,
          change: (r.change as VersionChange | null) ?? null,
          // the same shape and privacy as `by` in the choices route: no id, kind or email
          actor: r.actor_id === null ? null : { you: r.actor_id === req.actor?.id, label: r.actor_label ?? "" },
          restoredFrom: r.restored_from === null ? null : { version: r.restored_from, createdAt: (r.restored_from_at as Date).toISOString() },
          ...(r === top && { restoredUnchanged }),
          ...(r.request !== null && { request: cut(r.request as string) }),
        })),
      };
    },
  });

  route("/api/v1/dashboards/:id/versions/:version", {
    GET: async (req) => {
      const p = req.params as Params;
      const d = await findDashboard(pool, p.id, { actor: req.actor, need: "view" });
      const v = /^[0-9]+$/.test(p.version ?? "") ? Number(p.version) : 0;
      const { rows } = await pool.query("SELECT version, reason, created_at, document FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2", [d.id, v]);
      if (!rows[0]) throw new ApiError(404, "version_not_found", "No such version.");
      return { version: rows[0].version, reason: rows[0].reason, createdAt: (rows[0].created_at as Date).toISOString(), dashboard: readDocument(rows[0].document) };
    },
  });

  route("/api/v1/dashboards/:id/revert", {
    POST: async (req) => {
      const id = (req.params as Params).id;
      const body = bodyObject(req.body, ["toVersion", "change", "undoTurn"], ["toVersion"]);
      const to = body["toVersion"];
      const undoTurn = body["undoTurn"];
      if (undoTurn !== undefined && typeof undoTurn !== "boolean") throw invalid([{ path: "/undoTurn", message: "Must be a boolean." }]);
      if (typeof to !== "number" || !Number.isInteger(to) || to < 1) throw invalid([{ path: "/toVersion", message: "Must be a positive integer." }]);
      for (let attempt = 0; attempt < 3; attempt++) {
        const d = await findDashboard(pool, id, { actor: req.actor, need: "edit" });
        const { rows } = await pool.query<{ document: unknown; created_at: Date }>("SELECT document, created_at FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2", [id, to]);
        if (!rows[0]) throw new ApiError(404, "version_not_found", "No such version.");
        const old = readDocument(rows[0].document); // an old document is migrated, so the new version is written as version 2
        // a restore keeps the current name; the Undo of a chat turn takes back the earlier one, except the placeholder (AI's first name stays)
        let title = d.document.title;
        if (undoTurn === true && to === d.current_version - 1 && old.title !== UNTITLED_DASHBOARD) {
          const cur = await pool.query<{ reason: string }>("SELECT reason FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2", [id, d.current_version]);
          if (cur.rows[0]?.reason === "edit") title = old.title;
        }
        const doc = { ...old, title };
        const change = readChange(body["change"], doc);
        // the Undo of a version of reason `merge` also takes back the rules that version made, in the same transaction (value-merge-chat "A pick is applied by code")
        const undoesMerge = undoTurn === true && to === d.current_version - 1 && (await pool.query("SELECT 1 FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2 AND reason = 'merge'", [id, d.current_version])).rowCount === 1;
        const mergeSource = undoesMerge ? await sourceOfAuthorized(pool, d, "use", req.actor) : undefined;
        // addVersion checks "just restored and unchanged" and writes (or replaces, or adds nothing) in one transaction
        if (await addVersion(pool, id, d.current_version, doc, "revert", title, undefined, change, actorOf(req), mergeSource ? async (c) => {
          await undoMerge(c, mergeSource, id, d.current_version, req.actor, req.traceId);
          await undoRowRules(c, mergeSource, id, d.current_version, req.actor, req.traceId);
        } : undefined, undefined, { version: to, at: rows[0].created_at })) break;
        if (attempt === 2) throw conflict("The dashboard changed during the revert.", await findDashboard(pool, id, { actor: req.actor, need: "view" }));
      }
      return dashboardView(await findDashboard(pool, id, { actor: req.actor, need: "view" }));
    },
  });

  // Text for a person or another AI tool. The query is compiled and never executed; only the schema is read from the source.
  // Who pinned each pinned path of a widget: the actor of the oldest version of the unbroken run, ending now, in which the path is pinned.
  // Only `you` and `label` leave the server, never an id.
  route("/api/v1/dashboards/:id/widgets/:widgetId/choices", {
    GET: async (req) => {
      const p = req.params as Params;
      const d = await findDashboard(pool, p.id, { actor: req.actor, need: "view" });
      const widget = d.document.widgets.find((w) => w.id === p.widgetId);
      if (!widget) throw new ApiError(404, "widget_not_found", "No such widget.");
      const pins = widget.pinned ?? [];
      if (pins.length === 0) return { pinned: [] };
      const { rows } = await pool.query<{ version: number; actor_id: string | null; actor_label: string | null; pinned: unknown }>(
        `SELECT v.version, v.actor_id, v.actor_label,
                (SELECT w->'pinned' FROM jsonb_array_elements(v.document->'widgets') w WHERE w->>'id' = $2 LIMIT 1) AS pinned
           FROM dashboard_versions v WHERE v.dashboard_id = $1 ORDER BY v.version DESC LIMIT ${CHOICES_SCAN}`,
        [d.id, p.widgetId],
      );
      const holds = (r: (typeof rows)[number], path: string) => Array.isArray(r.pinned) && (r.pinned as unknown[]).includes(path);
      return {
        pinned: pins.map((path) => {
          let start = -1;
          while (start + 1 < rows.length && holds(rows[start + 1]!, path)) start++;
          const first = rows[start];
          // the run reaches the oldest version scanned: it began there only if that is version 1
          const known = first !== undefined && (start + 1 < rows.length || first.version === 1);
          const by = known && first.actor_id !== null ? { you: first.actor_id === req.actor?.id, label: first.actor_label ?? "" } : null;
          return { path, by };
        }),
      };
    },
  });

  route("/api/v1/dashboards/:id/widgets/:widgetId/copy", {
    POST: async (req) => {
      const p = req.params as Params;
      const d = await findDashboard(pool, p.id, { actor: req.actor, need: "view" });
      const widget = d.document.widgets.find((w) => w.id === p.widgetId);
      if (!widget) throw new ApiError(404, "widget_not_found", "No such widget.");
      const filters = parseFilters(req.body, d.document.widgets);
      const source = await sourceOfAuthorized(pool, d, "run");
      const settings = await getSettings(pool);
      const full = await withValueRules(deps, source, await introspect(deps, source, { redactColumns: settings.redactColumns, relations: wantsRelations(deps) }));
      // without `use` the schema is cut to the tables of the widget's query before anything is built from it (design 4)
      const schema = (await mayUseSourceOf(pool, d, req.actor)) ? full : cutSchema(full, [widget.query.table, ...(widget.query.joins ?? []).map((j) => j.table)]);
      const effective = applyFilters(widget, filters, schema, settings.redactColumns);
      let compiled;
      try {
        compiled = adapterFor(deps, source).compile(filterRunQuery(widget, effective.query, settings.redactColumns), schema, { ...filterCompileOptions(widget), maxJoins: deps.config.queryJoins.maxJoins });
      } catch (err) {
        if (err instanceof DataError) throw new ApiError(422, "query_rejected", `The query was rejected (${err.code}).`);
        throw err;
      }
      const { rows } = await pool.query<{ request: string; widget_id: string | null }>(
        "SELECT request, widget_id FROM dashboard_versions WHERE dashboard_id = $1 AND version <= $2 AND request IS NOT NULL AND (widget_id IS NULL OR widget_id = $3) ORDER BY version",
        [d.id, d.current_version, widget.id],
      );
      const requests: RequestLine[] = rows.map((r) => ({ kind: r.widget_id === null ? "request" : "edit", text: r.request }));
      const sql = sqlForReading(compiled, source.type === "csv" ? schema.namespace : undefined, source.type === "mysql" ? mysqlDialect : postgresDialect);
      const { forAi, parts } = buildForAiParts({
        widget, sql, sourceName: source.name, schema, redactColumns: settings.redactColumns, requests,
        dashboardFilters: effective.result?.applied.map((a) => a.text) ?? [],
      });
      return { forAi, sql, parts };
    },
  });

  route("/api/v1/dashboards/:id/widgets/:widgetId/run", {
    POST: async (req, reply) => {
      const p = req.params as Params;
      const d = await findDashboard(pool, p.id, { actor: req.actor, need: "view" });
      const widget = d.document.widgets.find((w) => w.id === p.widgetId);
      if (!widget) throw new ApiError(404, "widget_not_found", "No such widget.");
      // validated before a budget unit is taken or anything runs
      const filters = parseFilters(req.body, d.document.widgets);
      // `hints` and `repeats` come from the schema's relations and columns: left out for a caller without `use` on the source (design 4)
      const uses = await mayUseSourceOf(pool, d, req.actor);
      const { source, result, facts, effective, compiled, hints } = await executeWidget(deps, callerOf(req, reply), d, widget, filters, { kind: "run", extras: true, ...(!uses && { noHints: true }) });
      const { columns, rows, rowCount, truncated, durationMs } = result;
      const own = { ...facts, repeats: undefined };
      return { widgetId: widget.id, columns, rows, rowCount, truncated, durationMs, sql: compiled.sql, displaySql: displaySql(compiled.sql), params: compiled.params, currency: source.currency, ...(uses ? facts : own), ...(effective.result && { dashboardFilters: effective.result }), ...(hints && { hints }) };
    },
  });
}
