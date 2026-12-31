import { randomBytes } from "node:crypto";
import { signalCache } from "./signals-cache.js";
import { synonymCache } from "./synonyms.js";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { DataError, dropDataset, loadCsv, previewCsv } from "@paneloom/data";
import { audit, insertAudit } from "./access.js";
import type { ApiDeps, SourceRow } from "./context.js";
import { affectedWidgets, compareColumns, type Comparison, type DashboardAffected } from "./replace.js";
import { csvUploadError, takeCsvSlot } from "./sources.js";
import { findSource, sourceView } from "./store.js";
import { ApiError, invalid } from "./util.js";

type Db = { query: (text: string, values?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> }; // eslint-disable-line @typescript-eslint/no-explicit-any

export type ReplacePreview = {
  rows: number;
  previousRows: number;
  columns: Comparison;
  dashboards: DashboardAffected[];
  affected: number;
};

const MEDIA = /^(text\/csv|text\/tab-separated-values)\s*(;|$)/i;

/** Every dashboard of the source with its current document, newest change first. */
async function sourceDashboards(db: Db, sourceId: string) {
  const { rows } = await db.query(
    `SELECT d.id, d.title, v.document FROM dashboards d JOIN dashboard_versions v ON v.dashboard_id = d.id AND v.version = d.current_version
      WHERE d.source_id = $1 ORDER BY d.updated_at DESC, d.id`,
    [sourceId],
  );
  return rows as { id: string; title: string; document: unknown }[];
}

async function previewOf(db: Db, source: SourceRow, loaded: { rowCount: number; columns: { name: string; logicalType: string }[] }): Promise<ReplacePreview> {
  const dataset = source.dataset!;
  const next = loaded.columns.map((c) => ({ name: c.name, type: c.logicalType }));
  const found = affectedWidgets(await sourceDashboards(db, source.id), source.key, dataset.table, next, dataset.columns);
  return { rows: loaded.rowCount, previousRows: dataset.rowCount, columns: compareColumns(dataset.columns, next), ...found };
}

/** The checks both routes share, in the order of the spec: 404, 409 source_not_csv, 503, then (in the caller) the rest. */
async function csvSource(deps: ApiDeps, req: FastifyRequest): Promise<SourceRow> {
  const source = await findSource(deps.pool, (req.params as { id: string }).id, { actor: req.actor, need: "use" });
  if (source.type !== "csv" || !source.dataset || !source.dataset_id) throw new ApiError(409, "source_not_csv", "Only a CSV source has a file to replace.");
  if (!deps.config.sandbox) throw new ApiError(503, "csv_disabled", "CSV upload is not configured.");
  return source;
}

function mediaType(req: FastifyRequest): void {
  if (!MEDIA.test(req.headers["content-type"] ?? "")) throw new ApiError(415, "unsupported_media_type", "Send the file as text/csv.");
}

/** `POST /sources/:id/csv/preview` (analysis only) and `PUT /sources/:id/csv?affected=N` (the replacement). The raw body is the file. */
export function csvReplaceRoutes(app: FastifyInstance, deps: ApiDeps): void {
  void app.register(async (csv) => {
    csv.removeAllContentTypeParsers();
    // any type reaches the handler as a stream, so the order of the checks is the spec's (404 and 409 before 415)
    csv.addContentTypeParser("*", (_req, payload, done) => done(null, payload));

    csv.route({
      method: "POST",
      url: "/api/v1/sources/:id/csv/preview",
      handler: async (req) => {
        const source = await csvSource(deps, req);
        mediaType(req);
        const release = takeCsvSlot();
        try {
          let scanned;
          try {
            scanned = await previewCsv({ input: req.body as AsyncIterable<Uint8Array> });
          } catch (err) {
            throw err instanceof DataError ? csvUploadError(err) : err;
          }
          return await previewOf(deps.pool, source, scanned);
        } finally {
          release();
        }
      },
    });

    csv.route({
      method: "PUT",
      url: "/api/v1/sources/:id/csv",
      handler: async (req, reply) => {
        const source = await csvSource(deps, req);
        const { sandbox } = deps.config;
        const raw = (req.query as Record<string, unknown>)["affected"];
        if (raw !== undefined && (typeof raw !== "string" || !/^[0-9]{1,9}$/.test(raw))) throw invalid([{ path: "/affected", message: "Must be the number of affected widgets you were shown." }]);
        const confirmed = raw === undefined ? undefined : Number(raw);
        mediaType(req);
        const release = takeCsvSlot();
        const started = performance.now();
        const entry = { sourceId: source.id, traceId: req.traceId, actor: req.actor } as const;
        const newId = `d${randomBytes(8).toString("hex")}`;
        const oldId = source.dataset_id!;
        const dropNew = () =>
          dropDataset(sandbox!.writerUrl, newId).catch((err: unknown) => {
            if (!(err instanceof DataError && err.code === "dataset_not_found")) deps.log.error({ sourceId: source.id, datasetId: newId, err: { name: (err as Error).name } }, "csv replacement failed and its new dataset could not be dropped");
          });
        try {
          let loaded;
          try {
            loaded = await loadCsv({
              writerUrl: sandbox!.writerUrl,
              datasetId: newId,
              input: req.body as AsyncIterable<Uint8Array>,
              // the old table name, whatever the file is called, so that every widget still names a table
              tableName: source.dataset!.table,
              grantTo: decodeURIComponent(new URL(sandbox!.readerUrl).username),
            });
          } catch (err) {
            throw err instanceof DataError ? csvUploadError(err) : err;
          }
          // from here on the new dataset exists: whatever fails before the commit drops it
          let summary: ReplacePreview;
          const client = await deps.pool.connect();
          try {
            await client.query("BEGIN");
            const locked = await client.query("SELECT dataset_id FROM sources WHERE id = $1 FOR UPDATE", [source.id]);
            if (locked.rowCount === 0) throw new ApiError(404, "source_not_found", "No such source.");
            if (locked.rows[0].dataset_id !== oldId) throw new ApiError(409, "source_changed", "The file of this source was replaced meanwhile. Choose the file again.");
            summary = await previewOf(client, source, loaded);
            if (summary.affected > 0 && confirmed !== summary.affected) throw new ApiError(409, "widgets_affected", "Widgets of this source would break.", { preview: summary });
            const dataset = { table: loaded.table, rowCount: loaded.rowCount, columns: loaded.columns.map((c) => ({ name: c.name, type: c.logicalType })) };
            await client.query("UPDATE sources SET dataset_id = $2, dataset = $3, replaced_at = clock_timestamp() WHERE id = $1", [source.id, newId, JSON.stringify(dataset)]);
            const c = summary.columns;
            await insertAudit(client, {
              ...entry, kind: "replace", status: "ok", durationMs: performance.now() - started, dashboardId: null,
              text: `Replaced the file of ${source.name} (${loaded.rowCount} rows, ${loaded.columns.length} columns; ${c.added.length} added, ${c.removed.length} removed, ${c.retyped.length} retyped, ${summary.affected} affected widgets)`,
            });
            await client.query("COMMIT");
          } catch (err) {
            await client.query("ROLLBACK").catch(() => undefined);
            await dropNew();
            throw err;
          } finally {
            client.release();
          }
          // the pool of the old dataset: runs in flight finish on it, new runs open one for the new dataset
          await deps.pools.retireSource(source.id);
          signalCache.drop(source.id);
          synonymCache.drop(source.id);
          // after the commit and idempotent: a failure leaves an orphan dataset, never a source without data
          await dropDataset(sandbox!.writerUrl, oldId).catch((err: unknown) => {
            if (!(err instanceof DataError && err.code === "dataset_not_found"))
              deps.log.error({ sourceId: source.id, datasetId: oldId, err: { name: (err as Error).name } }, "csv file replaced but the old dataset could not be dropped");
          });
          const c = summary.columns;
          deps.log.info(
            { sourceId: source.id, rows: summary.rows, previousRows: summary.previousRows, columnsKept: c.kept.length, columnsRetyped: c.retyped.length, columnsAdded: c.added.length, columnsRemoved: c.removed.length, widgetsAffected: summary.affected, actor: req.actor?.id },
            "csv file replaced",
          );
          return reply.send({
            source: sourceView(await findSource(deps.pool, source.id, { actor: req.actor, need: "use" })),
            // only the dashboards that have an affected widget: where to fix what broke
            dashboards: summary.dashboards.filter((d) => d.widgets.length > 0),
            changes: {
              rows: summary.rows, previousRows: summary.previousRows, columnsKept: c.kept.length, columnsRetyped: c.retyped.length,
              columnsAdded: c.added.length, columnsRemoved: c.removed.length, widgetsAffected: summary.affected,
            },
          });
        } catch (err) {
          // an unexpected failure is recorded; a refusal (ApiError) or a rejected file (DataError mapped above) is not
          if (!(err instanceof ApiError)) await audit(deps, { ...entry, kind: "replace", status: "error", durationMs: performance.now() - started, dashboardId: null, text: `Replacing the file of ${source.name} failed` });
          throw err;
        } finally {
          release();
        }
      },
    });
  });
}
