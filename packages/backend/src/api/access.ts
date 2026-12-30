import { isDeepStrictEqual } from "node:util";
import { createHash, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { validateDashboard, type ValidationIssue } from "@paneloom/catalog";
import { DataError, connectionReasons, toSourceSchema, type Connection, type Schema } from "@paneloom/data";
import { decryptSecret, keyringOf, sourceAad } from "../crypto.js";
import type { Actor } from "../auth/roles.js";
import { assertSourceHost, hostOfUrl } from "./connection.js";
import { adapterFor, type ApiDeps, type SourceRow } from "./context.js";
import { SignalCache, signalCache } from "./signals-cache.js";
import { getSettings } from "./store.js";
import { ApiError, SecretError } from "./util.js";

const unreachable: Unreachable = () => new ApiError(502, "source_unreachable", "The data source could not be reached.");

/** The reason of a failed connection, whitelisted: anything the adapter did not name is `other`. */
export const reasonOf = (err: unknown): string => {
  const r = err instanceof DataError ? err.details?.["reason"] : undefined;
  return typeof r === "string" && (connectionReasons as readonly string[]).includes(r) ? r : "other";
};

/** The name of the authentication plugin the adapter named, for the one reason that has it (`auth_unsupported`); only a value that looks like an identifier. */
export const pluginOf = (err: unknown): string | undefined => {
  const p = err instanceof DataError && err.details?.["reason"] === "auth_unsupported" ? err.details["plugin"] : undefined;
  return typeof p === "string" && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(p) ? p : undefined;
};

export type Unreachable = (reason?: string, plugin?: string) => ApiError;

/** Which version of a source a pool was opened for: it changes when the stored address, the CA certificate, the schema or the dataset does. Never the address itself. */
const versionOf = (source: SourceRow, schema: string): string =>
  createHash("sha256").update(`${source.type}\n${source.config_ciphertext ?? ""}\n${source.ca_ciphertext ?? ""}\n${schema}\n${source.dataset_id ?? ""}`).digest("hex");

/**
 * Runs `fn` on the read-only connection of the source. The connection is one bounded pool per source, shared by all
 * runs and closed when the source is deleted or changed, when idle, and on shutdown (see `SourcePools`). Maps data
 * errors the same way everywhere; the reason of a failure to connect goes to `onUnreachable`.
 */
export async function withSource<T>(
  deps: ApiDeps,
  source: SourceRow,
  fn: (conn: Connection) => Promise<T>,
  onUnreachable: Unreachable = unreachable,
): Promise<T> {
  let schema: string;
  let target: () => { url: string; ca?: string };
  if (source.type === "csv") {
    const sandbox = deps.config.sandbox;
    if (!sandbox) throw new ApiError(503, "csv_disabled", "CSV upload is not configured.");
    target = () => ({ url: sandbox.readerUrl });
    schema = `csv_${source.dataset_id}`;
  } else {
    // decrypted only when a pool is opened, and not kept here; each column has its own additional data, so a ciphertext moved
    // between the URL's column and the certificate's column (or between rows) does not open
    target = () => {
      try {
        const url = decryptSecret(keyringOf(deps.config), sourceAad(source.id), source.config_ciphertext ?? "");
        return source.ca_ciphertext === null ? { url } : { url, ca: decryptSecret(keyringOf(deps.config), sourceAad(source.id, "ca"), source.ca_ciphertext) };
      } catch {
        throw new SecretError(source.id);
      }
    };
    schema = source.pg_schema ?? "public";
  }
  const open = async () => {
    try {
      const t = target();
      if (source.type !== "csv") await assertSourceHost(hostOfUrl(source.type as "postgres" | "mysql", t.url), deps.config.sourceAllowedNetworks);
      return await adapterFor(deps, source).connect({ ...t, schema, maxConnections: deps.config.sourcePoolSize });
    } catch (err) {
      if (err instanceof DataError) throw onUnreachable(reasonOf(err), pluginOf(err));
      throw err;
    }
  };
  return deps.pools.use(source.id, versionOf(source, schema), open, async (conn) => {
    try {
      return await fn(conn);
    } catch (err) {
      if (err instanceof DataError && (err.code === "connection_failed" || err.code === "connection_closed")) throw onUnreachable(reasonOf(err), pluginOf(err));
      throw err;
    }
  });
}

export type IntrospectOpts = { samples?: number; values?: boolean; distinct?: boolean; redactColumns?: string[]; relations?: boolean; signals?: boolean };

export async function introspect(deps: ApiDeps, source: SourceRow, opts: IntrospectOpts = {}, onUnreachable?: Unreachable): Promise<Schema> {
  // the data checks are cached per source (3.2a): a miss reads them with the schema and keeps them, a hit reads the schema without them and merges the kept ones
  const key = SignalCache.key(opts.redactColumns);
  const snap = opts.signals === true ? signalCache.take(source.id, key) : undefined;
  const stamp = signalCache.stamp(source.id);
  const schema = await readSchema(deps, source, { ...opts, signals: opts.signals === true && !snap }, onUnreachable);
  if (opts.signals === true) {
    if (snap) signalCache.apply(snap, schema);
    else signalCache.store(source.id, key, schema, stamp);
  }
  // a hint for the source picker: written only when it differs from the stored one (a row not stored yet, as in a connect, has none here and its insert carries it); a store failure never fails the run
  const n = schema.tables.length;
  if (source.type !== "csv" && source.table_count !== undefined && source.table_count !== n) {
    await deps.pool.query("UPDATE sources SET table_count = $2 WHERE id = $1", [source.id, n]).catch(() => deps.log.warn("table count not stored"));
  }
  return schema;
}

/**
 * The schema of the source screen with the value variants (`value-variants`, `?variants=1`): a fresh variants part of the cache is merged by table and column name
 * (no variants query is sent), otherwise they are read with the schema and kept. Not `introspect`: nothing that builds a prompt can ask for them, and a prompt schema never gets them.
 */
export async function introspectWithVariants(deps: ApiDeps, source: SourceRow, opts: Pick<IntrospectOpts, "samples" | "redactColumns">, onUnreachable?: Unreachable): Promise<Schema> {
  const key = SignalCache.key(opts.redactColumns);
  const snap = signalCache.takeVariants(source.id, key);
  const stamp = signalCache.stamp(source.id);
  const schema = await readSchema(deps, source, { ...opts, variants: !snap }, onUnreachable);
  if (snap) signalCache.applyVariants(snap, schema);
  else signalCache.storeVariants(source.id, key, schema, stamp);
  return schema;
}

/** A failed schema read by its code (`sources-api`, Schema read failures); a caller with its own `onUnreachable` (registration, test) gets every code there. */
export function readFailure(deps: Pick<ApiDeps, "log">, source: Pick<SourceRow, "id">, err: DataError, onUnreachable?: Unreachable): unknown {
  if (onUnreachable) return onUnreachable(reasonOf(err), pluginOf(err));
  if (err.code === "cancelled") return err;
  deps.log.warn({ code: err.code, sourceId: source.id }, "schema read failed");
  if (err.code === "connection_failed" || err.code === "connection_closed") return unreachable();
  if (err.code === "timeout") return new ApiError(504, "query_timeout", "The query took too long.");
  return new ApiError(502, "source_error", "The data source returned an error.");
}

function readSchema(deps: ApiDeps, source: SourceRow, opts: IntrospectOpts & { variants?: boolean }, onUnreachable?: Unreachable): Promise<Schema> {
  return withSource(
    deps,
    source,
    async (conn) => {
      try {
        return await adapterFor(deps, source).introspect(conn, {
          redactDefaults: true,
          ...(opts.samples ? { samples: opts.samples } : {}),
          ...(opts.values ? { values: true } : {}),
          ...(opts.distinct ? { distinct: true } : {}),
          ...(opts.relations ? { relations: true } : {}),
          ...(opts.signals ? { signals: true } : {}),
          ...(opts.variants ? { variants: true } : {}),
          // a bare name redacts that column in every table; `table.column` redacts one
          ...(opts.redactColumns?.length ? { redactColumns: opts.redactColumns.map((c) => (c.includes(".") ? c : `*.${c}`)) } : {}),
        });
      } catch (err) {
        if (err instanceof DataError) throw readFailure(deps, source, err, onUnreachable);
        throw err;
      }
    },
    onUnreachable,
  );
}

/** Whether a path that validates or compiles a query reads the foreign keys: `QUERY_MAX_JOINS` is above 0 (at 0 no relation is read, offered or accepted). */
export const wantsRelations = (deps: ApiDeps): boolean => deps.config.queryJoins.maxJoins > 0;

/** Validates a document against the live schema of its source; throws 422 invalid_dashboard.
 *  A widget equal (layout aside) to the one with its id in `previous` is not refused for what the schema no longer has: else one broken widget stops every save. */
export async function checkDocument(deps: ApiDeps, source: SourceRow, doc: unknown, previous?: import("@paneloom/catalog").Dashboard): Promise<import("@paneloom/catalog").Dashboard> {
  // the Settings list of hidden columns applies here too: a hidden column is not in the schema the document is checked against
  const schema = await introspect(deps, source, { redactColumns: (await getSettings(deps.pool)).redactColumns, relations: wantsRelations(deps) });
  const r = validateDashboard(doc, { schema: toSourceSchema(source.key, schema), maxJoins: deps.config.queryJoins.maxJoins });
  if (r.ok) return r.value;
  if (previous) {
    // without a schema only the document's own rules run, so what passes here failed on the schema alone
    const own = validateDashboard(doc);
    if (own.ok) {
      const bare = (w: object): object => ({ ...w, layout: undefined });
      const before = new Map(previous.widgets.map((w) => [w.id, bare(w)]));
      const kept = own.value.widgets.flatMap((w, i) => (isDeepStrictEqual(bare(w), before.get(w.id)) ? [`/widgets/${i}/`] : []));
      if (r.errors.every((e) => kept.some((at) => e.path.startsWith(at)))) return own.value;
    }
  }
  throw new ApiError(422, "invalid_dashboard", "The dashboard is not valid.", { issues: r.errors as ValidationIssue[] });
}

export type AuditEntry = {
  kind: "generate" | "edit" | "run" | "delete" | "chat" | "replace" | "export" | "alert" | "report" | "notify" | "job" | "access" | "settings";
  status: string;
  durationMs: number;
  /** Null for an entry that has no source (a notification, a change of a job). */
  sourceId: string | null;
  dashboardId: string | null;
  widgetId?: string;
  text?: string;
  sql?: string;
  params?: unknown;
  model?: string;
  promptIds?: string[];
  traceId?: string;
  /** `cli` (the `rekey` command) has no id. */
  actor?: ({ kind: Actor["kind"] | "cli"; label: string } & Omit<Partial<Actor>, "kind" | "label">) | null;
  /** The class of the refusal, only with status `rejected`. */
  reason?: "budget_exceeded" | "query_rejected";
};

/** Anything that runs a query: the pool, or a client inside a transaction. */
type Db = { query: (text: string, values: unknown[]) => Promise<unknown> };

/** Inserts one audit row; throws on failure (inside a transaction that must roll back). */
export async function insertAudit(db: Db, e: AuditEntry): Promise<void> {
  await db.query(
    `INSERT INTO audit (id, kind, status, duration_ms, source_id, dashboard_id, widget_id, text, sql, params, model, prompt_ids, trace_id, actor_id, actor_kind, actor_label, reason)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
    [
      randomUUID(), e.kind, e.status, Math.round(e.durationMs), e.sourceId, e.dashboardId, e.widgetId ?? null, e.text ?? null,
      e.sql ?? null, e.params === undefined ? null : JSON.stringify(e.params), e.model ?? null,
      e.promptIds ? JSON.stringify(e.promptIds) : null, e.traceId ?? null,
      e.actor?.id ?? null, e.actor?.kind ?? null, e.actor?.label ?? null, e.status === "rejected" ? e.reason ?? null : null,
    ],
  );
}

/** Runs `work` in one transaction on its own client: COMMIT when it returns, ROLLBACK when it throws. */
export async function inTransaction<T>(pool: ApiDeps["pool"], work: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const out = await work(c);
    await c.query("COMMIT");
    return out;
  } catch (err) {
    await c.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    c.release();
  }
}

/** One audit row; a failure is logged without content and never changes the answer. */
export async function audit(deps: ApiDeps, e: AuditEntry): Promise<void> {
  // a delivery or a change of a job is not a run: it has no query and no duration worth a series
  if (e.kind !== "notify" && e.kind !== "job" && e.kind !== "access" && e.kind !== "settings") deps.metrics.run(e.kind, e.status, e.durationMs / 1000);
  try {
    await insertAudit(deps.pool, e);
  } catch (err) {
    deps.log.error({ err: { name: (err as Error).name } }, "audit write failed");
  }
}
