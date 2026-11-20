# mysql-introspection Specification

## Purpose
TBD - created by archiving change mysql-adapter. Update Purpose after archive.

## Requirements

### Requirement: Schema shape from information_schema

`introspect(connection, options?)` of the MySQL adapter SHALL return `{ namespace, tables, truncated }` for the source's database, in one transaction started with `START TRANSACTION READ ONLY`, with a statement time of 10 seconds for each catalog read. `namespace` is the database. `tables` holds the base tables, views and (MariaDB) system-versioned tables of the database that the account may read (`information_schema.TABLES`, `TABLE_TYPE` in `BASE TABLE`, `VIEW`, `SYSTEM VERSIONED`), ordered by the binary value of the name, at most 500 (`truncated` is `true` when there are more). `kind` is `table` or `view`. Each table has its columns in `ORDINAL_POSITION` order, at most 200 (`truncated` is `true` when a table has more), from `information_schema.COLUMNS`, with `name`, `type` (the logical type), `nativeType` (`COLUMN_TYPE`, for example `decimal(12,2)`) and `nullable` (`IS_NULLABLE = 'YES'`). Columns the account may not read SHALL NOT appear. The database name SHALL be passed as a bound parameter. Sequences and system views SHALL NOT be listed. Introspection SHALL accept the options of the Postgres adapter and SHALL reject any other key or value of a wrong type with `invalid_config`.

#### Scenario: The fixture

- **WHEN** `introspect(conn)` is called on the fixture on each CI server
- **THEN** `events` has the columns `id` `number`, `kind` `text`, `amount` `number`, `happened_at` `timestamp`, `ok` `boolean` and `note` `text` (nullable), `accounts` has `id` `number` and `email` `text`, and no `samples`, `values`, `distinct` or `redacted` key appears

#### Scenario: Only what the account may read

- **GIVEN** an account with `SELECT` on `events` and column-level `SELECT (id)` on `accounts`
- **WHEN** it introspects
- **THEN** `events` has all columns and `accounts` has only `id`

#### Scenario: Tables of another database are not read

- **GIVEN** a second database on the same server with a table `secret`
- **WHEN** the source's connection introspects
- **THEN** `secret` is not listed, and a query with `table: "secret"` fails `unknown_table`

#### Scenario: Limits

- **GIVEN** a database with 501 tables and a table with 201 columns
- **WHEN** it is introspected
- **THEN** 500 tables and 200 columns of that table are returned and `truncated` is `true`

### Requirement: Type mapping

The logical type of a column SHALL follow `DATA_TYPE` and `COLUMN_TYPE`: `number` for `tinyint` that is not `tinyint(1)`, `smallint`, `mediumint`, `int`, `integer`, `bigint`, `decimal`, `numeric`, `float`, `double`, `real` and `year`; `boolean` for a `COLUMN_TYPE` that starts with `tinyint(1)` (signed, and `tinyint(1) unsigned` where the server keeps the width, which is MariaDB) and for `bit(1)`; on MySQL 8.4 the display width of an unsigned `tinyint(1)` is dropped (its `COLUMN_TYPE` is `tinyint unsigned`), so there it is `number`, because the server no longer says it was a boolean; `text` for `char`, `varchar`, `tinytext`, `text`, `mediumtext`, `longtext`, `enum`, `set` and `uuid`; `date` for `date`; `timestamp` for `datetime` and `timestamp`; `other` for everything else (`time`, `json`, the `blob` and `binary` types, the `geometry` types, `bit(n)` with n above 1, `vector`). A MariaDB `JSON` column is `longtext` in the catalog and SHALL be `text`. `nativeType` SHALL be the exact `COLUMN_TYPE`.

#### Scenario: Every type

- **GIVEN** a MySQL-only table with one column of each type above, created on each CI server (`BOOLEAN`, `tinyint(1)`, `tinyint(4)`, `bit(1)`, `bit(8)`, `decimal(30,10)`, `bigint unsigned`, `year`, `enum`, `set`, `datetime(3)`, `timestamp`, `time`, `json` on MySQL and MariaDB, `blob`, `varbinary(16)`, `point`)
- **WHEN** it is introspected
- **THEN** the logical types are those above, `BOOLEAN` and `tinyint(1)` are `boolean`, `tinyint(4)` is `number`, a MariaDB `json` is `text`, and every `nativeType` equals the server's `COLUMN_TYPE`

#### Scenario: The width of tinyint(1)

- **WHEN** `BOOLEAN`, `tinyint(1)` and `tinyint(1) unsigned` columns are created on MySQL 8.4 and on MariaDB 10.11 and 11.8
- **THEN** `BOOLEAN` and `tinyint(1)` are `boolean` on every server; `tinyint(1) unsigned` is `boolean` on MariaDB (its `COLUMN_TYPE` is `tinyint(1) unsigned`) and `number` on MySQL 8.4 (its `COLUMN_TYPE` is `tinyint unsigned`)

### Requirement: Enum order

A `text` column whose `DATA_TYPE` is `enum` SHALL carry `enumValues`: the labels of its `COLUMN_TYPE` in the order written (`enum('a','b','it''s')`: a doubled quote is one quote; a label that contains a comma or a parenthesis is read inside its quotes), at most 200; a column with more labels, a `set` column and a hidden column SHALL have none. A dimension on such a column SHALL carry `enumOrder` with the labels in that order, as for a Postgres enum, and an `ORDER BY` on it SHALL follow the same order (MySQL sorts an enum by its index).

#### Scenario: Labels

- **GIVEN** a column `size enum('small','medium','large','it''s, (x)')`
- **WHEN** it is introspected
- **THEN** `enumValues` is `["small", "medium", "large", "it's, (x)"]`

#### Scenario: Sort order

- **GIVEN** rows with the four sizes
- **WHEN** a query with the dimension `size` and `orderBy` `size` ascending is run
- **THEN** the rows come in the order `small`, `medium`, `large`, `it's, (x)`, and the result column has `enumOrder` equal to `enumValues`

#### Scenario: Too many labels

- **GIVEN** an enum with 201 labels
- **WHEN** it is introspected
- **THEN** the column has no `enumValues`

### Requirement: Hidden columns and personal-looking columns follow the same rules as Postgres

The MySQL adapter SHALL use the same hidden-column rules as the Postgres adapter, from the same module: a column named by `redactColumns` (a bare `*.name` or `table.column`) or, unless `redactDefaults` is `false`, matching the sensitive pattern, SHALL have `redacted: true` whatever the options and SHALL have no `samples`, `values`, `distinct` or `enumValues`; `compile` SHALL refuse a field on it with `column_hidden`. A text column whose name matches the personal, free-text or people pattern, a `uuid` column and a `char(36)` column SHALL get no category values. Every constant (`CATEGORY_MAX` 20, `CATEGORY_CHARS` 64, the first 10 000 non-null rows, 5 seconds a column and 20 seconds in all for category values; at most 10 samples read from 1000 rows, none for `other` columns; the distinct band 25 to 100, the exact bound 51, 2 seconds a column, 10 seconds in all, at most 40 columns) SHALL be the one the Postgres adapter uses, imported from one module, and a change of one SHALL change both.

#### Scenario: Hidden

- **GIVEN** `redactColumns: ["accounts.email"]`, and a column `password_hash`
- **WHEN** the fixture is introspected with `samples: 3, values: true, distinct: true` on each CI server
- **THEN** `accounts.email` and `password_hash` have `redacted: true` and none of `samples`, `values`, `distinct`

#### Scenario: One set of constants

- **WHEN** the constants exported by the module that both adapters import are changed in a test
- **THEN** the Postgres and the MySQL introspection both use the changed value, and no copy of a constant remains in `postgres/` or `mysql/`

#### Scenario: Compile refuses a hidden column

- **WHEN** a query reads `accounts.email` after `redactColumns: ["accounts.email"]`
- **THEN** `compile` throws `column_hidden` with the path of the field, and the MySQL adapter sends nothing

### Requirement: Sample values and category values

With `samples: n` (0 to 10) the adapter SHALL read, for each column that is not `other` and not hidden, at most `n` distinct non-null values from the first 1000 non-null rows, as ``SELECT DISTINCT `c` AS v FROM (SELECT `c` FROM `db`.`t` WHERE `c` IS NOT NULL LIMIT 1000) AS s LIMIT n`` (the integers are validated and written into the text), cut to 100 characters. With `values: true` it SHALL read, for each text column that qualifies, ``SELECT DISTINCT CAST(`c` AS CHAR) AS v FROM (SELECT `c` FROM `db`.`t` WHERE `c` IS NOT NULL LIMIT 10000) AS s LIMIT 21``, and set `values` only when there are 1 to 20 of them, none longer than 64 characters, and drop `samples` for that column. Because of the `CAST` the profile folds case variants into one value on every collation, binary ones included, which is the intended behaviour for a reader of a dashboard. A read that fails or times out SHALL skip that column and SHALL NOT fail the introspection (a failing statement does not abort a MySQL transaction, so there is no savepoint). Each read SHALL have its own statement time. These statements are fixed text written by the adapter; they SHALL NOT take a name from anywhere but the introspected catalog, quoted with backticks.

#### Scenario: Samples

- **WHEN** `introspect(conn, { samples: 3 })` is called
- **THEN** `events.kind` has 3 distinct samples from `signup`, `purchase`, `refund`, no sample is `null`, and `events.note` with `redactColumns: ["events.note"]` has `redacted: true` and no samples

#### Scenario: Category values

- **WHEN** `introspect(conn, { values: true })` is called on the fixture
- **THEN** `events.kind` has `values` `["purchase", "refund", "signup"]` (in any order), `events.note` has none (`note` is on the exclusion list of free-text names), and no `samples` appear on a column that has `values`

#### Scenario: Case variants are one value on every collation

- **GIVEN** a text column with the values `Paid`, `paid`, `PAID`, once under `utf8mb4_0900_ai_ci` or `utf8mb4_general_ci` and once under `utf8mb4_bin`
- **WHEN** `values: true` is read
- **THEN** each column has one value, because `CAST(c AS CHAR)` leaves the column's collation and the `DISTINCT` compares in the connection's case-insensitive collation; the docs say that the profile folds case on every collation, while text matching, `eq`, `in` and the distinct counts follow the column's collation

### Requirement: Distinct counts

With `distinct: true` each column that is not `other` and not hidden SHALL get an estimate when it is the first column of an index: the largest `information_schema.STATISTICS.CARDINALITY` of an index with `SEQ_IN_INDEX` 1 on it. A column with no estimate, or with an estimate from 25 to 100, SHALL be counted exactly up to 51 distinct values with ``SELECT count(*) FROM (SELECT DISTINCT `c` FROM `db`.`t` WHERE `c` IS NOT NULL LIMIT 51) AS s``, for at most 40 columns, 2 seconds each and 10 seconds in all; a count that fails leaves the estimate as it was. `distinct` is `n` when `n` is below 51 and `max(n, estimate)` otherwise. No value leaves the source. `TABLE_ROWS` SHALL NOT be read.

#### Scenario: Counts

- **GIVEN** the fixture and a table whose column `status` has 7 values and is not indexed, and a column `code` with 300 values that is the first column of an index that has been analysed
- **WHEN** `introspect(conn, { distinct: true })` is called
- **THEN** `status` has `distinct` `7`, `code` has `distinct` of about 300 (from the statistics), and a hidden column has none

#### Scenario: Stale statistics

- **GIVEN** an index whose statistics say 3 distinct values while the column has 60
- **WHEN** it is introspected with `distinct: true`
- **THEN** the exact count is not run for it (3 is below the band), and the docs say the estimate can be stale, so the filter rule may treat it as a small list; the test records this as the known limit

### Requirement: Introspection failures

A failure while introspecting SHALL be a `DataError` mapped as for execution, within 60 seconds in all; a server that stops answering SHALL end with `timeout` by destroying the session; the call SHALL not leave a session in a transaction. An account with no privilege on any table gets `{ tables: [], truncated: false }`.

#### Scenario: Nothing to read

- **GIVEN** an account with `USAGE` only
- **WHEN** it introspects
- **THEN** `tables` is `[]`

#### Scenario: A stalled server

- **GIVEN** a TCP listener that answers the handshake and the setup and then nothing
- **WHEN** `introspect` is called
- **THEN** it rejects with `timeout` within 65 seconds, and the socket is destroyed
