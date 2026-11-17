import pg from "pg";
import { compileQuery } from "../compile.js";
import { DataError } from "../errors.js";
import type { Capabilities, CompileOptions, Compiled, Connection, DataSourceAdapter, Estimate, EstimateOptions, IntrospectOptions, Limits, QueryResult, Schema } from "../types.js";
import { CONNECT_CHECK_MS, clientConfig, destroySocket, estimateQuery, executeOn, isPostgresConnection, mapPgError, PostgresConnection, trackedPool, type PostgresConfig } from "./connection.js";
import { introspect } from "./introspect.js";

const DEFAULT_MAX_CONNECTIONS = 4;

export const postgresCapabilities: Capabilities = Object.freeze({
  aggregations: Object.freeze(["count", "count_distinct", "sum", "avg", "min", "max"]) as unknown as string[],
  operators: Object.freeze([
    "eq", "neq", "gt", "gte", "lt", "lte", "contains", "starts_with", "in", "not_in", "between", "is_null", "is_not_null",
  ]) as unknown as string[],
  buckets: Object.freeze(["hour", "day", "week", "month", "quarter", "year"]) as unknown as string[],
  features: Object.freeze({ ilike: true, percentile: true, windowFunctions: true }),
}) as Capabilities;

function validConfig(config: unknown): { url: string; schema: string; ca?: string; maxConnections: number } {
  const bad = (m: string) => new DataError("invalid_config", m);
  if (typeof config !== "object" || config === null || Array.isArray(config)) throw bad("The configuration must be an object.");
  const c = config as Record<string, unknown>;
  for (const k of Object.keys(c)) if (k !== "url" && k !== "schema" && k !== "ca" && k !== "maxConnections") throw bad(`Unknown configuration key ${k}.`);
  if (typeof c["url"] !== "string") throw bad("The url must be a string.");
  const schema = c["schema"] ?? "public";
  if (typeof schema !== "string" || schema.length < 1 || schema.length > 63 || schema.includes("\0"))
    throw bad("The schema must be a string of 1 to 63 characters.");
  if (c["ca"] !== undefined && typeof c["ca"] !== "string") throw bad("The ca must be a string.");
  const max = c["maxConnections"] === undefined ? DEFAULT_MAX_CONNECTIONS : c["maxConnections"];
  if (typeof max !== "number" || !Number.isInteger(max) || max < 1 || max > 100) throw bad("The maxConnections must be an integer from 1 to 100.");
  return { url: c["url"], schema, maxConnections: max, ...(typeof c["ca"] === "string" ? { ca: c["ca"] } : {}) };
}

function subset(requested: unknown): Capabilities {
  const bad = () => new DataError("invalid_config", "The capabilities must be a subset of those of the Postgres adapter.");
  if (typeof requested !== "object" || requested === null) throw bad();
  const r = requested as Capabilities;
  const list = (v: unknown, all: readonly string[]) => {
    if (!Array.isArray(v) || !v.every((x) => typeof x === "string" && all.includes(x))) throw bad();
    return [...v] as string[];
  };
  const f = r.features as Capabilities["features"] | undefined;
  if (typeof f !== "object" || f === null) throw bad();
  const feat = (k: keyof Capabilities["features"]) => {
    if (typeof f[k] !== "boolean" || (f[k] && !postgresCapabilities.features[k])) throw bad();
    return f[k];
  };
  return Object.freeze({
    aggregations: list(r.aggregations, postgresCapabilities.aggregations),
    operators: list(r.operators, postgresCapabilities.operators),
    buckets: list(r.buckets, postgresCapabilities.buckets),
    features: Object.freeze({ ilike: feat("ilike"), percentile: feat("percentile"), windowFunctions: feat("windowFunctions") }),
  }) as Capabilities;
}

/** The connect check, cut off after `CONNECT_CHECK_MS` if the server stops answering after the handshake. */
async function checkSchema(pool: pg.Pool, schema: string): Promise<{ rows: unknown[] }> {
  const client = await pool.connect();
  client.on("error", () => undefined);
  let broken = false;
  const giveUp = setTimeout(() => {
    broken = true;
    destroySocket(client);
  }, CONNECT_CHECK_MS);
  try {
    return await client.query("SELECT 1 FROM pg_namespace WHERE nspname = $1 AND has_schema_privilege(oid, 'USAGE')", [schema]);
  } catch (err) {
    broken = true;
    throw err;
  } finally {
    clearTimeout(giveUp);
    client.release(broken ? new Error("broken") : undefined);
  }
}

export function createPostgresAdapter(options?: { capabilities?: Capabilities }): DataSourceAdapter<PostgresConfig> {
  const capabilities = options?.capabilities === undefined ? postgresCapabilities : subset(options.capabilities);
  const own = (conn: Connection): PostgresConnection => {
    if (!isPostgresConnection(conn)) throw new DataError("invalid_config", "The connection is not a Postgres connection.");
    return conn;
  };
  return {
    type: "postgres",
    capabilities,
    async connect(config: PostgresConfig): Promise<Connection> {
      const { url, schema, ca, maxConnections } = validConfig(config);
      const cfg = clientConfig(url, ca);
      const { pool, clients } = trackedPool(cfg, maxConnections);
      pool.on("error", () => undefined);
      try {
        const { rows } = await checkSchema(pool, schema);
        if (rows.length === 0) {
          await pool.end().catch(() => undefined);
          throw new DataError("invalid_config", "The schema does not exist or the role has no USAGE on it.", { details: { reason: "schema_missing" } });
        }
      } catch (err) {
        for (const c of clients) destroySocket(c); // a connect that timed out leaves its socket open
        await pool.end().catch(() => undefined);
        throw err instanceof DataError ? err : mapPgError(err, "connection_failed");
      }
      return new PostgresConnection(pool, schema, cfg, clients);
    },
    introspect: (conn: Connection, opts?: IntrospectOptions): Promise<Schema> => introspect(own(conn), opts),
    compile: (spec: unknown, schema: Schema, options?: CompileOptions): Compiled => compileQuery(spec, schema, capabilities, options),
    execute: (conn: Connection, compiled: Compiled, limits: Limits): Promise<QueryResult> => executeOn(own(conn), compiled, limits),
    estimate: (conn: Connection, compiled: Compiled, options: EstimateOptions): Promise<Estimate> => estimateQuery(own(conn), compiled, options),
  };
}
