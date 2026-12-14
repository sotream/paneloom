import type net from "node:net";
import pg from "pg";
import { assertSingleSelect } from "../check-sql.js";
import { isCompiled } from "../compile.js";
import { DataError, type DataErrorCode } from "../errors.js";
import type { Compiled, Connection, Estimate, EstimateOptions, Guard, GuardEvent, JsonValue, Limits, QueryResult } from "../types.js";
import { parsePlan } from "./plan.js";
import { parseUrlParts, sslOption, validateCaCertificate, type ConnectionReason } from "./tls.js";
import { types } from "./values.js";

/** `maxConnections` bounds the sessions the pool opens (1 to 100, default 4); `ca` is a CA certificate (PEM) for `verify-full`. */
export type PostgresConfig = { url: string; schema?: string; ca?: string; maxConnections?: number };
export type PostgresSessionInfo = {
  defaultTransactionReadOnly: boolean;
  transactionReadOnly: boolean;
  timezone: string;
  searchPath: string;
  applicationName: string;
  role: string;
  roleWritable: boolean;
  /** Superuser, a write privilege on a table of the schema, or a member of a server-file role: refused by the service. */
  roleCanChangeData: boolean;
  /** `CREATE` on the schema or the database: a warning only. */
  roleCanCreate: boolean;
  serverVersion: string;
};

const STARTUP_OPTIONS =
  "-c default_transaction_read_only=on -c timezone=UTC -c search_path=pg_catalog -c idle_in_transaction_session_timeout=60000";
export type PgClientConfig = pg.ClientConfig;

/**
 * The driver's settings from the URL's parts, given one by one: nothing is passed as a `connectionString` (the driver would parse it,
 * read the files that `sslrootcert`, `sslcert` and `sslkey` name, and let it override `ssl`), and every value is explicit so the driver
 * reads no `PG*` variable and no `.pgpass`. The password is a function that returns a string, never `undefined`. `ssl` holds only
 * `rejectUnauthorized` and, when given, `ca`. Only the `sslmode` of the query is read.
 */
export function clientConfig(url: string, ca?: string): PgClientConfig {
  const p = parseUrlParts(url);
  const trusted = ca === undefined ? undefined : validateCaCertificate(ca);
  return {
    host: p.host,
    port: p.port,
    user: p.user,
    database: p.database,
    password: () => p.password,
    ssl: sslOption(p.sslmode, trusted),
    application_name: "paneloom-source",
    options: STARTUP_OPTIONS,
    client_encoding: "UTF8",
    sslnegotiation: "postgres",
    connectionTimeoutMillis: 10_000,
    // a silent network path ends the socket instead of leaving a session that never answers
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    types,
  };
}

const NETWORK_CODES = new Set(["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH", "ETIMEDOUT", "ECONNRESET"]);
const CERTIFICATE_CODES = new Set([
  "DEPTH_ZERO_SELF_SIGNED_CERT", "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "CERT_HAS_EXPIRED", "CERT_NOT_YET_VALID", "CERT_UNTRUSTED", "CERT_REVOKED", "ERR_TLS_CERT_ALTNAME_INVALID",
]);

/**
 * Why a connection failed, from the driver error's `code` and, to tell an SSL refusal from a wrong password and the two driver-worded
 * cases, its text. The text is only read here; nothing of it is forwarded.
 */
export function connectionReason(err: unknown): ConnectionReason {
  const code = (err as { code?: unknown } | null)?.code;
  const text = String((err as { message?: unknown } | null)?.message ?? "");
  if (/does not support SSL connections/i.test(text)) return "ssl_unsupported";
  if (typeof code === "string") {
    if (CERTIFICATE_CODES.has(code)) return "certificate_untrusted";
    // EPROTO is how Node reports an OpenSSL handshake failure (wrong version number, bad record, alert); the text names the library
    if (/^ERR_(SSL|OSSL)_/.test(code) || code === "EPROTO") return "ssl_failed";
    if (NETWORK_CODES.has(code)) return "host_unreachable";
    if (code === "28000" || code === "28P01") return /no encryption|SSL off|SSL\/TLS required/i.test(text) ? "ssl_required" : "auth_failed";
    if (code === "3D000") return "database_missing";
    if (code === "42501") return "auth_failed";
  }
  if (/error establishing an SSL connection|SSL routines|ssl\/tls alert|tlsv1 alert|ssl3_|wrong version number/i.test(text)) return "ssl_failed";
  // the driver's own connect timeout (it has no code)
  if (/timeout expired|timeout exceeded when trying to connect/i.test(text)) return "host_unreachable";
  return "other";
}

export function mapPgError(err: unknown, fallback: DataErrorCode = "execution_failed"): DataError {
  if (err instanceof DataError) return err;
  const code = (err as { code?: unknown } | null)?.code;
  // a failure to connect carries its reason (the callers that connect pass `connection_failed` as the fallback)
  const details = (): { details: { reason: ConnectionReason } } | Record<string, never> =>
    fallback === "connection_failed" ? { details: { reason: connectionReason(err) } } : {};
  if (typeof code === "string" && /^(?=.*[0-9])[0-9A-Z]{5}$/.test(code)) {
    const message = String((err as { message?: unknown }).message ?? "");
    if (code === "25006" || (code === "25001" && /read-write/.test(message))) return new DataError("read_only_violation", "The statement would write in a read-only transaction.", { sqlState: code });
    if (code === "42501") return new DataError("permission_denied", "The role has no permission for this.", { sqlState: code, ...details() });
    if (code === "57014") return new DataError("timeout", "The query was cancelled.", { sqlState: code });
    if (code.startsWith("08") || code === "57P01" || code === "57P02" || code === "57P03" || code.startsWith("28"))
      return new DataError("connection_failed", "The data source connection failed.", { sqlState: code, details: { reason: connectionReason(err) } });
    return new DataError(fallback, "The data source rejected the statement.", { sqlState: code, ...details() });
  }
  return new DataError("connection_failed", "The data source connection failed.", { details: { reason: connectionReason(err) } });
}

function validateLimits(limits: unknown): Limits {
  const l = limits as Partial<Limits> | null | undefined;
  const int = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
  if (typeof l !== "object" || l === null || !int(l.timeoutMs, 1, 600_000) || !int(l.maxRows, 1, 100_000))
    throw new DataError("invalid_limits", "The limits are not valid.");
  const g = (l as { guard?: unknown }).guard as Partial<Guard> | undefined;
  if (g !== undefined && (typeof g !== "object" || g === null || !int(g.maxCost, 0, 1e12) || !int(g.maxRows, 0, 1e12) || !int(g.explainTimeoutMs, 1, 10_000) || (g.nodes !== undefined && typeof g.nodes !== "boolean")))
    throw new DataError("invalid_limits", "The limits are not valid.");
  if (l.onGuard !== undefined && typeof l.onGuard !== "function") throw new DataError("invalid_limits", "The limits are not valid.");
  return l as Limits;
}

/** After `statement_timeout` and the cancel request, how long a query may still wait for the server before its socket is destroyed. */
const HARD_GRACE_MS = 5000;
/** After an abort, how long a query may wait for the server to confirm the cancel before its socket is destroyed. */
const ABORT_GRACE_MS = 2000;
/** The longest a session read (introspection, `describeSession`) or the connect check may take in all. */
export const SESSION_HARD_MS = 60_000;
export const CONNECT_CHECK_MS = 10_000;
/** The longest a ROLLBACK or a cancel request may take. */
const CLEANUP_MS = 5000;

/** Closes the socket of a client at once. A server that stopped answering never answers a polite `end()`. */
export function destroySocket(client: pg.ClientBase): void {
  (client as unknown as { connection?: { stream?: { destroy(): void } } }).connection?.stream?.destroy();
}

type State = { pool: pg.Pool; namespace: string; cancelConfig: PgClientConfig; closed: boolean; clients: Set<pg.Client> };
const states = new WeakMap<object, State>();

const stateOf = (conn: unknown): State => {
  const st = typeof conn === "object" && conn !== null ? states.get(conn) : undefined;
  if (!st) throw new DataError("invalid_config", "The connection is not a Postgres connection.");
  return st;
};

export class PostgresConnection implements Connection {
  readonly adapterType = "postgres";

  constructor(pool: pg.Pool, namespace: string, cancelConfig: PgClientConfig, clients: Set<pg.Client> = new Set()) {
    states.set(this, { pool, namespace, cancelConfig, closed: false, clients });
  }

  /** Cuts every socket of the pool at once, for a caller whose deadline has passed; `close()` then ends the pool. */
  destroy(): void {
    for (const c of stateOf(this).clients) destroySocket(c);
  }

  async close(): Promise<void> {
    const st = stateOf(this);
    if (st.closed) return;
    st.closed = true;
    await st.pool.end().catch(() => undefined);
  }

  describeSession(): Promise<PostgresSessionInfo> {
    return describeSession(this);
  }
}

/**
 * A pool whose clients are listed in `clients` until their socket is gone. The pool drops a client that timed out while connecting without closing
 * its socket (a server that never answers keeps the connection open), so the list lets the caller destroy it.
 */
export function trackedPool(cfg: PgClientConfig, max: number | undefined): { pool: pg.Pool; clients: Set<pg.Client> } {
  const clients = new Set<pg.Client>();
  class Tracked extends pg.Client {
    constructor(c?: string | pg.ClientConfig) {
      super(c);
      clients.add(this);
      // a stalled peer gets a reset, not a polite FIN it may never read, so its listener sees the connection end
      const sock = (this as unknown as { connection: { stream: net.Socket } }).connection.stream;
      const plain = sock.destroy.bind(sock);
      let resetting = false;
      sock.destroy = (e?: Error) => {
        if (resetting || sock.destroyed) return plain(e);
        resetting = true; // resetAndDestroy calls destroy itself
        sock.resetAndDestroy();
        if (e) sock.emit("error", e);
        return sock;
      };
      // a client ended by the pool's connect timeout still has its socket open: it stays listed until the socket is gone
      this.once("end", () => {
        if ((this as unknown as { connection?: { stream?: { destroyed?: boolean } } }).connection?.stream?.destroyed) clients.delete(this);
      });
    }
  }
  return { pool: new pg.Pool({ ...cfg, max, Client: Tracked }), clients };
}

export const isPostgresConnection = (conn: unknown): conn is PostgresConnection => typeof conn === "object" && conn !== null && states.has(conn);
export const namespaceOf = (conn: unknown): string => stateOf(conn).namespace;
export function assertOpen(conn: unknown): void {
  if (stateOf(conn).closed) throw new DataError("connection_closed", "The connection is closed.");
}

/**
 * Runs `fn` in a transaction on a pooled session; always rolls back (unless `commit`), always releases. Internal.
 * Gives up after `hardMs`: the socket is destroyed and the call rejects with `timeout`, whatever the server does.
 */
export async function withTransaction<T>(
  conn: unknown,
  mode: "READ ONLY" | "READ WRITE",
  fn: (client: pg.PoolClient) => Promise<T>,
  commit = false,
  hardMs = SESSION_HARD_MS,
): Promise<T> {
  assertOpen(conn);
  const st = stateOf(conn);
  let client: pg.PoolClient;
  try {
    client = await st.pool.connect();
  } catch (err) {
    throw st.closed ? new DataError("connection_closed", "The connection is closed.") : mapPgError(err, "connection_failed");
  }
  // a destroyed socket makes the client emit `error`; a checked-out client has no other listener
  const ignore = () => undefined;
  client.on("error", ignore);
  let broken = false;
  let hard: NodeJS.Timeout | undefined;
  const stalled = new Promise<never>((_, reject) => {
    hard = setTimeout(() => {
      broken = true;
      destroySocket(client);
      reject(new DataError("timeout", "The data source did not answer in time."));
    }, hardMs);
  });
  try {
    const work = (async () => {
      await client.query(`BEGIN ${mode}`);
      // After any query the transaction mode can no longer be changed (SET TRANSACTION READ WRITE is refused).
      await client.query("SELECT 1");
      const result = await fn(client);
      if (commit) await client.query("COMMIT");
      return result;
    })();
    work.catch(() => undefined); // when the deadline wins, the late failure of the destroyed session is not reported
    return await Promise.race([work, stalled]);
  } finally {
    clearTimeout(hard);
    if (broken) destroySocket(client);
    else {
      const cleanup = setTimeout(() => destroySocket(client), CLEANUP_MS);
      await client.query("ROLLBACK").catch(() => {
        broken = true;
      });
      clearTimeout(cleanup);
    }
    client.removeListener("error", ignore);
    client.release(broken ? new Error("broken") : undefined);
  }
}

/** True when the server ran the cancel; false when it failed or gave up (the cancel may still land later). */
async function cancelBackend(st: State, pid: number): Promise<boolean> {
  const c = new pg.Client(st.cancelConfig);
  c.on("error", () => undefined);
  const giveUp = setTimeout(() => destroySocket(c), CLEANUP_MS);
  try {
    await c.connect();
    await c.query("SELECT pg_cancel_backend($1)", [pid]);
    return true;
  } catch {
    // best effort: the statement timeout still applies
    return false;
  } finally {
    await c.end().catch(() => undefined);
    clearTimeout(giveUp);
  }
}

/** `EXPLAIN` of the cursor that `execute` declares: a constant, so no option (`ANALYZE`) can ever be sent, and no cursor is created. */
const EXPLAIN_PREFIX = "EXPLAIN (FORMAT JSON) DECLARE paneloom_cursor NO SCROLL CURSOR FOR ";

/** Plans `compiled` in the open transaction of `client` (never runs it), with `timeoutMs` as the statement timeout of the planning alone. */
async function estimateOn(client: pg.PoolClient, compiled: Compiled, timeoutMs: number, nodes: boolean): Promise<Estimate> {
  await client.query("SELECT set_config('statement_timeout', $1, true)", [String(timeoutMs)]);
  const res = await client.query(EXPLAIN_PREFIX + compiled.sql, [...compiled.params]);
  return parsePlan((res.rows[0] as Record<string, unknown> | undefined)?.["QUERY PLAN"], nodes);
}

/** Read-only session with the abort and the hard stop that `execute` and `estimate` share: `fn` runs on the pooled client. */
async function readSession<T>(conn: unknown, signal: AbortSignal | undefined, softMs: number, hardMs: number, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  assertOpen(conn);
  const st = stateOf(conn);
  if (signal?.aborted) throw new DataError("cancelled", "The query was cancelled.");
  let aborted = false;
  return withTransaction(conn, "READ ONLY", async (client) => {
    const pid = (client as unknown as { processID: number }).processID;
    let abortKill: NodeJS.Timeout | undefined;
    // a cancel runs on its own connection and can land after the statement ended: the session goes back to the pool only once every cancel has completed
    const cancels = new Set<Promise<void>>();
    let cut!: () => void;
    const cutOff = new Promise<void>((r) => (cut = r)); // the session was destroyed: it never returns to the pool, so no cancel can reach a later query
    const cancel = () => {
      // a cancel that was not confirmed may still land: the session is cut off instead of going back to the pool
      const p: Promise<void> = cancelBackend(st, pid)
        .then((ok) => {
          if (!ok) {
            destroySocket(client);
            cut();
          }
        })
        .finally(() => cancels.delete(p));
      cancels.add(p);
    };
    const onAbort = () => {
      aborted = true;
      cancel();
      // a server that does not confirm the cancel is cut off: the query then ends as cancelled
      abortKill = setTimeout(() => {
        destroySocket(client);
        cut();
      }, ABORT_GRACE_MS);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    const backstop = setTimeout(cancel, softMs + 3000);
    try {
      return await fn(client);
    } catch (err) {
      if (aborted) throw new DataError("cancelled", "The query was cancelled.", { sqlState: "57014" });
      throw mapPgError(err);
    } finally {
      clearTimeout(backstop);
      signal?.removeEventListener("abort", onAbort);
      await Promise.race([Promise.all(cancels), cutOff]); // each cancel is bounded by CLEANUP_MS, and `abortKill` cuts a session that does not answer
      clearTimeout(abortKill);
    }
  }, false, hardMs);
}

/** Failures of the estimate that end the run; any other failure lets the query run under its own limits. */
const GUARD_FAILS_CLOSED = new Set<DataErrorCode>(["timeout", "cancelled", "permission_denied", "connection_failed", "connection_closed", "too_expensive"]);

export async function estimateQuery(conn: unknown, compiled: Compiled, optionsIn: EstimateOptions): Promise<Estimate> {
  const o = optionsIn as Partial<EstimateOptions> | null | undefined;
  const t = o?.timeoutMs;
  if (typeof o !== "object" || o === null || typeof t !== "number" || !Number.isInteger(t) || t < 1 || t > 600_000)
    throw new DataError("invalid_limits", "The options are not valid.");
  assertOpen(conn);
  if (!isCompiled(compiled)) throw new DataError("invalid_compiled", "The query was not produced by compile.");
  assertSingleSelect(compiled.sql);
  return readSession(conn, o.signal, t, t + HARD_GRACE_MS, (client) => estimateOn(client, compiled, t, o.nodes === true));
}

export async function executeOn(conn: unknown, compiled: Compiled, limitsIn: Limits): Promise<QueryResult> {
  const limits = validateLimits(limitsIn);
  assertOpen(conn);
  if (limits.signal?.aborted) throw new DataError("cancelled", "The query was cancelled.");
  if (!isCompiled(compiled)) throw new DataError("invalid_compiled", "The query was not produced by compile.");
  assertSingleSelect(compiled.sql);
  const g = limits.guard !== undefined && (limits.guard.maxCost > 0 || limits.guard.maxRows > 0) ? limits.guard : undefined;
  const extra = g ? g.explainTimeoutMs : 0;
  const report = (event: GuardEvent) => {
    try {
      limits.onGuard?.(event);
    } catch {
      // a callback that throws changes nothing
    }
  };

  const started = performance.now();
  return readSession(conn, limits.signal, limits.timeoutMs + extra, limits.timeoutMs + extra + HARD_GRACE_MS, async (client) => {
    if (g) {
      // a savepoint: a failed EXPLAIN that the query may survive does not abort the transaction the DECLARE then uses
      await client.query("SAVEPOINT paneloom_guard");
      try {
        const est = await estimateOn(client, compiled, g.explainTimeoutMs, g.nodes === true);
        await client.query("RELEASE SAVEPOINT paneloom_guard");
        const overRows = g.maxRows > 0 && est.heldRows > g.maxRows;
        const cost = est.totalCost;
        const overCost = g.maxCost > 0 && cost !== undefined && cost > g.maxCost;
        if (overRows || overCost)
          throw new DataError("too_expensive", "The query is expected to be too heavy for the data source.", {
            details: {
              reason: overRows ? "rows" : "cost",
              estimated: Math.round(overRows ? est.heldRows : (cost ?? 0)),
              limit: overRows ? g.maxRows : g.maxCost,
              estimatedCost: Math.round(cost ?? 0),
              estimatedRows: Math.round(est.heldRows),
              ...(g.nodes === true && est.nodes !== undefined && { nodes: est.nodes }),
            },
          });
        report(g.nodes === true && est.nodes !== undefined ? { result: "passed", nodes: est.nodes } : { result: "passed" });
      } catch (err) {
        const e = mapPgError(err);
        if (GUARD_FAILS_CLOSED.has(e.code)) throw e;
        await client.query("ROLLBACK TO SAVEPOINT paneloom_guard");
        report({ result: "unavailable", reason: e.code === "estimate_unavailable" ? String(e.details?.["reason"]) : (e.sqlState ?? "unknown") });
      }
    }
    await client.query("SELECT set_config('statement_timeout', $1, true)", [String(limits.timeoutMs)]);
    await client.query(`DECLARE paneloom_cursor NO SCROLL CURSOR FOR ${compiled.sql}`, [...compiled.params]);
    const res = await client.query(`FETCH FORWARD ${limits.maxRows + 1} FROM paneloom_cursor`);
    const all = res.rows as Record<string, JsonValue>[];
    const rows = all.slice(0, limits.maxRows).map((r) => {
      const o: Record<string, JsonValue> = {};
      for (const c of compiled.columns) o[c.alias] = r[c.alias] ?? null;
      return o;
    });
    return {
      columns: compiled.columns.map((c) => ({ ...c })),
      rows,
      rowCount: rows.length,
      truncated: all.length > limits.maxRows,
      durationMs: Math.max(0, performance.now() - started),
    };
  });
}

async function describeSession(conn: unknown): Promise<PostgresSessionInfo> {
  const namespace = stateOf(conn).namespace;
  try {
    return await withTransaction(conn, "READ ONLY", async (client) => {
      const { rows } = await client.query(
        `SELECT current_setting('default_transaction_read_only') AS d, current_setting('transaction_read_only') AS t,
                current_setting('TimeZone') AS tz, current_setting('search_path') AS sp, current_setting('application_name') AS an,
                current_user AS role, current_setting('server_version') AS v,
                (EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND rolsuper)
                 OR has_schema_privilege(current_user, $1, 'CREATE')
                 OR has_database_privilege(current_user, current_database(), 'CREATE')
                 OR EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                            WHERE n.nspname = $1 AND c.relkind IN ('r', 'p')
                              AND (has_table_privilege(c.oid, 'INSERT') OR has_table_privilege(c.oid, 'UPDATE')
                                   OR has_table_privilege(c.oid, 'DELETE') OR has_table_privilege(c.oid, 'TRUNCATE')))) AS w,
                (EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND rolsuper)
                 OR pg_has_role(current_user, 'pg_read_server_files', 'MEMBER')
                 OR pg_has_role(current_user, 'pg_write_server_files', 'MEMBER')
                 OR pg_has_role(current_user, 'pg_execute_server_program', 'MEMBER')
                 OR EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                            WHERE n.nspname = $1 AND c.relkind IN ('r', 'p')
                              AND (has_table_privilege(c.oid, 'INSERT') OR has_table_privilege(c.oid, 'UPDATE')
                                   OR has_table_privilege(c.oid, 'DELETE') OR has_table_privilege(c.oid, 'TRUNCATE')))) AS cd,
                (has_schema_privilege(current_user, $1, 'CREATE') OR has_database_privilege(current_user, current_database(), 'CREATE')) AS cc`,
        [namespace],
      );
      const r = rows[0] as Record<string, string | boolean>;
      return {
        defaultTransactionReadOnly: r["d"] === "on",
        transactionReadOnly: r["t"] === "on",
        timezone: String(r["tz"]),
        searchPath: String(r["sp"]),
        applicationName: String(r["an"]),
        role: String(r["role"]),
        roleWritable: r["w"] === true,
        roleCanChangeData: r["cd"] === true,
        roleCanCreate: r["cc"] === true,
        serverVersion: String(r["v"]),
      };
    });
  } catch (err) {
    throw mapPgError(err);
  }
}
