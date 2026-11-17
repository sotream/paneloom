## ADDED Requirements

### Requirement: The export route

`POST /api/v1/dashboards/{id}/widgets/{widgetId}/export?format=csv|xlsx` SHALL answer a file with the rows of the widget's query under the dashboard filters in the body. The body is the run route's: `{ filters?: [{ filterId, value }] }`, parsed and validated by the same code (at most 24 filters, the same value shapes, the same `400` for a bad body). `format` SHALL be required and exactly `csv` or `xlsx`; a missing or other value SHALL be `400` `invalid_request` at `/format`. Checks SHALL run in this order and stop at the first failure: authentication, role, CSRF (a cookie session needs `x-paneloom-csrf`), the export window (`rate-limits`), the dashboard (`404` `dashboard_not_found`), the widget (`404` `widget_not_found`), `format` and the body (`400`), a Filter widget (`422` `not_exportable`), then the run slots, the source budget and the query. Nothing SHALL be taken from a budget or slot, and no audit row written, for a call refused before the slots.

#### Scenario: A CSV file

- **GIVEN** a DataTable widget "Top accounts" with 3 rows
- **WHEN** `POST .../export?format=csv` is sent with `{}`
- **THEN** the answer is `200`, `Content-Type` is `text/csv; charset=utf-8`, the body starts with the bytes `EF BB BF`, then the header record and 3 records, each ending with CRLF

#### Scenario: Filters apply

- **GIVEN** the Filter widget `plan` and a dashboard filter `{ filterId: "plan", value: "Pro" }`
- **WHEN** the same widget is exported with that body
- **THEN** the file holds exactly the rows `POST .../run` returns for that body

#### Scenario: The format is required

- **WHEN** the call has no `format`, `format=pdf` or `format=CSV`
- **THEN** each is `400` `invalid_request` and no slot, budget unit or audit row is used

#### Scenario: A Filter widget

- **WHEN** the widget is a Filter
- **THEN** the answer is `422` `not_exportable`, and no slot, budget unit or audit row is used

#### Scenario: Unknown widget and bad filters

- **WHEN** the widget id is unknown, and then the body has a filter that is not a Filter widget's id
- **THEN** the answers are `404` `widget_not_found` and `400` `invalid_request`

### Requirement: What is exported

The file SHALL hold the result of the widget's own query, with the dashboard filters applied exactly as a run applies them (the same `applyFilters`, the same date-range rule), in the order the query returns (`orderBy`), with the widget's `limit` and the server's `QUERY_MAX_ROWS`; the cap SHALL NOT be lifted. The export SHALL run the one query and no extra aggregates (no comparison, missing-value, repeats or non-positive query). Columns SHALL be:

- DataTable: every column of `props.columns` in that order, including those a narrow widget hides on the screen; a `delta` column is followed by a column for its `previous` alias headed "<label>, previous";
- KpiCard, LineChart, BarChart: the result's columns in compiled order, headed by their alias;
- Filter: not exportable.

Values SHALL be the run's values: numbers at the precision the run returned (the screen's rounding is not applied), `date` as `YYYY-MM-DD`, `timestamp` as ISO 8601 in UTC, booleans, and a missing value as an empty field or cell. A sort a person chose in a table and a chart's folding into "Other" SHALL NOT affect the file. The header of a column SHALL be its label (DataTable) or alias, followed by `, <suffix>` where the suffix is the widget's `unit` when it has one; otherwise the source's currency code for a `currency` column or measure when the source has a currency; otherwise `fraction` for a `percent` column. The file SHALL NOT contain SQL, the source's or table's name, a column that the widget does not use, or any value outside the widget's result.

#### Scenario: Rows behind a chart

- **GIVEN** a BarChart with `top` 7 over 16 categories
- **WHEN** it is exported
- **THEN** the file has 16 data rows in the query's order and no "Other" row

#### Scenario: A table's hidden columns

- **GIVEN** a DataTable with 6 columns that shows 4 at the widget's width
- **WHEN** it is exported
- **THEN** the file has all 6 columns in the table's order, and a delta column is followed by its "previous" column

#### Scenario: Full precision, ISO dates

- **GIVEN** a currency column with the value `1344500.5` and a `date` column with `2026-03-01`
- **WHEN** the widget is exported
- **THEN** the CSV cells are `1344500.5` and `2026-03-01`, and the header of the first is "<label>, USD" when the source's currency is `USD` and the widget has no `unit`

#### Scenario: A KPI card

- **WHEN** a KpiCard with a time bucket is exported
- **THEN** the file has its bucket and value columns, one row per bucket, and no comparison column, and exactly one query ran on the source

#### Scenario: A title that is not data

- **WHEN** a widget is exported
- **THEN** the body contains neither the SQL, nor the source's name, nor the table's name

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
