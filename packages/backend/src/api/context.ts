import type pg from "pg";
import type { DataSourceAdapter, Schema } from "@paneloom/data";
import type { ModelProvider } from "@paneloom/model";
import type { Config } from "../config.js";
import type { Log } from "../logger.js";

export interface ApiDeps {
  pool: pg.Pool;
  config: Pick<Config, "authToken" | "secretKey" | "sandbox" | "queryTimeoutMs" | "queryMaxRows" | "model">;
  log: Log;
  provider: ModelProvider;
  adapter: DataSourceAdapter<{ url: string; schema?: string }>;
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
  created_at: Date;
};

export type SettingsRow = { includeSamples: boolean; redactColumns: string[] };

export type Introspected = Schema;
