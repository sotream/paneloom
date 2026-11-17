import type pg from "pg";
import type { DataSourceAdapter, Schema } from "@paneloom/data";
import type { ModelProvider } from "@paneloom/model";
import type { Config } from "../config.js";
import type { Log } from "../logger.js";
import type { Limits } from "../limits/index.js";
import type { Metrics } from "../metrics.js";
import type { Auth } from "../auth/index.js";
import type { SourcePools } from "./pools.js";

export interface ApiDeps {
  pool: pg.Pool;
  config: Pick<Config, "authMode" | "authToken" | "secretKey" | "sandbox" | "queryTimeoutMs" | "queryMaxRows" | "model" | "sourcePoolSize">;
  limits: Limits;
  auth: Auth;
  metrics: Metrics;
  log: Log;
  provider: ModelProvider;
  adapter: DataSourceAdapter<{ url: string; schema?: string; maxConnections?: number }>;
  /** One shared pool per source. */
  pools: SourcePools;
  version: string;
}

export type SourceRow = {
  id: string;
  key: string;
  name: string;
  type: "postgres" | "csv";
  config_ciphertext: string | null;
  pg_schema: string | null;
  dataset_id: string | null;
  dataset: { table: string; rowCount: number; columns: { name: string; type: string }[] } | null;
  currency: string | null;
  created_at: Date;
};

export type SettingsRow = { includeSamples: boolean; redactColumns: string[]; categoryValues: boolean };

export type Introspected = Schema;
