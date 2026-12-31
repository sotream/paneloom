import type pg from "pg";
import { DataError, type AdapterRegistry, type DataSourceAdapter, type Schema } from "@paneloom/data";
import type { ModelProvider } from "@paneloom/model";
import type { Config } from "../config.js";
import type { Log } from "../logger.js";
import type { Limits } from "../limits/index.js";
import type { Metrics } from "../metrics.js";
import type { Auth } from "../auth/index.js";
import type { SourcePools } from "./pools.js";

/** The configuration every adapter's `connect` takes. */
export type SourceAdapter = DataSourceAdapter<{ url: string; schema?: string; ca?: string; maxConnections?: number }>;

export interface ApiDeps {
  pool: pg.Pool;
  config: Pick<Config, "authMode" | "authToken" | "secretKey" | "secretKeyPrevious" | "sandbox" | "queryTimeoutMs" | "queryMaxRows" | "queryGuard" | "queryJoins" | "model" | "sourcePoolSize" | "jobs" | "publicUrl" | "resourceAccessDefault" | "sourceAllowedNetworks">;
  limits: Limits;
  auth: Auth;
  metrics: Metrics;
  log: Log;
  provider: ModelProvider;
  /** The adapters by source type; use `adapterFor`. */
  adapter: AdapterRegistry;
  /** One shared pool per source. */
  pools: SourcePools;
  version: string;
  /** A test seam: the senders of a test send (a resolver and a CA for the webhook sender, a fake mail sender). Unset in the service. */
  senders?: import("../jobs/deliver.js").DeliveryDeps["senders"];
}

export type SourceRow = {
  id: string;
  key: string;
  name: string;
  type: "postgres" | "mysql" | "csv";
  config_ciphertext: string | null;
  /** The CA certificate, sealed with the additional data `<id>:ca`; null when the source has none. */
  ca_ciphertext: string | null;
  /** What was found when the source was connected (`role_can_create`); null or empty means nothing. */
  role_warnings: { code: string; schema: string }[] | null;
  /** `mysql` or `mariadb` for a `mysql` source, found when it was connected; null for the other types. */
  flavor: "mysql" | "mariadb" | null;
  /** The schema of a PostgreSQL source, and the database of a MySQL or MariaDB source (which is its schema). */
  pg_schema: string | null;
  dataset_id: string | null;
  dataset: { table: string; rowCount: number; columns: { name: string; type: string }[] } | null;
  currency: string | null;
  /** Tables the role can read, from the last introspection (a hint for the picker); null before one and for CSV. */
  table_count?: number | null;
  created_at: Date;
  /** When the file of a CSV source was last replaced; null or absent when it never was. */
  replaced_at?: Date | null;
  /** Set by every `SELECT *`; optional so a row built in code before it is stored (as a connect does) need not name it. */
  access?: "open" | "restricted";
};

export type SettingsRow = { includeSamples: boolean; redactColumns: string[]; categoryValues: boolean; qualitySignals: boolean; rpLogout: boolean };

export type Introspected = Schema;

/** The adapter of a source (a CSV source reads from the sandbox, a PostgreSQL database, so it uses the Postgres adapter). */
export function adapterFor(deps: Pick<ApiDeps, "adapter">, source: Pick<SourceRow, "type">): SourceAdapter {
  const type = source.type === "csv" ? "postgres" : source.type;
  const adapter = deps.adapter.get(type);
  if (!adapter) throw new DataError("invalid_config", "No adapter is registered for this source type.");
  return adapter as unknown as SourceAdapter;
}
