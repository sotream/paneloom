import type { QuerySpec } from "@paneloom/catalog";

export type LogicalType = "number" | "text" | "boolean" | "date" | "timestamp" | "other";
export type JsonValue = null | string | number | boolean;

export type Capabilities = {
  aggregations: string[];
  operators: string[];
  buckets: string[];
  features: { ilike: boolean; percentile: boolean; windowFunctions: boolean };
};

export type SchemaColumn = {
  name: string;
  type: LogicalType;
  nativeType: string;
  nullable: boolean;
  samples?: (string | number | boolean)[];
  redacted?: true;
};
export type SchemaTable = {
  name: string;
  kind: "table" | "view" | "materialized_view";
  columns: SchemaColumn[];
};
export type Schema = { namespace: string; tables: SchemaTable[]; truncated: boolean };

export type IntrospectOptions = { samples?: number; redactColumns?: string[]; redactDefaults?: boolean };

export type ResultColumn = { alias: string; kind: "dimension" | "measure"; type: LogicalType };
export type CompiledParam = string | number | boolean | string[] | number[] | boolean[];
export type Compiled = {
  readonly sql: string;
  readonly params: readonly CompiledParam[];
  readonly columns: readonly ResultColumn[];
};

export type Limits = { timeoutMs: number; maxRows: number; signal?: AbortSignal };
export const defaultLimits: Readonly<{ timeoutMs: number; maxRows: number }> = Object.freeze({ timeoutMs: 15000, maxRows: 10000 });

export type QueryResult = {
  columns: ResultColumn[];
  rows: Record<string, JsonValue>[];
  rowCount: number;
  truncated: boolean;
  durationMs: number;
};

export interface Connection {
  readonly adapterType: string;
  close(): Promise<void>;
}

export interface DataSourceAdapter<Config = unknown> {
  readonly type: string;
  readonly capabilities: Capabilities;
  connect(config: Config): Promise<Connection>;
  introspect(connection: Connection, options?: IntrospectOptions): Promise<Schema>;
  compile(spec: QuerySpec | unknown, schema: Schema): Compiled;
  execute(connection: Connection, compiled: Compiled, limits: Limits): Promise<QueryResult>;
}
