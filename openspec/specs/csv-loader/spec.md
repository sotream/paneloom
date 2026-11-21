# csv-loader Specification

## Purpose
TBD - created by archiving change add-data-layer. Update Purpose after archive.

## Requirements

### Requirement: Limits

`csvDefaultLimits` SHALL equal `{ maxBytes: 52428800, maxRows: 1000000, maxColumns: 200, maxCellBytes: 65536, maxCells: 30000000 }`. `analyzeCsv` and `loadCsv` accept `limits` as a partial override. `maxBytes` counts input bytes (checked before decoding; for a stream, reading stops as soon as `maxBytes + 1` bytes were seen); `maxRows` counts data rows (not the header, not skipped empty lines); `maxColumns` counts header fields (checked as soon as the header is read); `maxCellBytes` counts UTF-8 bytes of any cell, header cells included, and is checked while a cell is being read (a quoted cell is refused as soon as it passes the limit, not when it ends); `maxCells` counts data rows times header columns, a short row counting as a full row (it is checked as each row is read). Violations throw a `DataError` with code `csv_too_large`, `csv_too_many_rows`, `csv_too_many_columns`, `csv_cell_too_large` and `csv_too_many_cells`. A limit that is not a positive integer throws `invalid_config`.

#### Scenario: Defaults

- **WHEN** `csvDefaultLimits` is read
- **THEN** it equals `{ maxBytes: 52428800, maxRows: 1000000, maxColumns: 200, maxCellBytes: 65536, maxCells: 30000000 }`

#### Scenario: Bytes

- **WHEN** `analyzeCsv` is called with 101 bytes and `limits: { maxBytes: 100 }`, and with exactly 100 bytes of a valid file
- **THEN** the first throws `csv_too_large`; the second succeeds

#### Scenario: Rows

- **WHEN** `analyzeCsv("a\n1\n2\n3\n", { limits: { maxRows: 2 } })` is called, and with `maxRows: 3`
- **THEN** the first throws `csv_too_many_rows`; the second returns `rowCount` `3`

#### Scenario: Columns

- **WHEN** `analyzeCsv("a,b,c,d\n1,2,3,4\n", { limits: { maxColumns: 3 } })` is called, and with `maxColumns: 4`
- **THEN** the first throws `csv_too_many_columns`; the second succeeds

#### Scenario: Cell size

- **WHEN** a cell of 70000 characters is analysed with the default limits, and a cell of exactly 65536 ASCII characters
- **THEN** the first throws `csv_cell_too_large`; the second succeeds; a header cell of 70000 characters throws `csv_cell_too_large` too

#### Scenario: Cells

- **WHEN** a header of 3 columns and 4 rows of one cell each is analysed with `limits: { maxCells: 11 }`, and with `maxCells: 12`
- **THEN** the first throws `csv_too_many_cells`; the second succeeds

#### Scenario: A quoted cell is refused while it is read

- **WHEN** `h\n"` followed by 5 MiB of `a` and `"` is analysed, and so is 50 MiB with a `"` that never closes
- **THEN** the first throws `csv_cell_too_large` and the second `csv_malformed`, each without building the cell

#### Scenario: Invalid limit values

- **WHEN** `limits` is `{ maxRows: 0 }`, `{ maxBytes: 1.5 }` or `{ maxColumns: "3" }`
- **THEN** each call throws `invalid_config`

#### Scenario: A stream is not read to the end

- **GIVEN** an async iterable that yields 1 MiB chunks forever and `limits: { maxBytes: 3145728 }`
- **WHEN** `loadCsv` is called with it
- **THEN** it rejects with `csv_too_large` after reading at most 4 chunks, and nothing is created in the database

### Requirement: Encoding and structure

`analyzeCsv(input: Uint8Array, options?)` SHALL be synchronous and pure and return `CsvAnalysis`: `{ encoding, delimiter, columns, rows, rowCount, skippedEmptyLines }`. Encoding: a BOM `EF BB BF` means `utf-8` (BOM removed); `FF FE` means `utf-16le` and `FE FF` `utf-16be` (BOM removed); otherwise the bytes are decoded as strict UTF-8, and if they are not valid UTF-8 they are decoded as `windows-1252`. A NUL character (0x00) in the decoded text throws `csv_invalid_encoding`. Records end at LF, CRLF or CR. The first record is the header. A field that starts with `"` is quoted: it ends at the next `"` that is not doubled, `""` stands for one `"`, and delimiters and line breaks inside are data; any character other than a delimiter or line end after the closing quote throws `csv_malformed`; a `"` inside an unquoted field is data. A record that is an empty line is skipped and counted in `skippedEmptyLines`. A record with fewer fields than the header fills the rest with `null`; a record with more throws `csv_malformed`. An empty cell (quoted or not) is `null`. All other cell text is kept exactly (no trimming). `rows` is an array of arrays of `string | null`, one per data row, in file order. Input with no bytes, or consisting only of a BOM and line breaks, throws `csv_empty`. Errors for malformed input carry `details` `{ row: <1-based record number, the header being 1, skipped empty lines not counted>, reason: "unterminated_quote" | "too_many_fields" | "bad_quote" }`.

#### Scenario: A plain file

- **WHEN** `analyzeCsv("Name,Age\nAnn,30\nBob,\n")` is called
- **THEN** `encoding` is `"utf-8"`, `delimiter` is `","`, `rowCount` is `2`, `skippedEmptyLines` is `0`, and `rows` is `[["Ann", "30"], ["Bob", null]]`

#### Scenario: Line endings

- **WHEN** the same file is analysed with CRLF endings, with CR endings, and without the final line break
- **THEN** all three give the same `rows`

#### Scenario: Quotes

- **WHEN** `analyzeCsv('a,b\n"x, ""y""","line1\nline2"\n')` is called
- **THEN** `rows` is `[['x, "y"', "line1\nline2"]]`

#### Scenario: Quote in the middle is data

- **WHEN** `analyzeCsv('a,b\n5" pipe,2\n')` is called
- **THEN** `rows` is `[['5" pipe', "2"]]`

#### Scenario: Empty cells, short and long rows

- **WHEN** `analyzeCsv("a,b,c\n1,,3\n4\n")` is called, and `analyzeCsv("a,b\n1,2,3\n")`
- **THEN** the first gives `rows` `[["1", null, "3"], ["4", null, null]]`; the second throws `csv_malformed` with `details` `{ row: 2, reason: "too_many_fields" }`

#### Scenario: Empty lines

- **WHEN** `analyzeCsv("a,b\n\n1,2\n\n\n3,4\n")` is called
- **THEN** `rowCount` is `2` and `skippedEmptyLines` is `3`

#### Scenario: Unterminated quote

- **WHEN** `analyzeCsv('a,b\n1,"oops\n')` is called, and `analyzeCsv('a,b\n"x"y,2\n')`
- **THEN** the first throws `csv_malformed` with `details` `{ row: 2, reason: "unterminated_quote" }`; the second with `{ row: 2, reason: "bad_quote" }`

#### Scenario: Whitespace is kept

- **WHEN** `analyzeCsv("a\n  x \n")` is called
- **THEN** `rows` is `[["  x "]]`

#### Scenario: Empty input

- **WHEN** `analyzeCsv` is called with zero bytes, with only a UTF-8 BOM, and with `"\n\r\n"`
- **THEN** each throws `csv_empty`

#### Scenario: Header only

- **WHEN** `analyzeCsv("a,b\n")` is called
- **THEN** `rowCount` is `0`, `rows` is `[]`, and both columns have type `text`

#### Scenario: Encodings

- **WHEN** `analyzeCsv` is called with the bytes of `a\nx\n` preceded by `EF BB BF`; with `a\nx\n` encoded as UTF-16LE preceded by `FF FE`; as UTF-16BE preceded by `FE FF`; with the Latin-1/windows-1252 bytes `61 0A E9 0A` (`a`, line feed, `é`, line feed); with the UTF-8 bytes of `a\nsmiley 😀 é\n`
- **THEN** the encodings are `utf-8`, `utf-16le`, `utf-16be`, `windows-1252`, `utf-8`, and `rows` are `[["x"]]`, `[["x"]]`, `[["x"]]`, `[["é"]]`, `[["smiley 😀 é"]]`

#### Scenario: NUL

- **WHEN** `analyzeCsv` is called with the bytes `61 0A 78 00 79 0A`
- **THEN** it throws `csv_invalid_encoding`

### Requirement: Delimiter detection

The delimiter is one of `,`, `;`, tab and `|`. If `options.delimiter` is given and is one of them, it is used; any other value throws `invalid_config`. Otherwise each candidate is tried, in that order, on up to the first 20 non-empty records; its score is the number of those records whose field count equals the header's field count, provided that count is at least 2; the best score wins, ties go to the earlier candidate; if no candidate gives a header of at least 2 fields the delimiter is `,`.

#### Scenario: Each delimiter

- **WHEN** `analyzeCsv` is called with `a,b\n1,2\n`, `a;b\n1;2\n`, `a\tb\n1\t2\n`, `a|b\n1|2\n`
- **THEN** the delimiters are `","`, `";"`, `"\t"`, `"|"` and each file has columns `a`, `b` and the row `["1", "2"]`

#### Scenario: Decimal commas

- **WHEN** `analyzeCsv("price;qty\n1,5;2\n2,25;3\n")` is called
- **THEN** the delimiter is `";"` and `rows` is `[["1,5", "2"], ["2,25", "3"]]`

#### Scenario: One column

- **WHEN** `analyzeCsv("a\n1\n2\n")` is called
- **THEN** the delimiter is `","` and there is one column

#### Scenario: Override

- **WHEN** `analyzeCsv("a,b;c\n1,2;3\n", { delimiter: ";" })` is called
- **THEN** the columns are labelled `a,b` and `c`; and `{ delimiter: "x" }` throws `invalid_config`

### Requirement: Identifier sanitising

`sanitizeIdentifier(label: string, used?: Set<string>): string` SHALL produce a PostgreSQL identifier of at most 63 characters from `[a-z0-9_]`: apply Unicode NFKD, remove combining marks, lowercase, replace every run of characters outside `a-z0-9` by one `_`, strip leading and trailing `_`; an empty result becomes `column`; a result that starts with a digit gets the prefix `c_`; one of `tableoid`, `cmax`, `xmax`, `cmin`, `xmin`, `ctid` gets a trailing `_`; the result is cut to 63 characters. If `used` is given, a name already in it gets the suffix `_2`, `_3`, ... (the base is cut so the whole name stays within 63 characters), and the final name is added to `used`. The CSV header text SHALL be kept as `label` (control characters replaced by a space, trimmed, cut to 200 characters).

#### Scenario: Examples

- **WHEN** `sanitizeIdentifier` is called with `Order ID`, `ORDER-ID`, `1st`, `select`, ``, `xmin`, `Ünïcode`, `売上`, `  a  b  `, `x"; DROP TABLE y; --`, and `a` repeated 80 times
- **THEN** the results are `order_id`, `order_id`, `c_1st`, `select`, `column`, `xmin_`, `unicode`, `column`, `a_b`, `x_drop_table_y`, and 63 times `a`

#### Scenario: Uniqueness

- **WHEN** the labels `Order ID`, `order id`, `ORDER-ID`, ``, `売上`, `a` repeated 70 times, `a` repeated 70 times are sanitised in order with one shared `used` set
- **THEN** the names are `order_id`, `order_id_2`, `order_id_3`, `column`, `column_2`, 63 times `a`, and 61 times `a` followed by `_2`

#### Scenario: Header names in the analysis

- **WHEN** `analyzeCsv('Order ID,order id,1st,"x""; DROP TABLE y; --",\n1,2,3,4,5\n')` is called
- **THEN** the column names are `order_id`, `order_id_2`, `c_1st`, `x_drop_table_y`, `column`, and the labels are `Order ID`, `order id`, `1st`, `x"; DROP TABLE y; --`, ``

### Requirement: Type inference

Each column's type SHALL be inferred from all of its non-null cells, the first that fits in this order: `boolean` if every cell, in any case, is `true`, `false`, `yes` or `no`; `bigint` if every cell matches `^[+-]?(0|[1-9][0-9]*)$` and fits a signed 64-bit integer; `numeric` if every cell matches `^[+-]?((0|[1-9][0-9]*)(\.[0-9]+)?|\.[0-9]+)([eE][+-]?[0-9]+)?$` and is at most 100 characters; `date` if every cell is `YYYY-MM-DD` and a real calendar date; `timestamptz` if every cell is a real date optionally followed by `T` or a space and `HH:MM`, optionally `:SS` and a fraction of 1 to 6 digits, optionally `Z` or `+HH`, `+HH:MM`, `-HH`, `-HH:MM` (dates without a time may mix with date-times; times without an offset are UTC); otherwise `text`. A column with no non-null cell is `text`. `logicalType` SHALL be `boolean`, `number` (for `bigint` and `numeric`), `date`, `timestamp` (for `timestamptz`) or `text`. No cell is evaluated: a cell such as `=1+1`, `@SUM(A1)` or `-2+3` is text, kept verbatim.

#### Scenario: A mixed file

- **WHEN** `analyzeCsv('Name,Age,Joined,Active,Score\nAnn,30,2026-01-05,true,1.5\nBob,,2026-02-10,false,2\n"Smith, J",41,2026-03-01 10:30:00,yes,3.25\n')` is called
- **THEN** the columns are `name` `text`/`text`, `age` `bigint`/`number`, `joined` `timestamptz`/`timestamp`, `active` `boolean`/`boolean`, `score` `numeric`/`number` (type/`logicalType`), and `rowCount` is `3`

#### Scenario: Boundaries

- **WHEN** one-column files are analysed with the cells `9223372036854775807`, `-9223372036854775808`, `9223372036854775808`, `007`, `1e5`, `.5`, `+5`, `1.`, `0x10`, `true,false,TRUE`, `1,0`, `2026-02-30`, `2026-02-28T23:59:60`
- **THEN** the types are `bigint`, `bigint`, `numeric`, `text`, `numeric`, `numeric`, `bigint`, `text`, `text`, `boolean`, `bigint`, `text`, `text`

#### Scenario: Mixed numbers

- **WHEN** a column holds `1`, `2.5`, `3`
- **THEN** its type is `numeric`; with `1`, `x` it is `text`

#### Scenario: Dates and timestamps

- **WHEN** columns hold `2026-01-05`, `2026-01-06`; `2026-01-05`, `2026-01-06 07:08`; `2026-01-05T07:08:09.123456Z`, `2026-01-05T07:08+02:00`
- **THEN** the types are `date`, `timestamptz`, `timestamptz`

#### Scenario: Formulas stay text

- **WHEN** a file has the cells `=1+1`, `@SUM(A1)`, `-2+3`, `+cmd|' /C calc'!A0`
- **THEN** the column type is `text` and `rows` holds those four strings unchanged

#### Scenario: Typing is over the whole file

- **GIVEN** 5000 cells that are integers followed by one cell `n/a`
- **WHEN** analysed
- **THEN** the type is `text`

### Requirement: Loading into the sandbox

`loadCsv({ writerUrl, datasetId, input, tableName?, filename?, delimiter?, limits?, grantTo? })` SHALL: validate `datasetId` against `^[a-z][a-z0-9_]{0,31}$` (else `invalid_dataset_id`, before any other work) and `grantTo`, if given, against `^[a-z_][a-z0-9_]{0,62}$` (else `invalid_config`); read `input` (a `Uint8Array` or an async iterable of them) within `maxBytes`; analyse it (all `csv_*` errors); connect with `writerUrl` (`connection_failed`, `permission_denied`); refuse a database that contains the table `public.schema_migrations` (`sandbox_is_internal_store`, nothing written); refuse an existing schema `csv_<datasetId>` (`dataset_exists`); then, in one transaction, create the schema `csv_<datasetId>`, set its comment to exactly `paneloom:csv-sandbox`, create one table named from `tableName` or the base name of `filename` without its last extension (sanitised; `data` if neither is given) with the inferred column types and no constraints, insert all rows with bound parameters (or `COPY` with correctly escaped data), and, when `grantTo` is given, grant `USAGE` on the schema and `SELECT` on the table to that role. Any failure SHALL roll everything back. It SHALL return `{ datasetId, namespace: "csv_<datasetId>", table, rowCount, encoding, delimiter, columns }`. No text of the file other than through bound parameters or `COPY` data reaches an SQL statement, and no statement other than `CREATE SCHEMA`, `COMMENT ON SCHEMA`, `CREATE TABLE`, `INSERT` or `COPY`, `GRANT` and the checks above is issued. The loader SHALL NOT use the read-only adapter and the adapter SHALL NOT use the writer.

#### Scenario: Load and read back

- **GIVEN** `analyzeCsv`'s mixed file above
- **WHEN** `loadCsv({ writerUrl: WRITER_URL, datasetId: "people", input, filename: "People 2026.csv", grantTo: "sb_reader" })` is called
- **THEN** it returns `{ datasetId: "people", namespace: "csv_people", table: "people_2026", rowCount: 3, encoding: "utf-8", delimiter: ",", columns: [...] }`, and an admin session sees the schema `csv_people` with the comment `paneloom:csv-sandbox` and the table with `bigint`, `timestamp with time zone`, `boolean`, `numeric` columns and 3 rows

#### Scenario: Queried through the adapter

- **GIVEN** the previous dataset
- **WHEN** a Postgres adapter connection is made with `{ url: SB_READER_URL, schema: "csv_people" }` and `introspect`, then `compile` and `execute` of a `count` query over `people_2026` and of a `sum` of `score` run
- **THEN** the introspected table is `people_2026` with column types `text`, `number`, `timestamp`, `boolean`, `number`, the count is `3` and the sum is `6.75`

#### Scenario: Values are stored verbatim

- **GIVEN** a file with the cells `'); DROP TABLE t;--`, `=1+1`, `O'Brien`, a cell with a line break, and an empty cell
- **WHEN** loaded and read back with an admin session
- **THEN** the stored values are exactly those strings (the empty cell is `NULL`), and no table other than the dataset's exists in the sandbox database

#### Scenario: Invalid dataset id

- **WHEN** `datasetId` is `Bad-Id`, `1abc`, the empty string, or `a` repeated 33 times
- **THEN** each call rejects with `invalid_dataset_id`, and nothing is connected

#### Scenario: Existing dataset

- **WHEN** `loadCsv` is called twice with `datasetId` `people`
- **THEN** the second rejects with `dataset_exists` and the first dataset is unchanged

#### Scenario: Atomic

- **WHEN** `loadCsv` is called with `grantTo: "no_such_role"`
- **THEN** it rejects with `execution_failed` and the schema `csv_<datasetId>` does not exist afterwards

#### Scenario: Bad files create nothing

- **WHEN** `loadCsv` is called with a malformed file, an empty file, or a file over `maxRows`
- **THEN** it rejects with `csv_malformed`, `csv_empty`, `csv_too_many_rows`, and no schema `csv_<datasetId>` exists

#### Scenario: Not the internal store

- **GIVEN** `writerUrl` points to a database in which `paneloom migrate` has been run
- **WHEN** `loadCsv` is called
- **THEN** it rejects with `sandbox_is_internal_store` and the database has no new schema

#### Scenario: Writer without rights

- **WHEN** `loadCsv` is called with the URL of `sb_reader`
- **THEN** it rejects with `permission_denied`

#### Scenario: Table name rules

- **WHEN** three datasets are loaded, with `tableName` `Sales Q1!`; with `filename` `C:\data\Ünï.2026.CSV` (the directory part is removed at the last `\` or `/`, then the last extension); and with neither
- **THEN** the tables are `sales_q1`, `uni_2026` and `data`

#### Scenario: Larger file

- **GIVEN** a file of 50000 rows and 5 columns
- **WHEN** loaded
- **THEN** it completes within 60 seconds and `rowCount` is `50000`

### Requirement: Dropping a dataset

`dropDataset(writerUrl, datasetId)` SHALL validate the id (`invalid_dataset_id`), connect, and drop the schema `csv_<datasetId>` with `CASCADE` if and only if it exists and its comment is exactly `paneloom:csv-sandbox`; otherwise it SHALL reject with `dataset_not_found` and change nothing.

#### Scenario: Drop

- **GIVEN** the dataset `people`
- **WHEN** `dropDataset(WRITER_URL, "people")` is called
- **THEN** it resolves and the schema `csv_people` is gone

#### Scenario: Foreign schemas are safe

- **GIVEN** a schema `csv_manual` created by hand without the marker comment, and the schema `public`
- **WHEN** `dropDataset(WRITER_URL, "manual")` and `dropDataset(WRITER_URL, "public")` are called
- **THEN** both reject with `dataset_not_found` and both schemas still exist

#### Scenario: Unknown

- **WHEN** `dropDataset(WRITER_URL, "never_loaded")` is called
- **THEN** it rejects with `dataset_not_found`

### Requirement: Bounded memory and time

`scanCsv(input: Uint8Array, options?)` SHALL return a promise of the analysis of `analyzeCsv` without `rows`: `{ encoding, delimiter, columns, rowCount, skippedEmptyLines }`, with the same limits, the same `DataError` codes and the same column types, plus a method `rows()` that parses the file again and yields each data row padded to the header width, one at a time. It SHALL type the columns as the cells are read (state per column, not per cell), SHALL keep the file once (UTF-8 and windows-1252 are read in place as bytes and decoded one cell at a time; UTF-16 is converted once, in slices) and no rows, and SHALL give the event loop a turn at least every 2048 records. `loadCsv` SHALL use it: it analyses the file, then inserts the rows in batches taken from `rows()`, so that memory is about the size of the file and does not depend on its number of rows or cells. `analyzeCsv` keeps returning every row (it is for small files and tests) and applies the same limits.

#### Scenario: The reviewer's inputs are bounded

- **WHEN** `scanCsv` is given a 2 MB file of a 200-column header and `a` rows, a file with one 5 MiB quoted cell, and a 50 MiB file with one unterminated quote
- **THEN** they are refused with `csv_too_many_cells`, `csv_cell_too_large` and `csv_malformed`, the heap and external memory grow by less than 64, 32 and 128 MiB, and the event loop is never blocked for 400 ms

#### Scenario: An ordinary file still loads

- **WHEN** an ordinary 8 MiB file, and one of 50 MiB, are scanned and their rows read
- **THEN** both succeed, `rowCount` equals the number of rows read, and memory grows by less than 100 and 160 MiB

#### Scenario: Other encodings

- **WHEN** windows-1252 bytes `80 2C 93` (and `E9`) and a UTF-16LE file larger than 2 MiB with astral characters are scanned
- **THEN** the cells are the euro sign, the curly quote, `é` and the exact text, and a 30000-byte windows-1252 cell of `80` (90000 bytes in UTF-8) is `csv_cell_too_large`

#### Scenario: A 50 MiB file is loaded from a stream

- **WHEN** `loadCsv` is given an async iterable of a valid 50 MiB file
- **THEN** it completes, `rowCount` equals the rows and the schema holds them all, memory of the process grows by less than 250 MiB, and the event loop is never stopped for 1 s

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
