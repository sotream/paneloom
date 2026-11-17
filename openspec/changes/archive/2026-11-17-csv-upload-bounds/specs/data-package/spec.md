## MODIFIED Requirements

### Requirement: DataError

`DataError` SHALL extend `Error` with `name` `"DataError"`, `code` (one of `dataErrorCodes`), `message` (a single line of at most 300 characters), and optional `path` (string, a JSON Pointer), `sqlState` (a five-character PostgreSQL code) and `details` (a plain object of strings and numbers). `toJSON()` SHALL return `{ code, message }` plus `path` and `sqlState` when set. `dataErrorCodes` SHALL contain exactly: `invalid_config`, `connection_failed`, `connection_closed`, `invalid_limits`, `invalid_query`, `unknown_table`, `unknown_column`, `unknown_alias`, `duplicate_alias`, `type_mismatch`, `unsupported_capability`, `invalid_compiled`, `not_a_select`, `timeout`, `cancelled`, `permission_denied`, `read_only_violation`, `execution_failed`, `csv_empty`, `csv_too_large`, `csv_too_many_rows`, `csv_too_many_columns`, `csv_cell_too_large`, `csv_too_many_cells`, `csv_malformed`, `csv_invalid_encoding`, `invalid_dataset_id`, `dataset_exists`, `dataset_not_found`, `sandbox_is_internal_store`. A `DataError` message SHALL NOT contain a password, a connection string, a host name, SQL text or a data value.

#### Scenario: Shape

- **WHEN** a `DataError` is produced by any function (for example `compile` with an unknown table)
- **THEN** `error instanceof Error` and `error instanceof DataError` are `true`, `error.name` is `"DataError"`, `error.code` is in `dataErrorCodes`, `error.message` matches `^[^\n]{1,300}$`, and `JSON.parse(JSON.stringify(error))` has `code` and `message`

#### Scenario: Code list

- **WHEN** `dataErrorCodes` is read
- **THEN** it contains exactly the 30 codes above
