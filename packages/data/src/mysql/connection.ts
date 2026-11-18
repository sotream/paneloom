import mysql from "mysql2/promise";
import { assertSingleSelect, countMysqlPlaceholders } from "../check-sql.js";
import { isCompiled } from "../compile.js";
import { DataError, type DataErrorCode } from "../errors.js";
import type { Compiled, Connection, Estimate, EstimateOptions, Guard, GuardEvent, Limits, QueryResult, SessionInfo } from "../types.js";
import { parseMysqlEstimate } from "./estimate.js";
import { mapMysqlError } from "./errors.js";
import { GrantsUnreadable, mariadbRole, mysqlRoles, quoteIdent, readGrants } from "./grants.js";
import { parseMysqlUrl, sslOption, validateCaCertificate } from "./tls.js";
import { mapValue } from "./values.js";

/** `maxConnections` bounds the sessions the pool opens (1 to 100, default 4); `ca` is a CA certificate (PEM) for `verify-full`. `schema`, when given, is the database of the URL. */
export type MysqlConfig = { url: string; schema?: string; ca?: string; maxConnections?: number };
export type Flavor = "mysql" | "mariadb";
export type MysqlSessionInfo = SessionInfo & {
  flavor: Flavor;
  transactionReadOnly: boolean;
  timezone: string;
  sqlMode: string;
};

type Row = Record<string, unknown>;
type Session = mysql.PoolConnection;
type Options = mysql.PoolOptions;

const SQL_MODE = "ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION";
/** After the statement time and the kill, how long a query may still wait for the server before its socket is destroyed. */
const HARD_GRACE_MS = 5000;
/** After an abort, how long a query may wait for the server to confirm the kill before its socket is destroyed. */
const ABORT_GRACE_MS = 2000;
export const SESSION_HARD_MS = 60_000;
export const CONNECT_CHECK_MS = 10_000;
const CLEANUP_MS = 5000;

/**
 * The driver's settings from the URL's parts, given one by one. The driver is never given a URL string (it would apply a query's parameters
 * as options) and reads no `MYSQL_*` variable and no option file. `LOCAL_FILES` is removed from the client flags and no `infileStreamFactory`
 * is set, so a server that asks for a local file gets nothing; `IGNORE_SPACE` is removed so the server reads the SQL the way the check does.
 * Dates, large numbers, decimals and JSON come back as strings: the adapter maps values itself by the logical type of the column.
 */
export function poolOptions(url: string, ca: string | undefined, max: number): Options {
  const p = parseMysqlUrl(url);
  const trusted = ca === undefined ? undefined : validateCaCertificate(ca);
  const ssl = sslOption(p.sslmode, trusted);
  return {
    host: p.host,
    port: p.port,
    user: p.user,
    password: p.password,
    database: p.database,
    ...(ssl === false ? {} : { ssl }),
    multipleStatements: false,
    flags: ["-LOCAL_FILES", "-IGNORE_SPACE"],
    namedPlaceholders: false,
    charset: "utf8mb4",
    connectTimeout: 10_000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10_000,
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    decimalNumbers: false,
    jsonStrings: true,
    timezone: "Z",
    // the driver keeps every statement it prepared until this many; the server's own limit (max_prepared_stmt_count) is shared by all clients
    maxPreparedStatements: 50,
    connectionLimit: max,
    waitForConnections: true,
    queueLimit: 0,
  };
}

type State = { pool: mysql.Pool; options: Options; database: string; flavor: Flavor; version: string; closed: boolean; sessions: Set<Session> };
const states = new WeakMap<object, State>();
const stateOf = (conn: unknown): State => {
  const st = typeof conn === "object" && conn !== null ? states.get(conn) : undefined;
  if (!st) throw new DataError("invalid_config", "The connection is not a MySQL connection.");
  return st;
};

export class MysqlConnection implements Connection {
  readonly adapterType = "mysql";

  constructor(pool: mysql.Pool, options: Options, database: string, flavor: Flavor, version: string, sessions: Set<Session>) {
    states.set(this, { pool, options, database, flavor, version, closed: false, sessions });
  }

  /** Cuts every socket of the pool at once, for a caller whose deadline has passed; `close()` then ends the pool. */
  destroy(): void {
    for (const s of stateOf(this).sessions) s.destroy();
  }

  async close(): Promise<void> {
    const st = stateOf(this);
    if (st.closed) return;
    st.closed = true;
    await st.pool.end().catch(() => undefined);
  }

  describeSession(): Promise<MysqlSessionInfo> {
    return describeSession(this);
  }
}

export const isMysqlConnection = (conn: unknown): conn is MysqlConnection => typeof conn === "object" && conn !== null && states.has(conn);
function assertOpen(conn: unknown): State {
  const st = stateOf(conn);
  if (st.closed) throw new DataError("connection_closed", "The connection is closed.");
  return st;
}

/** `MariaDB` anywhere in the version text (MariaDB can prefix `5.5.5-`) is the flavor `mariadb`. */
export const flavorOf = (version: string): Flavor => (/mariadb/i.test(version) ? "mariadb" : "mysql");

/** The pool for `connect`: its sessions are listed in `sessions` until they are gone, so a caller whose deadline passed can destroy them. */
export function openPool(options: Options): { pool: mysql.Pool; sessions: Set<Session> } {
  const pool = mysql.createPool(options);
  const sessions = new Set<Session>();
  pool.on("connection", (c) => {
    c.on("error", () => undefined);
  });
  return { pool, sessions };
}

/**
 * The connect check: the version and the visibility of the database. The whole of it, the wait for a session included, has one hard deadline of
 * `CONNECT_CHECK_MS`: a server that stops answering after the handshake never answers the query, and the driver does not reject a pending
 * query when its socket is destroyed, so the deadline rejects by itself and destroys the session.
 */
export async function checkDatabase(pool: mysql.Pool, sessions: Set<Session>, database: string): Promise<{ version: string; visible: boolean }> {
  let expired = false;
  let c: Session | undefined;
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      expired = true;
      c?.destroy();
      reject(new DataError("connection_failed", "The data source connection failed.", { details: { reason: "other" } }));
    }, CONNECT_CHECK_MS);
  });
  const work = (async () => {
    const got = await pool.getConnection();
    c = got;
    sessions.add(got);
    got.on("error", () => undefined);
    if (expired) {
      got.destroy(); // the deadline passed while the session was being made
      throw new DataError("connection_failed", "The data source connection failed.", { details: { reason: "other" } });
    }
    const [v] = await got.query<mysql.RowDataPacket[]>("SELECT VERSION() AS v");
    const [s] = await got.execute<mysql.RowDataPacket[]>("SELECT 1 AS ok FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?", [database]);
    return { version: String(v[0]?.["v"] ?? ""), visible: s.length > 0 };
  })();
  work.catch(() => undefined); // when the deadline wins, the late failure of the destroyed session is not reported
  let broken = true;
  try {
    const r = await Promise.race([work, deadline]);
    broken = false;
    return r;
  } finally {
    clearTimeout(timer);
    if (c) {
      sessions.delete(c);
      if (broken || expired) c.destroy();
      else c.release();
    }
  }
}

const secondsText = (ms: number) => (ms / 1000).toFixed(3);

/** The statement time of the session: milliseconds on MySQL, decimal seconds on MariaDB. The value is a validated integer written by the adapter. */
const statementTimeSql = (flavor: Flavor, ms: number) =>
  flavor === "mariadb" ? `SET SESSION max_statement_time = ${secondsText(ms)}` : `SET SESSION max_execution_time = ${Math.trunc(ms)}`;

/** The session statements, sent together and awaited together. If one fails the caller destroys the session. */
async function setUp(c: Session, flavor: Flavor, statementMs: number): Promise<void> {
  const statements = [
    "SET SESSION TRANSACTION READ ONLY",
    "SET SESSION time_zone = '+00:00'",
    `SET SESSION sql_mode = '${SQL_MODE}'`,
    `SET SESSION lock_wait_timeout = ${Math.max(1, Math.ceil(statementMs / 1000))}`,
    statementTimeSql(flavor, statementMs),
  ];
  await Promise.all(statements.map((s) => c.query(s)));
}

/** `KILL QUERY` on a second connection with the same settings; the thread id is the integer the driver reports. Best effort. */
async function killQuery(st: State, threadId: number): Promise<void> {
  if (!Number.isInteger(threadId) || threadId < 1) return;
  let c: mysql.Connection | undefined;
  const giveUp = setTimeout(() => c?.destroy(), CLEANUP_MS);
  try {
    c = await mysql.createConnection({ ...st.options, connectionLimit: undefined, maxPreparedStatements: 0 } as mysql.ConnectionOptions);
    c.on("error", () => undefined);
    await c.query(`KILL QUERY ${threadId}`);
  } catch {
    // best effort: the statement time still applies
  } finally {
    clearTimeout(giveUp);
    c?.destroy();
  }
}

/**
 * A pooled session, or `cancelled` at once when the signal fires while the pool is still waiting (for a slot or for the handshake). A session that
 * arrives after that is destroyed, never used and never returned to the pool; destroying it frees its slot.
 */
function checkout(pool: mysql.Pool, signal: AbortSignal | undefined): Promise<Session> {
  const got = pool.getConnection();
  if (signal === undefined) return got;
  return new Promise<Session>((resolve, reject) => {
    const onAbort = () => reject(new DataError("cancelled", "The query was cancelled.", { sqlState: "70100" }));
    signal.addEventListener("abort", onAbort, { once: true });
    got.then(
      (c) => {
        signal.removeEventListener("abort", onAbort);
        if (signal.aborted) c.destroy();
        else resolve(c);
      },
      (err: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

type Work<T> = (c: Session, ctl: { killed(): void; aborted(): boolean }) => Promise<T>;

/**
 * Runs `fn` on a pooled session in `START TRANSACTION READ ONLY` after the setup; always rolls back; always releases. Gives up after `hardMs`: the socket
 * is destroyed and the call rejects with `timeout`, whatever the server does. An abort sends `KILL QUERY` from a second connection; a session that was
 * the target of a kill is destroyed, never returned to the pool, because the kill can land after the statement ended. An abort before the query is
 * sent (the session setup, `START TRANSACTION`) has nothing to kill: the session is destroyed at once and the call rejects with `cancelled`.
 */
async function readSession<T>(
  conn: unknown,
  opts: { signal?: AbortSignal | undefined; statementMs: number; softMs: number; hardMs: number; commit?: boolean; readOnlyTransaction?: boolean },
  fn: Work<T>,
): Promise<T> {
  const st = assertOpen(conn);
  if (opts.signal?.aborted) throw new DataError("cancelled", "The query was cancelled.");
  let c: Session;
  try {
    c = await checkout(st.pool, opts.signal);
  } catch (err) {
    if (err instanceof DataError && err.code === "cancelled") throw err;
    throw st.closed ? new DataError("connection_closed", "The connection is closed.") : mapMysqlError(err, "connection_failed");
  }
  st.sessions.add(c);
  const ignore = () => undefined;
  c.on("error", ignore);
  let broken = false;
  let killed = false;
  let aborted = false;
  const timers: NodeJS.Timeout[] = [];
  const stalled = new Promise<never>((_, reject) => {
    timers.push(
      setTimeout(() => {
        broken = true;
        c.destroy();
        reject(new DataError("timeout", "The data source did not answer in time."));
      }, opts.hardMs),
    );
  });
  const kill = () => {
    killed = true;
    void killQuery(st, c.threadId);
  };
  // until the query is sent, the server has nothing to kill: the pending setup statement or START TRANSACTION is not answered by a KILL QUERY
  let preQuery = true;
  let rejectEarly: (e: Error) => void = () => undefined;
  const early = new Promise<never>((_, reject) => (rejectEarly = reject));
  const onAbort = () => {
    aborted = true;
    if (preQuery) {
      broken = true; // never returned to the pool; destroying it frees the pool's slot
      c.destroy();
      rejectEarly(new DataError("cancelled", "The query was cancelled.", { sqlState: "70100" }));
      return;
    }
    kill();
    // a server that does not confirm the kill is cut off: the query then ends as cancelled
    timers.push(setTimeout(() => c.destroy(), ABORT_GRACE_MS));
  };
  opts.signal?.addEventListener("abort", onAbort, { once: true });
  timers.push(setTimeout(kill, opts.softMs + 3000));
  try {
    const work = (async () => {
      try {
        await setUp(c, st.flavor, opts.statementMs);
      } catch (err) {
        broken = true; // no query runs on a session whose setup failed
        if (aborted) throw new DataError("cancelled", "The query was cancelled.", { sqlState: "70100" });
        throw mapMysqlError(err);
      }
      // the kill of an abort that arrives now ends this statement, not the query: it is a cancel too, never the driver's error
      await c.query(opts.readOnlyTransaction === false ? "START TRANSACTION" : "START TRANSACTION READ ONLY").catch((err: unknown) => {
        broken = true;
        if (aborted) throw new DataError("cancelled", "The query was cancelled.", { sqlState: "70100" });
        throw mapMysqlError(err);
      });
      preQuery = false;
      try {
        const result = await fn(c, { killed: () => void (killed = true), aborted: () => aborted });
        if (opts.commit === true) await c.query("COMMIT");
        return result;
      } catch (err) {
        if (aborted) throw new DataError("cancelled", "The query was cancelled.", { sqlState: "70100" });
        throw mapMysqlError(err, "execution_failed", aborted);
      }
    })();
    work.catch(() => undefined); // when the deadline wins, the late failure of the destroyed session is not reported
    return await Promise.race([work, stalled, early]);
  } finally {
    for (const t of timers) clearTimeout(t);
    opts.signal?.removeEventListener("abort", onAbort);
    st.sessions.delete(c);
    if (broken || killed) c.destroy();
    else {
      const cleanup = setTimeout(() => c.destroy(), CLEANUP_MS);
      await c.query("ROLLBACK").then(
        () => c.release(),
        () => c.destroy(),
      );
      clearTimeout(cleanup);
    }
    c.removeListener("error", ignore);
  }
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

/** A value for the prepared statement: a boolean is `1` or `0`. */
const bind = (p: unknown): unknown => (typeof p === "boolean" ? (p ? 1 : 0) : p);

function checkCompiled(compiled: Compiled): void {
  if (!isCompiled(compiled)) throw new DataError("invalid_compiled", "The query was not produced by compile.");
  assertSingleSelect(compiled.sql, "mysql");
  if (countMysqlPlaceholders(compiled.sql) !== compiled.params.length) throw new DataError("invalid_compiled", "The query was not produced by compile.");
}

/** `EXPLAIN FORMAT=JSON` as a constant prefix on SQL that `assertSingleSelect` accepted: the statement is never run by the explain. */
const EXPLAIN_PREFIX = "EXPLAIN FORMAT=JSON ";

async function estimateOn(c: Session, flavor: Flavor, compiled: Compiled, nodes: boolean): Promise<Estimate> {
  const [rows] = await c.execute<mysql.RowDataPacket[]>(EXPLAIN_PREFIX + compiled.sql, compiled.params.map(bind) as never);
  const first = (rows as Row[])[0];
  return parseMysqlEstimate(first === undefined ? undefined : Object.values(first)[0], flavor, nodes);
}

/** Failures of the estimate that end the run; any other failure lets the query run under its own limits. */
const GUARD_FAILS_CLOSED = new Set<DataErrorCode>(["timeout", "cancelled", "permission_denied", "connection_failed", "connection_closed", "too_expensive"]);

export async function estimateQuery(conn: unknown, compiled: Compiled, optionsIn: EstimateOptions): Promise<Estimate> {
  const o = optionsIn as Partial<EstimateOptions> | null | undefined;
  const t = o?.timeoutMs;
  if (typeof o !== "object" || o === null || typeof t !== "number" || !Number.isInteger(t) || t < 1 || t > 600_000)
    throw new DataError("invalid_limits", "The options are not valid.");
  const st = assertOpen(conn);
  checkCompiled(compiled);
  return readSession(conn, { signal: o.signal, statementMs: t, softMs: t, hardMs: t + HARD_GRACE_MS }, (c) => estimateOn(c, st.flavor, compiled, o.nodes === true));
}

export async function executeOn(conn: unknown, compiled: Compiled, limitsIn: Limits): Promise<QueryResult> {
  const limits = validateLimits(limitsIn);
  const st = assertOpen(conn);
  if (limits.signal?.aborted) throw new DataError("cancelled", "The query was cancelled.");
  checkCompiled(compiled);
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
  return readSession(
    conn,
    { signal: limits.signal, statementMs: limits.timeoutMs, softMs: limits.timeoutMs + extra, hardMs: limits.timeoutMs + extra + HARD_GRACE_MS },
    async (c, ctl) => {
      if (g) {
        // the explain has its own client-side timer and a kill, as a query has; a failure of a statement does not abort a MySQL transaction
        const timer = setTimeout(() => {
          ctl.killed();
          void killQuery(st, c.threadId);
        }, g.explainTimeoutMs);
        try {
          const est = await estimateOn(c, st.flavor, compiled, g.nodes === true);
          clearTimeout(timer);
          const cost = est.totalCost;
          const overRows = g.maxRows > 0 && est.heldRows > g.maxRows;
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
          clearTimeout(timer);
          const e = mapMysqlError(err);
          if (GUARD_FAILS_CLOSED.has(e.code)) throw e;
          report({ result: "unavailable", reason: e.code === "estimate_unavailable" ? String(e.details?.["reason"]) : (e.sqlState ?? "unknown") });
        }
      }
      const [rows] = await c.execute<mysql.RowDataPacket[]>(compiled.sql, compiled.params.map(bind) as never);
      if (!Array.isArray(rows)) throw new DataError("execution_failed", "The data source rejected the statement.");
      const all = rows as Row[];
      const kept = all.slice(0, limits.maxRows).map((r) => {
        const o: Record<string, ReturnType<typeof mapValue>> = {};
        for (const col of compiled.columns) o[col.alias] = mapValue(r[col.alias], col.type);
        return o;
      });
      return {
        columns: compiled.columns.map((col) => ({ ...col })),
        rows: kept,
        rowCount: kept.length,
        truncated: all.length > limits.maxRows,
        durationMs: Math.max(0, performance.now() - started),
      };
    },
  );
}

/** FOR TESTS ONLY, through `@paneloom/data/testing`: one statement through the real session setup, without the compiler and without the SQL check. */
export async function unsafeExecute(
  conn: unknown,
  sql: string,
  params: unknown[] = [],
  options: { readOnlyTransaction?: boolean; commit?: boolean } = {},
): Promise<{ rows: Record<string, unknown>[]; rowCount: number }> {
  return readSession(
    conn,
    { statementMs: 15_000, softMs: 15_000, hardMs: SESSION_HARD_MS, ...(options.commit === true && { commit: true }), readOnlyTransaction: options.readOnlyTransaction !== false },
    async (c) => {
      const [res] = params.length === 0 ? await c.query<mysql.RowDataPacket[]>(sql) : await c.execute<mysql.RowDataPacket[]>(sql, params.map(bind) as never);
      if (Array.isArray(res)) return { rows: res as Row[], rowCount: res.length };
      return { rows: [], rowCount: Number((res as { affectedRows?: number }).affectedRows ?? 0) };
    },
  );
}

/** The variable that reports the transaction's access mode: `transaction_read_only`, or `tx_read_only` before MariaDB 11.1. */
export function readOnlyVariable(flavor: Flavor, version: string): "transaction_read_only" | "tx_read_only" {
  if (flavor === "mysql") return "transaction_read_only";
  const m = /(\d+)\.(\d+)\.\d+/.exec(version.replace(/^5\.5\.5-/, ""));
  const [major, minor] = m ? [Number(m[1]), Number(m[2])] : [0, 0];
  return major > 11 || (major === 11 && minor >= 1) ? "transaction_read_only" : "tx_read_only";
}

const firstColumn = (rows: unknown): unknown => {
  const r = Array.isArray(rows) ? (rows[0] as Row | undefined) : undefined;
  return r === undefined ? undefined : Object.values(r)[0];
};
const grantLines = (rows: unknown): string[] => (Array.isArray(rows) ? (rows as Row[]).map((r) => String(Object.values(r)[0])) : []);

/** Whether an error is the server's answer (it has an `errno`) and not a lost connection. */
const isServerAnswer = (err: unknown): boolean => typeof (err as { errno?: unknown } | null)?.errno === "number";

async function describeSession(conn: unknown): Promise<MysqlSessionInfo> {
  const st = assertOpen(conn);
  return readSession(conn, { statementMs: 10_000, softMs: 10_000, hardMs: SESSION_HARD_MS }, async (c) => {
    const q = async (sql: string) => (await c.query(sql))[0];
    const version = String(firstColumn(await q("SELECT VERSION()")));
    const flavor = flavorOf(version);
    const role = String(firstColumn(await q("SELECT CURRENT_USER()")));
    const currentRole = firstColumn(await q("SELECT CURRENT_ROLE()"));
    const variable = readOnlyVariable(flavor, version);
    const vars = ((await q(`SELECT @@session.${variable} AS t, @@session.time_zone AS tz, @@session.sql_mode AS m`)) as Row[])[0] ?? {};

    // layer 5: the grants of the account and of its active roles; anything that cannot be read fails closed
    let canChangeData = true;
    let canCreate = false;
    let unverified = true;
    try {
      let lines: string[];
      if (flavor === "mysql") {
        const roles = mysqlRoles(currentRole === null || currentRole === undefined ? "NONE" : String(currentRole));
        const using = roles.length === 0 ? "" : ` USING ${roles.map((r) => `${quoteIdent(r.name)}@${quoteIdent(r.host)}`).join(", ")}`;
        lines = grantLines(await q(`SHOW GRANTS FOR CURRENT_USER()${using}`));
      } else {
        lines = grantLines(await q("SHOW GRANTS FOR CURRENT_USER()"));
        const queue: string[] = [];
        const first = mariadbRole(currentRole === null || currentRole === undefined ? null : String(currentRole));
        if (first !== undefined) queue.push(first);
        const seen = new Set<string>();
        while (queue.length > 0) {
          const role = queue.shift()!;
          if (seen.has(role)) continue;
          if (seen.size >= 16) throw new GrantsUnreadable();
          seen.add(role);
          const roleLines = grantLines(await q(`SHOW GRANTS FOR ${quoteIdent(mariadbRole(role)!)}`));
          lines.push(...roleLines);
          queue.push(...readGrants(roleLines, st.database).roles);
        }
      }
      const r = readGrants(lines, st.database);
      canChangeData = r.canChangeData;
      canCreate = r.canCreate;
      unverified = false;
    } catch (err) {
      if (!(err instanceof GrantsUnreadable) && !isServerAnswer(err)) throw err; // a lost connection is not an account that cannot be read
    }
    return {
      flavor,
      serverVersion: version,
      role,
      transactionReadOnly: vars["t"] === 1 || vars["t"] === "1" || vars["t"] === true,
      timezone: String(vars["tz"] ?? ""),
      sqlMode: String(vars["m"] ?? ""),
      roleWritable: canChangeData || canCreate,
      roleCanChangeData: canChangeData,
      roleCanCreate: canCreate,
      ...(unverified && { roleUnverified: true }),
    };
  });
}

/** A read-only session for the catalog reads of `introspect`: `fn` gets a function that runs fixed SQL with its values (through `execute()`) or none (`query()`). */
export type Reader = {
  /** Fixed text only; values, when given, are bound. */
  run(sql: string, values?: unknown[]): Promise<Row[]>;
  /** Sets the statement time of the following reads. */
  statementTime(ms: number): Promise<void>;
};
export async function inReadSession<T>(conn: unknown, hardMs: number, fn: (r: Reader, database: string) => Promise<T>): Promise<T> {
  const st = assertOpen(conn);
  return readSession(conn, { statementMs: 10_000, softMs: 10_000, hardMs }, async (c) =>
    fn(
      {
        async run(sql, values) {
          const [rows] = values === undefined ? await c.query<mysql.RowDataPacket[]>(sql) : await c.execute<mysql.RowDataPacket[]>(sql, values as never);
          return Array.isArray(rows) ? (rows as Row[]) : [];
        },
        async statementTime(ms) {
          await c.query(statementTimeSql(st.flavor, ms));
        },
      },
      st.database,
    ),
  );
}
