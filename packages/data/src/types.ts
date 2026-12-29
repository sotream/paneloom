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
  /** About how many distinct non-null values the column has (statistics, or an exact bounded count); present only when asked for with `distinct: true`. */
  distinct?: number;
  /** All the distinct values of a category column (a text column with at most 20 short values); present only when asked for with `values: true`. */
  values?: string[];
  /** An enum column: its labels in declaration order (`pg_enum.enumsortorder`), at most 200. Never sent to the model. */
  enumValues?: string[];
  redacted?: true;
  /** Why a redacted column is hidden: the built-in name pattern or the `redactColumns` setting. Shown in View data; never sent to the model. */
  hiddenBy?: "setting" | "pattern";
  /** The values of the column are all different (a unique key from the catalog, or `d = nn` over a table of at most 100 000 rows). Present only with `signals: true`; only a count is read, never a value. */
  unique?: true;
  /** How many non-null values repeat an earlier one (`nn − d`), for an id-like column that is nearly unique (`d ≥ 0.9 × nn`) in a table of at most 100 000 rows. Present only with `signals: true`; only a count is read, never a value. */
  duplicates?: number;
  /** A value below 0 was found among the first 100 000 rows of a number column. Absent, never `false`. Present only with `signals: true`; only a boolean is read, never a value. */
  hasNegative?: true;
  /** A value equal to 0 was found among the first 100 000 rows of a number column. Absent, never `false`. Present only with `signals: true`; only a boolean is read, never a value. */
  hasZero?: true;
  /** Groups of raw values that differ only in case, white space or Unicode form (`value-variants`). Present only with `variants: true`; raw values, so for a person who may see values, never sent to a model. */
  variants?: VariantsOfColumn;
  /** The names of the column's active value rules, or `true` for the bare fact; put on a prompt's schema by `withPromptRules` (`value-rules-in-prompt`), never by introspection. Never a spelling. */
  merged?: string[] | true;
  /** More names exist than `merged` lists. */
  mergedMore?: true;
};
/** `values` are the raw strings as stored with their row counts; `name` is the suggested name (the value with the most rows); `rows` is the sum over all values of the group. */
export type VariantGroup = { name: string; rows: number; values: { value: string; rows: number }[]; more?: true };
/** `rows` is the non-null rows read of the column (at most 100 001): the denominator of every count in `groups`. */
export type VariantsOfColumn = { groups: VariantGroup[]; rows: number; more?: true; partial?: true };
export type SchemaTable = {
  name: string;
  kind: "table" | "view" | "materialized_view";
  columns: SchemaColumn[];
  /** The row count over at most the first 100 001 rows, capped at 100 000; exact unless `rowsMore`. Never a planner estimate. Present only with `signals: true` and never for a view; only a count is read. */
  rows?: number;
  /** The table has more than 100 000 rows (`rows` is then 100000). */
  rowsMore?: true;
};
/** A foreign key: `from` holds the key, `to` is the referenced table; `columns` pairs the key columns in constraint order. Read from the database, never from a spec. */
export type SchemaRelation = { name: string; from: string; to: string; columns: { from: string; to: string }[]; childIndexed: boolean };
/** An active value rule of the source (`value-rules`): the exact raw `values` of a text column that are read as `name`. Put on the schema by the caller, never by introspection. */
export type SchemaValueRule = { table: string; column: string; name: string; values: readonly string[] };
/** An active `leave_out` row rule (`row-rules`): rows dated after the day `after`, or holding a number of `not`, are not read; `NULL` stays. Put on the schema by the caller. */
export type SchemaLeaveOut = { table: string; column: string; after?: string; not?: readonly number[] };
export type Schema = { namespace: string; tables: SchemaTable[]; truncated: boolean; relations?: SchemaRelation[]; valueRules?: readonly SchemaValueRule[]; leaveOuts?: readonly SchemaLeaveOut[] };

export type IntrospectOptions = {
  samples?: number; values?: boolean; distinct?: boolean; redactColumns?: string[]; redactDefaults?: boolean; relations?: boolean;
  /** Read row counts, id uniqueness and negative or zero flags (counts and booleans only). Default `false`. */
  signals?: boolean;
  /** Read the groups of raw values that differ only in case, white space or Unicode form (`value-variants`). Default `false`. */
  variants?: boolean;
};

/** `enumOrder`: a dimension on an enum column carries its labels in declaration order, the natural order of its values. */
export type ResultColumn = { alias: string; kind: "dimension" | "measure"; type: LogicalType; enumOrder?: string[] };
export type CompiledParam = string | number | boolean | string[] | number[] | boolean[];
export type Compiled = {
  readonly sql: string;
  readonly params: readonly CompiledParam[];
  readonly columns: readonly ResultColumn[];
};

/** The cost guard: `execute` estimates the query first and refuses it (`too_expensive`) over a limit; `0` turns a limit off, both off sends nothing. */
export type Guard = {
  maxCost: number;
  maxRows: number;
  explainTimeoutMs: number;
  /** Also read the nodes of the plan this one estimate gives: the `passed` event and the details of a `too_expensive` error carry them. No second `EXPLAIN` is sent. */
  nodes?: boolean;
};
/** What `execute` tells `limits.onGuard` about a guarded query that was not refused: `reason` is a SQLSTATE, `bad_json`, `missing_number` or `too_large`. */
export type GuardEvent = { result: "passed"; nodes?: PlanNode[] } | { result: "unavailable"; reason: string };
export type Limits = { timeoutMs: number; maxRows: number; signal?: AbortSignal; guard?: Guard; onGuard?: (event: GuardEvent) => void };
export const defaultLimits: Readonly<{ timeoutMs: number; maxRows: number }> = Object.freeze({ timeoutMs: 15000, maxRows: 10000 });

export type QueryResult = {
  columns: ResultColumn[];
  rows: Record<string, JsonValue>[];
  rowCount: number;
  truncated: boolean;
  durationMs: number;
};

/** `type` is the planner's step name; `relation` and `index` only when the step has them. These names stay in the process. */
export type PlanNode = {
  type: string;
  relation?: string;
  index?: string;
  rows: number;
  cost: number;
  depth: number;
  /** The step reads its table in full (Postgres: `Seq Scan`); never set otherwise. */
  fullScan?: true;
};
/** A table whose foreign key has no index and that the plan reads in full: `rows` is the planner's count, rounded down. The names are the schema's, never the plan's. */
export type IndexAdvice = { table: string; columns: string[]; rows: number };
/** `heldRows`: the most rows one step (sort, hash, window, materialise) must hold before it returns a row, `0` when there is none. */
/** `totalCost` is absent for an adapter that cannot give a cost (MariaDB); the guard then compares only the numbers that are present. */
export type Estimate = { totalCost?: number; planRows: number; heldRows: number; nodes?: PlanNode[] };
export type EstimateOptions = { timeoutMs: number; signal?: AbortSignal; nodes?: boolean };

export interface Connection {
  readonly adapterType: string;
  close(): Promise<void>;
  /** Cuts every socket at once, for a caller whose deadline has passed (a stalled server never answers a polite `close`). */
  destroy?(): void;
}

/** What `describeSession` returns at least; an adapter adds its own fields. `roleWritable` is `roleCanChangeData || roleCanCreate`. */
export type SessionInfo = {
  role: string;
  serverVersion: string;
  roleWritable: boolean;
  /** Can change data or the server: refused by the service. */
  roleCanChangeData: boolean;
  /** Can create objects only: a warning. */
  roleCanCreate: boolean;
  /** The flavor of the server when the adapter has more than one (`mysql` or `mariadb`). */
  flavor?: string;
  /** True when the account could not be read or understood, so `roleCanChangeData` is true because the check fails closed. */
  roleUnverified?: boolean;
};

/**
 * `distinct`: a query with dimensions and no measure compiles to SELECT DISTINCT, so `limit` counts distinct rows (a Filter's values).
 * It has no effect on a query with a measure (it already groups) or without a dimension, and it is off by default: a list of records keeps its duplicates.
 */
export interface CompileOptions {
  distinct?: boolean;
  /** Ask the database for one row more than `limit` (added after the spec's own limit is validated), to tell whether more rows exist. The caller trims the extra row. */
  extraRow?: boolean;
  /** At most this many joins (an integer from 0 to 4, default 4); `0` refuses every join (`join_disabled`). */
  maxJoins?: number;
}

export interface DataSourceAdapter<Config = unknown> {
  readonly type: string;
  readonly capabilities: Capabilities;
  connect(config: Config): Promise<Connection>;
  introspect(connection: Connection, options?: IntrospectOptions): Promise<Schema>;
  compile(spec: QuerySpec | unknown, schema: Schema, options?: CompileOptions): Compiled;
  execute(connection: Connection, compiled: Compiled, limits: Limits): Promise<QueryResult>;
  /** The account check and diagnostics of a session. An adapter without it cannot be checked, and a source of its type is refused. */
  describeSession?(connection: Connection): Promise<SessionInfo>;
  /** Plans the query without running it. An adapter without it is simply not guarded. */
  /**
   * The distinct raw values of one text column with their row counts, by the same bounded read as the value variants (the first 100 001 non-null rows, exact stored value,
   * binary on MySQL; read-only; `timeoutMs` default 2 000; `rows` is the row limit, default 100 001): for a person's merge by hand and the counts of a rule. Undefined when the read fails, times out, or the column has
   * more than 1 000 distinct values or a value over 100 characters. The caller has checked that the table and column exist and are not hidden.
   */
  /** The columns of a table that are the only column of a unique index, from the catalog (no table read); undefined when it cannot be told. */
  uniqueColumns?(connection: Connection, table: string): Promise<string[] | undefined>;
  readValues?(connection: Connection, table: string, column: string, options?: { timeoutMs?: number; rows?: number }): Promise<{ value: string; rows: number }[] | undefined>;
  estimate?(connection: Connection, compiled: Compiled, options: EstimateOptions): Promise<Estimate>;
}
