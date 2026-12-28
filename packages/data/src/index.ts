import { createAdapterRegistry as makeDefault } from "./registry-default.js";

export { createPostgresAdapter, postgresCapabilities } from "./postgres/adapter.js";
export type { PostgresConnection } from "./postgres/connection.js";
export { createMysqlAdapter, mysqlCapabilities } from "./mysql/adapter.js";
export { parseMysqlUrl } from "./mysql/tls.js";
export type { MysqlConfig, MysqlConnection, MysqlSessionInfo } from "./mysql/connection.js";
export type { PostgresConfig, PostgresSessionInfo } from "./postgres/connection.js";
export { connectionReasons, validateCaCertificate, parseUrlParts, urlSslMode, MAX_CA_CHARS, MAX_CA_CERTS } from "./postgres/tls.js";
export type { ConnectionReason, UrlParts } from "./postgres/tls.js";
export { clientConfig } from "./postgres/connection.js";
export { DataError, dataErrorCodes } from "./errors.js";
export type { DataErrorCode } from "./errors.js";
export { defaultLimits } from "./types.js";
export type {
  DataSourceAdapter, CompileOptions, Connection, Capabilities, Schema, SchemaTable, SchemaColumn, Compiled, Limits, QueryResult,
  ResultColumn, JsonValue, IntrospectOptions, SessionInfo, SchemaRelation, SchemaValueRule, SchemaLeaveOut, Guard, GuardEvent, Estimate, EstimateOptions, PlanNode, IndexAdvice, VariantGroup, VariantsOfColumn,
} from "./types.js";
export { withPromptRules } from "./prompt-rules.js";
export { indexAdvice } from "./advice.js";
export { suggestIndexSql, suggestViewSql } from "./suggest.js";
export { postgresDialect } from "./dialect.js";
export { mysqlDialect } from "./mysql/dialect.js";
export type { Dialect, AddParam } from "./dialect.js";
export { displaySql } from "./display-sql.js";
export { assertSingleSelect } from "./check-sql.js";
export { toSourceSchema } from "./toSourceSchema.js";
export { analyzeCsv, scanCsv, csvDefaultLimits } from "./csv/analyze.js";
export type { CsvAnalysis, CsvColumn, CsvLimits, CsvScan } from "./csv/analyze.js";
export { loadCsv, previewCsv, dropDataset } from "./csv/load.js";
export type { LoadCsvOptions, LoadCsvResult, PreviewCsvOptions } from "./csv/load.js";
export { sanitizeIdentifier } from "./csv/sanitize.js";
export const createAdapterRegistry = makeDefault;
export type { AdapterRegistry } from "./registry.js";
export type CompiledColumn = import("./types.js").ResultColumn;
export { isHiddenColumn } from "./hidden.js";
export { idLikeColumns, MAX_ID_COLUMNS } from "./id-like.js";
export { variantKey, groupVariants, suggestName } from "./variants.js";
export { SYNONYM_MAX_KEYS, SYNONYM_MAX_CHARS, SYNONYM_ROWS, SYNONYM_READ_MS, isCityName, synonymColumn, cityKeysOf, readCityKeys, type CityKey } from "./synonym-values.js";
