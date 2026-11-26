# widget-export Specification

## Purpose
TBD - created by archiving change widget-data-export. Update Purpose after archive.

## Requirements

### Requirement: The export route

The route, its checks and their order are as `widget-data-export` stated them, with one correction: a body with a filter that is not a Filter widget's id, or any other bad filter body, SHALL be `400` `invalid_filters`, the code `POST .../run` answers; `invalid_request` stays for a missing or other `format`.

#### Scenario: Bad filters

- **WHEN** the body has a filter whose `filterId` is not a Filter widget of the dashboard
- **THEN** the answer is `400` `invalid_filters`, the same as the run, and no slot, budget unit or audit row is used

### Requirement: What is exported

The file SHALL hold the result of the widget's own query, with the dashboard filters applied exactly as a run applies them (the same `applyFilters`, the same date-range rule), **in the order the widget displays its rows**, with the widget's `limit` and the server's `QUERY_MAX_ROWS`; the cap SHALL NOT be lifted. The display order is: for a BarChart with `categoryOrder` `value_desc` (the default), the measure largest first; for `natural`, the natural order of the category, in the direction of an `orderBy` on the category (ascending without one), and the query's order when the `orderBy` is on the measure; for every other widget, the query's order (`orderBy`). Rows that compare equal keep the query's order, and a value that is not a number sorts last. The SQL of the run SHALL NOT change; the rows are ordered after the run. The export SHALL run the one query and no extra aggregates (no comparison, missing-value, repeats or non-positive query). Columns, values, headers and exclusions are as `widget-data-export` first stated them: a sort a person chose in a table and a chart's folding into "Other" SHALL NOT affect the file.

#### Scenario: Leads by stage

- **GIVEN** a BarChart "Leads by stage" with `categoryOrder` `value_desc` over rows returned as lost 5, qualified 9, won 9, new 2
- **WHEN** it is exported as CSV
- **THEN** the data rows are qualified, won, lost, new (value descending, the tie in the query's order)

#### Scenario: A widget with an orderBy keeps it

- **GIVEN** a BarChart with `categoryOrder` `natural` and `orderBy` `stage` `desc`, and a DataTable with `orderBy` `amount` `asc`
- **WHEN** each is exported
- **THEN** the chart's rows are in descending natural order of the stage and the table's rows are in the query's order

#### Scenario: Ties are stable

- **WHEN** two rows have equal values
- **THEN** they appear in the order the query returned them

### Requirement: The same chokepoints as a run

The export SHALL use the run route's own code for the widget's query, not a copy: the compiler's refusal of a hidden column (`column_hidden`, answered `422` `query_rejected`, with nothing written to the file), the settings' hidden columns, the per-actor and per-source run slots (`RUN_CONCURRENCY_ACTOR`, `RUN_CONCURRENCY_SOURCE`), one unit of the source's hourly query budget, the run deadline (`QUERY_TIMEOUT` plus the grace), the row cap, the abort when the client closes the connection, and the mapping of failures: `429` `rate_limited` with `retry-after: 1` over a slot, `429` `budget_exceeded` over the budget, `422` `query_rejected`, `504` `query_timeout`, `502` `source_unreachable`. Any check that a later change adds to the run (a cost guard, for example) SHALL apply to the export with no further change.

#### Scenario: A hidden column

- **GIVEN** a stored widget over a column that Settings now hide
- **WHEN** it is exported in either format
- **THEN** the answer is `422` `query_rejected` ("The query was rejected (column_hidden)."), the body is JSON with no file, and one audit row of kind `export` with status `rejected` is written

#### Scenario: Slots are shared with runs

- **GIVEN** 4 runs of one actor in flight
- **WHEN** that actor starts an export
- **THEN** the answer is `429` `rate_limited` with `retry-after: 1`

#### Scenario: The budget is shared

- **GIVEN** a source budget of 1 query an hour
- **WHEN** a run and then an export are made
- **THEN** the export is `429` `budget_exceeded` and a `rejected` row of kind `export` is written

#### Scenario: The client leaves

- **WHEN** the client closes the connection while the query runs
- **THEN** the query is cancelled, the slot is released and no file is sent

#### Scenario: Timeout

- **WHEN** the query runs past `QUERY_TIMEOUT`
- **THEN** the answer is `504` `query_timeout` and no partial file

### Requirement: CSV format

`format=csv` SHALL write RFC 4180 records: fields separated by `,`, records ended by CRLF (the last one too), a field quoted with `"` when it contains `,`, `"`, CR or LF and a quote inside a field doubled, the header first. The file SHALL be UTF-8 and SHALL start with the byte-order mark `EF BB BF`; the delimiter SHALL always be a comma and the decimal separator a point; no `sep=` line is written. Numbers SHALL be written as the shortest decimal text that reads back as the same double (`-0` as `0`), booleans as `true` and `false`, and a missing value as an empty field. `Content-Type` SHALL be `text/csv; charset=utf-8`.

#### Scenario: Quoting

- **GIVEN** a text value made of `He said "hi", then`, a line feed and `left`
- **WHEN** it is exported
- **THEN** the field is the whole value in quotes with each inner quote doubled: `"He said ""hi"", then` LF `left"`

#### Scenario: Not Latin text

- **WHEN** a value is `Київ` and the widget's title is `Продажі`
- **THEN** the bytes of the file after the BOM are the UTF-8 of the text, and the `filename*` carries the title

#### Scenario: Numbers and empties

- **WHEN** the values are `-5`, `0.1`, `1e21`, `null` and `true`
- **THEN** the fields are `-5`, `0.1`, `1e+21`, an empty field and `true`

### Requirement: The CSV formula guard

In a CSV file, a cell whose value is a string and whose first character is `=`, `+`, `-`, `@`, a tab (U+0009) or a carriage return (U+000D) SHALL be written with a single quote `'` before that character, before the CSV quoting is applied. The rule SHALL go by the type of the value, which the column's type fixes: a number is never prefixed (a negative amount is `-5`), a string is prefixed whatever its text (`"-5"` in a text column is `'-5`), booleans and missing values are never prefixed, and the date and timestamp strings are prefixed only when they start with one of the characters (`-infinity`). Header cells SHALL be guarded the same way. The guard SHALL apply to every string cell of every column, whatever its name or type.

#### Scenario: Formulas are text

- **WHEN** the values `=1+1`, `+7`, `-2`, `@SUM(A1)`, a value starting with a tab and a value starting with CR are exported as text
- **THEN** the cells are `'=1+1`, `'+7`, `'-2`, `'@SUM(A1)`, `'<TAB>...` and `'<CR>...` (quoted as CSV requires)

#### Scenario: Numbers are not damaged

- **GIVEN** a `number` column with `-5` and `-0.25`
- **WHEN** it is exported as CSV
- **THEN** the cells are `-5` and `-0.25`, with no quote

#### Scenario: A text that looks like a number

- **GIVEN** a `text` column with the value `-5`
- **WHEN** it is exported as CSV
- **THEN** the cell is `'-5`

#### Scenario: A header

- **GIVEN** a widget whose title (a table label) is `=HYPERLINK("http://x","go")`
- **WHEN** it is exported as CSV
- **THEN** the header cell is `"'=HYPERLINK(""http://x"",""go"")"`

#### Scenario: Normal text is untouched

- **WHEN** the values are `Acme`, `a-b`, `x=1` and `1+1`
- **THEN** none has a quote added

### Requirement: Excel format

`format=xlsx` SHALL write an Office Open XML workbook (`Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`) that Excel, LibreOffice, Numbers and Google Sheets open without a repair prompt. It SHALL have the sheet "Data" first and the sheet "About" second. "Data" has the header row (bold, frozen) and one row per result row; strings are inline string cells; numbers are numeric cells at full precision, with the cell format `0.00` for `currency` columns and measures, `0.00%` for `percent` ones and General otherwise; a `date` is a date cell formatted `yyyy-mm-dd`; a `timestamp` is a date-time cell in UTC formatted `yyyy-mm-dd hh:mm:ss`; a value that is not a valid date in the 1900 date system (before 1900-03-01, or not parsable) is a text cell; booleans are boolean cells; a missing value is an empty cell. Text longer than 32 767 characters SHALL be cut at that length; characters that XML 1.0 forbids SHALL be replaced by U+FFFD. The writer SHALL NOT emit a formula (`<f>`), hyperlink, external link, macro, drawing or data connection anywhere, so no text can become a formula, and no quote prefix is written. "About" SHALL list the widget's title, the time of the export (UTC), the filters applied (the sentences of `dashboardFilters.applied`), the number of rows, "Times are UTC.", and, when the result was cut, "The result was cut at <n> rows." It SHALL NOT hold the source's name, a table name, the SQL or the actor.

#### Scenario: A workbook

- **WHEN** a DataTable with a text, a currency, a date and a boolean column is exported as `xlsx`
- **THEN** the answer is a ZIP whose central directory and CRC-32 values agree with its entries and which holds `[Content_Types].xml`, `xl/workbook.xml` and the two worksheets, every part is well-formed XML, the sheets are named "Data" and "About", and the numbers are numeric cells

#### Scenario: Text cannot be a formula

- **GIVEN** text values `=1+1`, `+7`, `-2`, `@SUM(A1)` and a header `=HYPERLINK("x")`
- **WHEN** the file is exported as `xlsx` and every part is read
- **THEN** each text is an inline string with its text unchanged (no quote added), and no part contains `<f` or a `hyperlink` element

#### Scenario: Dates and times

- **WHEN** a `date` `2026-03-01` and a `timestamp` `2026-03-01T14:30:00.000Z` are exported
- **THEN** they are numeric cells with the serial numbers `46082` and `46082.604166666664` and the date and date-time formats; and `1850-01-01` is a text cell

#### Scenario: Awkward characters

- **WHEN** a value contains `<`, `&`, a quote, a U+0008 control character and 40 000 characters
- **THEN** the XML is well-formed, the control character is U+FFFD and the text is cut at 32 767 characters

#### Scenario: The About sheet

- **GIVEN** the dashboard filter "Plan is Pro" and a result cut at the cap
- **WHEN** the file is exported as `xlsx`
- **THEN** "About" lists the title, the UTC time, "Plan is Pro", the row count, "Times are UTC." and "The result was cut at <n> rows."; and it holds no source name, table name, SQL or actor

### Requirement: Response headers and file name

The answer SHALL carry `Content-Disposition: attachment; filename="<ascii name>"; filename*=UTF-8''<percent-encoded name>`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Paneloom-Truncated: true|false` and `X-Paneloom-Rows: <n>` (the data rows written). The name SHALL be made from the widget's `title` (else the widget's id, else `export`) and nothing else: Unicode NFC; each of `/ \ : * ? " < > |`, every control character, DEL, U+2028, U+2029, zero-width and bidirectional controls replaced by a space; whitespace collapsed and trimmed; leading dots and hyphens and trailing dots and spaces removed; at most 100 code points; a Windows device name (`CON`, `PRN`, `AUX`, `NUL`, `COM1` to `COM9`, `LPT1` to `LPT9`, any case, with or without an extension) prefixed with `_`; `-truncated` appended when the result was cut; then the extension `.csv` or `.xlsx`. `filename*` SHALL be that name percent-encoded as RFC 5987 requires (including `'`, `(`, `)`, `*`); the quoted `filename` SHALL be the same name with every character outside `A-Za-z0-9 ._-` replaced by `_`. No byte of the header SHALL come from anything but the title, the extension and `-truncated`.

#### Scenario: A plain title

- **WHEN** the widget "Revenue by month" is exported as `xlsx`
- **THEN** `Content-Disposition` is `attachment; filename="Revenue by month.xlsx"; filename*=UTF-8''Revenue%20by%20month.xlsx`

#### Scenario: A hostile title

- **GIVEN** a title `../../etc/pa"sswd` followed by CR LF and `X-Evil: 1`
- **WHEN** it is exported
- **THEN** the header has no quote inside the quoted name, no CR or LF, no `/`, no `..` at the start, and no second header exists in the answer

#### Scenario: Cyrillic and emoji

- **WHEN** the title is `Продажі за місяць 📈` and the format is `csv`
- **THEN** `filename*` is `UTF-8''` followed by the percent-encoded UTF-8 of `Продажі за місяць 📈.csv`, and `filename` is the same name with each Cyrillic letter and the emoji replaced by `_` (the spaces and `.csv` kept)

#### Scenario: A device name and an empty name

- **WHEN** the title is `con` and, for another widget, only `///`
- **THEN** the names are `_con.csv` and the widget's id (`export` when the id is empty), with the extension

#### Scenario: Truncated

- **GIVEN** `QUERY_MAX_ROWS=2` and a widget whose query matches 5 rows
- **WHEN** it is exported
- **THEN** `X-Paneloom-Truncated` is `true`, `X-Paneloom-Rows` is `2`, the name ends `-truncated.csv`, and with `xlsx` the About sheet says the result was cut; with no cut the header is `false` and the name has no suffix

### Requirement: Streaming and memory

The file SHALL be written to the answer in chunks. CSV SHALL be produced from the rows in chunks of at most 500 rows with the event loop yielded between chunks, and SHALL stop when the client closes the connection. The Excel parts SHALL be built in chunks of at most 500 rows with a yield between them and compressed with an asynchronous compressor, so the event loop is never held by a synchronous loop over all rows or by a synchronous compression of a whole part; its memory is bounded by the row cap and the column count. Every error that can come from the query, the budget or the request SHALL be raised before the first byte of the file, as a JSON error with its status; a failure after the first byte SHALL end the connection without a normal end of body.

#### Scenario: The loop stays free

- **GIVEN** 10 000 rows
- **WHEN** an export is written while `GET /livez` is polled every 10 ms
- **THEN** no poll waits longer than 250 ms

#### Scenario: Errors come before the file

- **WHEN** the query fails with `query_rejected`
- **THEN** the answer is a JSON `422` with no `Content-Disposition` header

#### Scenario: Large result

- **GIVEN** 10 000 rows of 8 columns
- **WHEN** it is exported in both formats
- **THEN** the files are complete, the row counts match `X-Paneloom-Rows`, and the process's resident memory stays below the figure recorded by the measurement task

### Requirement: Nothing else is written or sent

The export SHALL write nothing to a source (the read-only layers apply unchanged), SHALL NOT call a model, and SHALL NOT log a cell, a header, a title, a file name or a filter value. Its log line SHALL hold the ids, the format, the counts and the status only.

#### Scenario: Canaries

- **GIVEN** a row value `CANARY-ROW`, a title `CANARY-TITLE` and a filter value `CANARY-FILTER`
- **WHEN** the widget is exported
- **THEN** the log output and the audit row's `text` contain none of the three (the audit row's `params` may hold the filter value, as a run row does)

### Requirement: The export follows the run's access

This requirement extends "Exporting a widget's data needs viewer" of the living `roles` and the export routes of `widget-export`. The export SHALL need `view` on the dashboard and nothing more, so that anyone who can run a widget can export it. The access lookup SHALL precede the run slot, the source budget and the query: a caller with no level gets the `404` of an unknown dashboard with no query run and no budget unit taken. An export SHALL still return no row that a run of the same widget by the same caller does not return; a change that lets it return more SHALL raise its level in the same change.

#### Scenario: No grant, no query

- **GIVEN** a restricted dashboard and a caller with no grant
- **WHEN** the caller posts the export with `format=csv`
- **THEN** the answer is `404` `dashboard_not_found`, the source received no statement and the budget is unchanged

#### Scenario: A view grant exports

- **GIVEN** a `view` grant on the dashboard and none on its source
- **WHEN** the caller exports a DataTable
- **THEN** the answer is `200` with a file
