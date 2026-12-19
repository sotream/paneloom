# Data sources

Reference for `@paneloom/data` (`packages/data`): how Paneloom reads a data source without being able to change it, how a `QuerySpec` becomes SQL, how a CSV file is loaded, and how to write a new adapter.

## Read-only role (PostgreSQL)

Create a login role for Paneloom that can only read. Replace the placeholders; run the script as the owner of the data or a superuser.

```sql
CREATE ROLE paneloom_ro LOGIN PASSWORD '<password>' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT CONNECT ON DATABASE <database> TO paneloom_ro;
GRANT USAGE ON SCHEMA <schema> TO paneloom_ro;
GRANT SELECT ON ALL TABLES IN SCHEMA <schema> TO paneloom_ro;
ALTER DEFAULT PRIVILEGES IN SCHEMA <schema> GRANT SELECT ON TABLES TO paneloom_ro;
ALTER ROLE paneloom_ro SET default_transaction_read_only = on;
ALTER ROLE paneloom_ro SET statement_timeout = '30s';
```

`ALTER DEFAULT PRIVILEGES` applies to tables created later by the role that runs it; add `FOR ROLE <owner>` if another role creates the tables. The adapter does not rely on the role being read-only: it opens read-only sessions and read-only transactions itself, and `describeSession()` reports `roleWritable` (superuser, `CREATE` on the schema or the database, or a write privilege on a table of the schema) and, split from it, `roleCanChangeData` and `roleCanCreate`. The service uses the split: `POST /api/v1/sources` refuses a source when `roleCanChangeData` is true (`422` `source_role_writable`, "This database user can change data. Use a read-only role."), that is a superuser, `INSERT`, `UPDATE`, `DELETE` or `TRUNCATE` on a table of the schema, or membership (direct, through a group, or `NOINHERIT`) of `pg_read_server_files`, `pg_write_server_files` or `pg_execute_server_program`. A role that can only create (`CREATE` on the schema or the database) connects, and the `201` answer carries `warnings: [{ "code": "role_can_create", "schema": "..." }]`; the source row shows "This role can create tables in <schema>. Use a role that can only read." until the list is loaded again. On PostgreSQL 14 and older every role has `CREATE` on schema `public` by default, so expect the warning there until `REVOKE CREATE ON SCHEMA public FROM PUBLIC;` is run (PostgreSQL 15 and later have no such default). Sources stored before this check are not checked again.

## Read-only account (MySQL and MariaDB)

Create an account that can only read the one database, with direct grants and no roles:

```sql
CREATE USER 'paneloom_ro'@'%' IDENTIFIED BY '<a long random password>';
GRANT SELECT ON `<database>`.* TO 'paneloom_ro'@'%';
```

A `mysql` source is checked at registration the way a PostgreSQL one is: the adapter reads `SHOW GRANTS` for the account and for its active roles and refuses the source (`422` `source_role_writable`) when a privilege that counts on the source's database can change data or the server. `SELECT`, `USAGE`, `SHOW VIEW`, `SHOW DATABASES`, `REFERENCES`, `EXECUTE`, `PROCESS`, `REPLICATION CLIENT` and `SHOW_ROUTINE` are harmless; `CREATE`, `CREATE VIEW`, `CREATE TEMPORARY TABLES`, `CREATE ROUTINE`, `INDEX` and `LOCK TABLES` only warn (`role_can_create`); every other privilege, and every name the check does not know, refuses the account. The check fails closed: a grant line that does not parse, or a role whose grants cannot be read, refuses the account with "Paneloom could not confirm that this database user can only read. Use an account with direct grants and no roles."

MariaDB names `REPLICATION CLIENT` `BINLOG MONITOR` (and `REPLICATION SLAVE ADMIN`, `SLAVE MONITOR` and similar from 10.5). The check does not know those names, so they count as privileges that change data and **refuse the role**: do not give the reading account `BINLOG MONITOR`, or any privilege that is not in the harmless list above. On MySQL and MariaDB the read-only transaction does not stop `SELECT ... INTO OUTFILE`, `GET_LOCK`, user variables or writes to temporary tables; the SQL check and this account check are what stop them.

A value rule (see [api.md](api.md), `value-rules`) reads a text column as a `CASE` over the exact raw values it lists (the values and the name are parameters); on MySQL and MariaDB the test is by binary value, so no collation merges a spelling the rule does not list. A merge name with characters outside the column's character set is converted lossily by MySQL and MariaDB.

Text comparison follows the collation of the column on MySQL and MariaDB: under the usual case-insensitive collations (`utf8mb4_0900_ai_ci`, `utf8mb4_general_ci`) `eq`, `in` and `not_in` treat `Paid` and `paid` as one value, `count_distinct`, `GROUP BY` and the distinct counts of the schema count them once, and under an accent-insensitive collation `é` and `e` are one, where PostgreSQL compares exactly. The category-values profile (`values: true`) is the exception: it folds case variants into one value on every collation, a binary one included. `contains` and `starts_with` ignore case on both. A `DATETIME` column has no time zone and is read as UTC (the session time zone is `+00:00`, so a `TIMESTAMP` is read in UTC too); a database that stores local time is bucketed by its local clock. A `tinyint(1)` column is a boolean, with any non-zero value true. A number filter is sent as a double, so an equality on a `DECIMAL` with more than 15 significant digits can miss.

## Large databases: give Paneloom views

When a source has more tables than fit in one prompt, Paneloom first picks the tables that look relevant to the question (see "Table selection" in `docs/model.md`). That works, but the better setup is a short list of views: create one view for each main business question and give the read-only role access to those views only. The role then sees only the views, so the whole schema fits and no selection is needed, and each view has clear column names and the joins already written. A view has no foreign keys, so put the joins in the view.

PostgreSQL: the view runs with the rights of its owner (the default, `security_invoker` off), so the read-only role needs `SELECT` on the view and no grant at all on the base tables. Put the views in their own schema and use that schema as the source's schema; do not run the schema-wide `GRANT SELECT ON ALL TABLES` of the section above for the base schema.

```sql
CREATE SCHEMA paneloom_views;
CREATE VIEW paneloom_views.account_revenue AS
  SELECT a.id AS account_id, a.segment, i.amount AS revenue
  FROM crm_accounts a JOIN fin_invoices i ON i.account_id = a.id;
GRANT USAGE ON SCHEMA paneloom_views TO paneloom_ro;
GRANT SELECT ON paneloom_views.account_revenue TO paneloom_ro;
```

MySQL and MariaDB: create the view with `SQL SECURITY DEFINER` (the default), so it reads the base tables with its definer's rights, and grant the account `SELECT` on the view only, with no grant on the base tables:

```sql
CREATE SQL SECURITY DEFINER VIEW `<database>`.`account_revenue` AS
  SELECT a.id AS account_id, a.segment, i.amount AS revenue
  FROM `<database>`.`crm_accounts` a JOIN `<database>`.`fin_invoices` i ON i.account_id = a.id;
GRANT SELECT ON `<database>`.`account_revenue` TO 'paneloom_ro'@'%';
```

Keep the role read-only as before: the rights that read the base tables belong to the view's owner, never to the Paneloom role. Introspection lists only what the role can read, so a table without a grant does not appear in Paneloom at all.

## Read-only enforcement

Five layers, each tested on its own:

1. The query language has no write form: `QuerySpec` allows a closed set of aggregations, operators and buckets, nothing else.
2. `execute` runs only a `Compiled` object that `compile` produced; copies and hand-made objects are refused (`invalid_compiled`).
3. `assertSingleSelect` checks the SQL text against the small token set the compiler writes (`not_a_select`). It accepts one join form and no other: `LEFT JOIN <schema>.<table> AS <name> ON <a>.<k> = <b>.<k> [AND ...]`, one to four times, after `FROM <schema>.<table>`; a comma join, `INNER`, `RIGHT`, `CROSS`, `NATURAL`, `USING`, a subselect or any other `ON` condition is refused.
4. Every session has `default_transaction_read_only = on`, and every query runs in an explicit `BEGIN READ ONLY` transaction that is always rolled back.
5. The database role, ideally the one above, which refuses writes on its own.

On MySQL and MariaDB the layers have the same numbers and these differences. Layer 3 is a MySQL token list (no `INTO`, no `@variable`, no function the compiler does not write, one `SELECT`, no quoted name followed by `(`) and matters more, because a read-only transaction there does not stop `SELECT ... INTO OUTFILE`, `GET_LOCK`, user variables or writes to temporary tables. Layer 4 is `SET SESSION TRANSACTION READ ONLY` on every checkout (a statement that ends the explicit transaction, such as DDL, then runs in the session's read-only mode), `START TRANSACTION READ ONLY` for each query and always `ROLLBACK`, with no multiple statements, no `LOCAL INFILE` and a fixed `sql_mode`. Layer 5 is the `SHOW GRANTS` check of the account and its roles described above, which fails closed.

`unsafeExecuteForTests` (entry `@paneloom/data/testing`) runs one SQL statement through the real session setup so the lower layers can be tested without the upper ones. It is for tests only and is not part of the main entry.

## Limits

| Limit | Default | Range |
| --- | --- | --- |
| `timeoutMs` (statement time) | 15000 | 1 to 600000 |
| `maxRows` (rows returned) | 10000 | 1 to 100000 |

`Limits` can also carry a `guard` and an `onGuard` callback, off by default (`defaultLimits` has none): the cost guard. With `guard: { maxCost, maxRows, explainTimeoutMs }` (`maxCost` and `maxRows` integers from 0 to 1000000000000, `0` is off, both `0` sends nothing; `explainTimeoutMs` 1 to 10000) `execute` first asks the database for the plan of the very statement it is about to run, in the same session and read-only transaction (`EXPLAIN (FORMAT JSON)` of the cursor, never `ANALYZE`, so the query is planned and not run), and rejects with `too_expensive` without sending the query when the plan's `totalCost` is above `maxCost` or its `heldRows` above `maxRows`. `details` of that error: `reason` (`rows` or `cost`), `estimated` and `limit` (integers of that reason), `estimatedCost` and `estimatedRows`. A timeout of the estimate is `timeout`, no permission is `permission_denied`, a lost connection `connection_failed`; an estimate that cannot be read (another SQLSTATE, an answer that is not the expected JSON) does not stop the query: it runs under its own limits and `onGuard({ result: "unavailable", reason })` says so (`onGuard({ result: "passed" })` after a passed check). The estimate counts in `durationMs`, and `execute` settles within `timeoutMs + explainTimeoutMs + 5000`. An adapter without `estimate` ignores `guard`. The numbers are the planner's estimates: they can be wrong when statistics are missing or stale, so the guard complements the timeout and the caps and does not replace them.

`estimate(connection, compiled, { timeoutMs, signal?, nodes? })` is the optional adapter function behind it, for callers that want the plan itself: it resolves with `{ totalCost, planRows, heldRows, nodes? }` (`totalCost` in the database's own units, `planRows` the rows the top node returns, `heldRows` the most rows one step (sort, hash, window, materialise) must hold, `0` when none; with `nodes: true` the steps in plan order as `{ type, relation?, index?, rows, cost, depth }`), and rejects with `estimate_unavailable` when the answer cannot be read. It validates `compiled` as `execute` does and never runs the query. The names in `nodes` stay inside the process. On MariaDB the estimate has no `totalCost` (its `EXPLAIN FORMAT=JSON` gives no total cost): the guard compares the rows only, so `maxCost` does not apply to a MariaDB source.

With `guard.nodes: true` the one estimate of the guard also gives the steps of its plan: the `passed` event of `onGuard` (`{ result: "passed", nodes }`) and the `details.nodes` of a `too_expensive` error carry them, and no second `EXPLAIN` is sent; without it the event and the details are exactly what they were. A node that reads its table in full has `fullScan: true`: on PostgreSQL a `Seq Scan`, on MySQL and MariaDB `access_type` `ALL` (MySQL 8.4, MariaDB 11.8 and 10.11 all write it so for a table read in full; a full index scan, `index`, is not marked). The nodes stay in the process: a service never puts a node type, a plan or an index name in an answer, a log line or a metric. `indexAdvice` turns them into advice only for a relation whose key has no index, so on InnoDB (MySQL and MariaDB), which indexes every foreign key, it gives none; the view suggestion of a refusal needs no node of its own. `Dialect.createIndex` and `createView` (PostgreSQL and MySQL/MariaDB) write the text of a suggested index and view for `suggestIndexSql` and `suggestViewSql`: the MySQL text is `CREATE INDEX \`name\` ON \`db\`.\`table\` (\`columns\`);` with no `CONCURRENTLY` and no comment line of its own, and `CREATE VIEW \`db\`.\`name\` AS SELECT ...;`; every identifier is quoted with a backtick doubled, must be made of letters, digits, `_`, `$`, space and hyphen (at most 63 characters), and the text is returned, never executed. MySQL and MariaDB joins need InnoDB tables with foreign keys the account can read (MyISAM has no foreign keys, so such a source has no relation), a foreign key to a column that is not unique is not a relation, and every join is a `LEFT JOIN` written in the one form the SQL check accepts.

`QuerySpec.limit` (1 to 10000) and `maxRows` both apply; `truncated` is `true` only when rows were dropped by `maxRows`. A query that is still running when the time passes, or when the `AbortSignal` fires, is cancelled on the server. Connections use a pool of at most 4 sessions, a connect timeout of 10 seconds, and the session settings `timezone = UTC`, `search_path = pg_catalog`, `application_name = paneloom-source`. On MySQL and MariaDB the pool is the same (at most 4 sessions, a connect timeout of 10 seconds) and every checkout sets `time_zone = '+00:00'`, a fixed `sql_mode`, the session read-only mode and the statement time (`max_execution_time` in milliseconds on MySQL, `max_statement_time` in seconds on MariaDB); a statement that is still running when the time passes is stopped with `KILL QUERY` on a second session.

## Values

Results are JSON values: integers, floats, `bigint` and `numeric` become numbers (values beyond 2^53 lose precision; non-finite values become `null`); `boolean` stays boolean; `date` is `YYYY-MM-DD`; `timestamp` (read as UTC) and `timestamptz` are ISO 8601 UTC strings with milliseconds and `Z`; every other type is its PostgreSQL text form; `NULL` is `null`.

`contains` and `starts_with` are case-insensitive and match `%`, `_` and backslash literally. `not_in` does not return rows where the column is `NULL`. `NULL` values sort last in both directions.

## Schema introspection

`introspect(connection, { samples, redactColumns, redactDefaults })` lists the tables, views and materialized views of one schema (default `public`) that the role may read, with logical types (`number`, `text`, `boolean`, `date`, `timestamp`, `other`). `values: true` also gives each category column (a `text` column that is not a uuid, not hidden, whose name is not on the exclusion list (personal data, free text, people; see `docs/model.md`), with at most 20 distinct values of at most 64 characters among the first 10 000 non-null rows) `values`, all its distinct values and no `samples`; each read has its own savepoint and a 5 second timeout, so a slow column is skipped. Sample values are off by default, limited to 10, never collected for `other` columns, and never for columns whose name looks sensitive (password, secret, token, key, card ...) unless `redactDefaults: false`. Every hidden column (the `redactColumns` list, and the default pattern unless `redactDefaults: false`) always has `redacted: true`, whatever the options. `toSourceSchema(sourceId, schema)` gives the group 2 `SourceSchema` for `validateDashboard`, without the columns flagged `redacted` (a query on one is an unknown column), and `compile` refuses a field on a flagged column with `column_hidden` (path of the field).

`relations: true` adds `Schema.relations`, the foreign keys that a join may use (without the option the key is absent and the result is what it always was). Each is `{ name, from, to, columns: [{ from, to }], childIndexed }`: the constraint's name, the table that holds the key, the table it references, the key columns in constraint order, and whether `from` has a valid index (not partial, no expression; on MySQL and MariaDB not a prefix, full-text or spatial index) that starts with the key columns in that order. A foreign key is listed only when both tables and every key column are readable by the role and in the result (the table and column caps apply), both tables are real tables (not views, materialized views or foreign tables), no key column is hidden (by the default pattern or by `redactColumns`, on either side), the referenced columns are a primary key or a unique key, and it has at most 4 key columns and a name of at most 128 characters; any other foreign key is left out without an error and without a trace, so the list never shows that a hidden or unreadable key exists. At most 500 are returned, ordered by `from`, then `name`, in byte order. On PostgreSQL only constraints of `pg_constraint` with no parent constraint count (a partition's clone is not one), and two catalog reads are added (`pg_constraint`, `pg_index`) to the read-only transaction of the introspection; no user table is read. On MySQL and MariaDB the keys come from `information_schema.KEY_COLUMN_USAGE` and the indexes from `STATISTICS`; InnoDB accepts a foreign key to a column that is not unique, which would make a join return more rows, so such a key is left out, and InnoDB indexes every foreign key of the child table, so `childIndexed` is `true` there. A foreign key that the database does not check (`NOT VALID` on PostgreSQL) is still listed. MariaDB's `information_schema` shows a foreign key only to an account that has a table-level privilege on the child table (`SELECT`, `SHOW VIEW` or `REFERENCES`): an account with column-level grants alone sees no relation of that table (MySQL and PostgreSQL list the relations whose key columns the account may read), so a table-level `REFERENCES` grant on the child table (it reads no data and does not widen the columns the account sees) is what makes its relations visible there. `toSourceSchema` passes `{ name, from, to }` of each relation on to the validator and the model, never a column.

## CSV

`loadCsv` loads a CSV file into a sandbox schema `csv_<datasetId>` of a separate PostgreSQL database, using a writer role that only the loader uses; the adapter then reads it with a read-only role, like any other source. The loader refuses the internal store database (`sandbox_is_internal_store`).

- Limits (override with `limits`): 50 MiB, 1,000,000 data rows, 200 columns, 65,536 bytes per cell, and 30,000,000 cells (rows times columns; a short row counts as a full row of empty cells, so a wide header cannot multiply a small file). A cell is checked while it is read, so an oversized or unterminated quoted cell is refused before it is built.
- Replacing a file: `previewCsv({ input, delimiter?, limits? })` reads the input within `maxBytes` exactly as `loadCsv` does and returns `{ rowCount, delimiter, encoding, columns }` without a database, with the same `DataError` codes; the backend uses it to compare a new file with a source before anything is written. `loadCsv` keeps a `tableName` that already matches `^[a-z][a-z0-9_]{0,62}$` (and is not a reserved name) exactly as given, so a file can be loaded again under the table name of an earlier load; any other `tableName` is sanitised as before.
- Memory: `loadCsv` keeps the file once (as bytes, read in place for UTF-8 and windows-1252) and no rows: it analyses the file in one pass (types per column as the cells arrive, the event loop gets a turn every 2,048 records), then parses it again and inserts in batches. `scanCsv` is that first pass (the analysis without `rows`, plus `rows()` for the second); `analyzeCsv` still returns every row and is for small files and tests.
- Encodings: UTF-8 (BOM optional), UTF-16 with BOM, windows-1252 as the fallback. Delimiters: comma, semicolon, tab, pipe (detected, or `delimiter`). The first row is the header.
- Column names are ASCII `[a-z0-9_]` (accents removed, other scripts become `column`, `column_2`); the original header is kept as `label`.
- Types are inferred from the whole file: `boolean`, `bigint`, `numeric`, `date`, `timestamptz`, else `text`. An empty cell is `NULL`. No cell is ever evaluated; a cell such as `=1+1` is stored as text.
- Loading is one transaction; a failure leaves nothing behind. `dropDataset` removes only schemas that carry the sandbox marker comment.

## Errors

Every function rejects with a `DataError` (`code`, a one-line `message`, optional `path` and `sqlState`). Messages never contain passwords, host names, SQL text or data values. Codes:

`invalid_config`, `connection_failed`, `connection_closed`, `invalid_limits`, `invalid_query`, `unknown_table`, `unknown_column`, `column_hidden`, `unknown_alias`, `duplicate_alias`, `join_no_relation`, `join_ambiguous`, `join_fan_out`, `join_limit`, `join_alias`, `join_disabled`, `type_mismatch`, `unsupported_capability`, `invalid_compiled`, `not_a_select`, `timeout`, `cancelled`, `permission_denied`, `read_only_violation`, `execution_failed`, `too_expensive`, `estimate_unavailable`, `csv_empty`, `csv_too_large`, `csv_too_many_rows`, `csv_too_many_columns`, `csv_cell_too_large`, `csv_too_many_cells`, `csv_malformed`, `csv_invalid_encoding`, `invalid_dataset_id`, `dataset_exists`, `dataset_not_found`, `sandbox_is_internal_store`.

A host that is or resolves to a metadata, link-local, unspecified, multicast or reserved address is refused by the API with `422 source_host_blocked` before any connection; `SOURCE_ALLOWED_NETWORKS` narrows the allowed hosts further ([security.md](security.md)).

A failure to connect also carries `details.reason` (not in `toJSON`, never any host, user, password, certificate or driver text): `host_unreachable`, `auth_failed`, `database_missing`, `schema_missing`, `ssl_required`, `ssl_unsupported`, `certificate_untrusted`, `ssl_failed` or `other`. The adapter chooses it from the driver error's `code` and, to tell an SSL refusal from a wrong password, its text (`parseUrlParts`, `connectionReasons` and `validateCaCertificate` are exported).

The connection is given to the driver part by part (host, port, user, database, a password function, `ssl`), never as a `connectionString`: only the `sslmode` of the URL's query is read (`disable`, `no-verify`, `verify-full`; a stored `require`, `prefer` or `verify-ca` is `verify-full`; none is no TLS), no `PG*` variable and no `.pgpass` is used, a Unix socket host or a URL without a user is `invalid_config`, and a CA certificate is the `ca` key of `connect` (one to 256 PEM certificates, only with `verify-full`).

## Writing an adapter

Implement `DataSourceAdapter`: `type`, `capabilities`, `connect`, `introspect`, `compile(spec, schema, options)`, `execute`, and optionally `estimate`. An adapter for a SQL database does not write its own compiler: it passes a `Dialect` to the shared one (see below). Register it with `createAdapterRegistry().register(adapter)`. Prove it with the conformance suite:

```ts
import { runConformance } from "@paneloom/data/conformance";

const report = await runConformance({
  name: "my-adapter",
  adapter,
  setup: async (fixture) => ({ config: await seed(fixture), teardown: async () => drop() }), // config of a READ-ONLY connection
  blockQueries: async () => ({ release: async () => unlock() }), // optional: makes queries on `events` wait
  attemptWrite: async (connection) => tryToWrite(connection),     // optional: must reject
  badConfigs: [{ config: { url: "..." }, secret: "pw" }],          // optional
  foreignKeysIndexed: false, // optional: true when the server indexes every foreign key (InnoDB), so `childIndexed` is true for all
});
console.log(report.ok, report.results);
```

The fixture's `fixture.relations` are the foreign keys of `orders` that `seed` creates after it loads the rows, so that the orphan row (customer 99) loads: PostgreSQL adds each constraint `NOT VALID`, MySQL and MariaDB add it with `FOREIGN_KEY_CHECKS = 0`; `orders.customer_id` also gets an index (`orders_customer_idx`). The suite does not need a test runner. The 28 checks, in order: `introspect.shape`, `introspect.signals`, `introspect.samples`, `compile.shape`, `compile.rejects-unknown`, `compile.unsupported-capability`, `compile.parameters-only`, `compile.injection-corpus`, `compile.distinct`, `execute.results`, `execute.null-order`, `execute.buckets`, `execute.types`, `execute.row-cap`, `execute.timeout`, `execute.cancel`, `execute.reusable`, `introspect.relations`, `compile.joins`, `execute.joins`, `execute.join-row-count`, `estimate.shape`, `estimate.guard`, `readonly.forged-compiled`, `readonly.write-forms`, `readonly.attempt-write`, `connect.invalid`, `close.idempotent`. A check that needs a missing optional hook, an adapter without `estimate` (the two `estimate.*` checks) or an adapter whose `introspect(..., { relations: true })` returns no `relations` (the four join checks, `introspect.relations`, `compile.joins`, `execute.joins` and `execute.join-row-count`) is reported as skipped.

### The `Dialect`

`compileQuery(spec, schema, capabilities, options, dialect = postgresDialect)` is one body of code for everything that is not SQL text: parsing the `QuerySpec`, the order of errors (every `DataError` code and `path`), the checks of tables, columns, aliases, capabilities and types, the whole-day rewrite of a date-only value on a timestamp column, the `distinct` and `extraRow` options, and the `columns` and `enumOrder` of the result. A `Dialect` supplies only the text, and every value must go through its `param` callback so that it is a parameter and never part of the SQL:

| Member | Postgres | What it decides |
| --- | --- | --- |
| `quote(identifier)` | `"a"` | quoting, with the quote character doubled |
| `placeholder(index)` | `$1` | the placeholder of the n-th parameter |
| `bucket(bucket, column, param)` | `date_trunc($n::text, c)` | the six time buckets (week starts on Monday, in UTC) |
| `inList(column, values, not, param)` | `c = ANY($n)` / `c <> ALL($n)` | `in` and `not_in` |
| `textMatch(column, pattern, param)` | `c ILIKE $n` | `contains` and `starts_with`, case-insensitive; the pattern arrives escaped |
| `orderItem(column, alias, dir)` | `"a" ASC NULLS LAST` | one `ORDER BY` key; `NULL` must sort last in both directions |
| `limit(n, param)` | `LIMIT $n` | the row limit (`n` is already `limit + 1` with `extraRow`) |
| `groupDistinct` | `false` | `false`: `SELECT DISTINCT`; `true`: `GROUP BY` the dimensions |
| `dateValue(iso)` | identity | the form in which a date or timestamp value is bound |
| `literal(value)` | `'it''s'` | a parameter as text, for the copy of a query for reading only |

`postgresDialect` writes exactly the text the compiler has always written (`packages/data/test/golden/postgres-compile.json` freezes it). `assertSingleSelect(sql, dialect = "postgres")` is the check every `execute` runs on the SQL text; the Postgres grammar is the default and a dialect needs its own token list. `displaySql` reads a `"` and a backtick as the start of a quoted name, so it lays out a statement of either dialect.

`sum_last` (a level at a moment, such as a balance or a stock) sums the field per day of its date column and takes the last day with data in each group: each time bucket, or the whole filtered range with no dimension. It compiles to three nested SELECTs with `ROW_NUMBER() OVER (PARTITION BY ...)` on PostgreSQL, MySQL 8 and MariaDB 10.2 and later, and is refused with `unsupported_capability` where `features.windowFunctions` is off. Every measure of the query must be `sum_last` with the same date column, and the `hour` bucket is refused (`invalid_query`); rows with no date are left out.
