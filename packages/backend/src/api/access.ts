import { randomUUID } from "node:crypto";
import { validateDashboard, type ValidationIssue } from "@paneloom/catalog";
import { DataError, toSourceSchema, type Connection, type Schema } from "@paneloom/data";
import { decryptSecret } from "../crypto.js";
import type { Actor } from "../auth/roles.js";
import type { ApiDeps, SourceRow } from "./context.js";
import { getSettings } from "./store.js";
import { ApiError, SecretError } from "./util.js";

const unreachable = (): ApiError => new ApiError(502, "source_unreachable", "The data source could not be reached.");

/** Opens a read-only connection to the source and closes it after `fn`. Maps data errors the same way everywhere. */
export async function withSource<T>(
  deps: ApiDeps,
  source: SourceRow,
  fn: (conn: Connection) => Promise<T>,
  onUnreachable: () => ApiError = unreachable,
): Promise<T> {
  let url: string;
  let schema: string;
  if (source.type === "csv") {
    if (!deps.config.sandbox) throw new ApiError(503, "csv_disabled", "CSV upload is not configured.");
    url = deps.config.sandbox.readerUrl;
    schema = `csv_${source.dataset_id}`;
  } else {
    try {
      url = decryptSecret(deps.config.secretKey, source.id, source.config_ciphertext ?? "");
    } catch {
      throw new SecretError(source.id);
    }
    schema = source.pg_schema ?? "public";
  }
  let conn: Connection;
  try {
    conn = await deps.adapter.connect({ url, schema });
  } catch (err) {
    if (err instanceof DataError) throw onUnreachable();
    throw err;
  }
  try {
    return await fn(conn);
  } catch (err) {
    if (err instanceof DataError && (err.code === "connection_failed" || err.code === "connection_closed")) throw onUnreachable();
    throw err;
  } finally {
    await conn.close().catch(() => undefined);
  }
}

export type IntrospectOpts = { samples?: number; values?: boolean; distinct?: boolean; redactColumns?: string[] };

export function introspect(deps: ApiDeps, source: SourceRow, opts: IntrospectOpts = {}, onUnreachable?: () => ApiError): Promise<Schema> {
  return withSource(
    deps,
    source,
    async (conn) => {
      try {
        return await deps.adapter.introspect(conn, {
          redactDefaults: true,
          ...(opts.samples ? { samples: opts.samples } : {}),
          ...(opts.values ? { values: true } : {}),
          ...(opts.distinct ? { distinct: true } : {}),
          // a bare name redacts that column in every table; `table.column` redacts one
          ...(opts.redactColumns?.length ? { redactColumns: opts.redactColumns.map((c) => (c.includes(".") ? c : `*.${c}`)) } : {}),
        });
      } catch (err) {
        if (err instanceof DataError) throw onUnreachable ? onUnreachable() : unreachable();
        throw err;
      }
    },
    onUnreachable,
  );
}

/** Validates a document against the live schema of its source; throws 422 invalid_dashboard. */
export async function checkDocument(deps: ApiDeps, source: SourceRow, doc: unknown): Promise<import("@paneloom/catalog").Dashboard> {
  // the Settings list of hidden columns applies here too: a hidden column is not in the schema the document is checked against
  const schema = await introspect(deps, source, { redactColumns: (await getSettings(deps.pool)).redactColumns });
  const r = validateDashboard(doc, { schema: toSourceSchema(source.key, schema) });
  if (!r.ok) throw new ApiError(422, "invalid_dashboard", "The dashboard is not valid.", { issues: r.errors as ValidationIssue[] });
  return r.value;
}

export type AuditEntry = {
  kind: "generate" | "edit" | "run" | "delete" | "chat" | "replace";
  status: string;
  durationMs: number;
  sourceId: string;
  dashboardId: string | null;
  widgetId?: string;
  text?: string;
  sql?: string;
  params?: unknown;
  model?: string;
  promptIds?: string[];
  traceId?: string;
  actor?: Actor | null;
};

/** Anything that runs a query: the pool, or a client inside a transaction. */
type Db = { query: (text: string, values: unknown[]) => Promise<unknown> };

/** Inserts one audit row; throws on failure (inside a transaction that must roll back). */
export async function insertAudit(db: Db, e: AuditEntry): Promise<void> {
  await db.query(
    `INSERT INTO audit (id, kind, status, duration_ms, source_id, dashboard_id, widget_id, text, sql, params, model, prompt_ids, trace_id, actor_id, actor_kind, actor_label)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
    [
      randomUUID(), e.kind, e.status, Math.round(e.durationMs), e.sourceId, e.dashboardId, e.widgetId ?? null, e.text ?? null,
      e.sql ?? null, e.params === undefined ? null : JSON.stringify(e.params), e.model ?? null,
      e.promptIds ? JSON.stringify(e.promptIds) : null, e.traceId ?? null,
      e.actor?.id ?? null, e.actor?.kind ?? null, e.actor?.label ?? null,
    ],
  );
}

/** One audit row; a failure is logged without content and never changes the answer. */
export async function audit(deps: ApiDeps, e: AuditEntry): Promise<void> {
  deps.metrics.run(e.kind, e.status, e.durationMs / 1000);
  try {
    await insertAudit(deps.pool, e);
  } catch (err) {
    deps.log.error({ err: { name: (err as Error).name } }, "audit write failed");
  }
}
