## MODIFIED Requirements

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

## ADDED Requirements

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
