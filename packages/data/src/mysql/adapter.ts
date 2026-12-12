import { capabilitiesSubset } from "../capabilities.js";
import { compileQuery } from "../compile.js";
import { DataError } from "../errors.js";
import type { Capabilities, CompileOptions, Compiled, Connection, DataSourceAdapter, Estimate, EstimateOptions, IntrospectOptions, Limits, QueryResult, Schema } from "../types.js";
import {
  MysqlConnection, checkDatabase, estimateQuery, executeOn, flavorOf, isMysqlConnection, openPool, poolOptions, type MysqlConfig,
} from "./connection.js";
import { mysqlDialect } from "./dialect.js";
import { mapMysqlError } from "./errors.js";
import { introspect, readValues, uniqueColumns } from "./introspect.js";
import { parseMysqlUrl } from "./tls.js";

const DEFAULT_MAX_CONNECTIONS = 4;

/** The same aggregations, operators and buckets as the Postgres adapter, so the text of the model prompt does not depend on the source type. */
export const mysqlCapabilities: Capabilities = Object.freeze({
  aggregations: Object.freeze(["count", "count_distinct", "sum", "avg", "min", "max"]) as unknown as string[],
  operators: Object.freeze([
    "eq", "neq", "gt", "gte", "lt", "lte", "contains", "starts_with", "in", "not_in", "between", "is_null", "is_not_null",
  ]) as unknown as string[],
  buckets: Object.freeze(["hour", "day", "week", "month", "quarter", "year"]) as unknown as string[],
  features: Object.freeze({ ilike: true, percentile: false, windowFunctions: true }),
}) as Capabilities;

function validConfig(config: unknown): { url: string; ca?: string; maxConnections: number } {
  const bad = (m: string) => new DataError("invalid_config", m);
  if (typeof config !== "object" || config === null || Array.isArray(config)) throw bad("The configuration must be an object.");
  const c = config as Record<string, unknown>;
  for (const k of Object.keys(c)) if (k !== "url" && k !== "schema" && k !== "ca" && k !== "maxConnections") throw bad(`Unknown configuration key ${k}.`);
  if (typeof c["url"] !== "string") throw bad("The url must be a string.");
  if (c["schema"] !== undefined && typeof c["schema"] !== "string") throw bad("The schema must be a string.");
  if (c["ca"] !== undefined && typeof c["ca"] !== "string") throw bad("The ca must be a string.");
  const max = c["maxConnections"] === undefined ? DEFAULT_MAX_CONNECTIONS : c["maxConnections"];
  if (typeof max !== "number" || !Number.isInteger(max) || max < 1 || max > 100) throw bad("The maxConnections must be an integer from 1 to 100.");
  return { url: c["url"], maxConnections: max, ...(typeof c["ca"] === "string" ? { ca: c["ca"] } : {}) };
}

export function createMysqlAdapter(options?: { capabilities?: Capabilities }): DataSourceAdapter<MysqlConfig> {
  const capabilities = options?.capabilities === undefined ? mysqlCapabilities : capabilitiesSubset(options.capabilities, mysqlCapabilities, "MySQL");
  const own = (conn: Connection): MysqlConnection => {
    if (!isMysqlConnection(conn)) throw new DataError("invalid_config", "The connection is not a MySQL connection.");
    return conn;
  };
  return {
    type: "mysql",
    capabilities,
    async connect(config: MysqlConfig): Promise<Connection> {
      const { url, ca, maxConnections } = validConfig(config);
      const database = parseMysqlUrl(url).database;
      // the schema is the database: it is either absent or the database of the URL
      if ((config as { schema?: string }).schema !== undefined && (config as { schema?: string }).schema !== database)
        throw new DataError("invalid_config", "The schema must be the database of the url.");
      const opts = poolOptions(url, ca, maxConnections);
      const { pool, sessions } = openPool(opts);
      (pool as unknown as NodeJS.EventEmitter).on("error", () => undefined);
      try {
        const { version, visible } = await checkDatabase(pool, sessions, database);
        if (!visible) {
          await pool.end().catch(() => undefined);
          throw new DataError("invalid_config", "The database does not exist or the account cannot see it.", { details: { reason: "schema_missing" } });
        }
        return new MysqlConnection(pool, opts, database, flavorOf(version), version, sessions);
      } catch (err) {
        for (const s of sessions) s.destroy(); // a connect that timed out leaves its socket open
        // ending the pool of a server that stopped answering must not hold the rejection back
        await Promise.race([pool.end().catch(() => undefined), new Promise((r) => setTimeout(r, 2000))]);
        throw err instanceof DataError ? err : mapMysqlError(err, "connection_failed");
      }
    },
    introspect: (conn: Connection, opts?: IntrospectOptions): Promise<Schema> => introspect(own(conn), opts),
    uniqueColumns: (conn, table) => uniqueColumns(own(conn), table),
    readValues: (conn, table, column, options) => readValues(own(conn), table, column, options?.timeoutMs, options?.rows),
    compile: (spec: unknown, schema: Schema, opts?: CompileOptions): Compiled => compileQuery(spec, schema, capabilities, opts, mysqlDialect),
    execute: (conn: Connection, compiled: Compiled, limits: Limits): Promise<QueryResult> => executeOn(own(conn), compiled, limits),
    describeSession: (conn: Connection) => own(conn).describeSession(),
    estimate: (conn: Connection, compiled: Compiled, opts: EstimateOptions): Promise<Estimate> => estimateQuery(own(conn), compiled, opts),
  };
}
