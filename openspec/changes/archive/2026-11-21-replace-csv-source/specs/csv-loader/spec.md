## ADDED Requirements

### Requirement: Analysing a file without loading it

`previewCsv({ input, delimiter?, limits? })` SHALL read `input` (a `Uint8Array` or an async iterable of them) within `maxBytes` exactly as `loadCsv` does (reading stops as soon as `maxBytes + 1` bytes were seen), run `analyzeCsv` on it and return `{ rowCount, delimiter, encoding, columns }`, the `columns` being those of `analyzeCsv` (`name`, `label`, `type`, `logicalType`). It SHALL NOT connect to any database, SHALL throw the same `DataError` codes for the same file as `loadCsv` (`csv_too_large`, `csv_empty`, `csv_malformed`, `csv_too_many_rows`, `csv_too_many_columns`, `csv_cell_too_large`, `csv_invalid_encoding`), and SHALL return no cell of the file. `@paneloom/data` SHALL export it.

#### Scenario: Same columns as a load

- **GIVEN** the mixed file of "Loading into the sandbox"
- **WHEN** `previewCsv` is called with it, and `loadCsv` with the same bytes
- **THEN** `columns`, `rowCount`, `delimiter` and `encoding` are equal, and `previewCsv` needed no database URL

#### Scenario: Same errors as a load

- **WHEN** `previewCsv` is called with a malformed file, an empty file, a file over `maxRows` and a stream of `maxBytes + 1` bytes
- **THEN** it rejects with `csv_malformed` (with `details.row`), `csv_empty`, `csv_too_many_rows` and `csv_too_large`, and for the stream it did not read more than `maxBytes + 1` bytes

### Requirement: A table name that is already an identifier is kept

When `loadCsv` is given a `tableName` that matches `^[a-z][a-z0-9_]{0,62}$` and is not one of the reserved names of `sanitizeIdentifier`, the table SHALL have exactly that name. Any other `tableName` is sanitised as before. This lets a caller reload a file under the table name an earlier load made, whatever the file is called.

#### Scenario: Kept

- **WHEN** `loadCsv` is called with `tableName` `shop_orders` and `filename` `Q4 export.tsv`, and with `tableName` `a_` ending in an underscore
- **THEN** the tables are `shop_orders` and `a_`

#### Scenario: Sanitised as before

- **WHEN** `loadCsv` is called with `tableName` `Sales Q1!`
- **THEN** the table is `sales_q1`
