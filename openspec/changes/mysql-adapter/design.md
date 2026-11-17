## Context

Roadmap item 4, owner-approved 2026-11-17: "MySQL/MariaDB adapter with the full conformance suite and read-only enforcement." This change is spec only. It decides the driver, the read-only enforcement, the schema reading, the SQL dialect, the connection and the CI, and it says what the implementation pull requests are.

What the code is today (read for this change, `main` at 487b502):

1. `DataSourceAdapter` (`packages/data/src/types.ts`) has `type`, `capabilities`, `connect`, `introspect`, `compile`, `execute`. The registry (`registry.ts`) can hold several adapters. The backend does not use it: `ApiDeps.adapter` is one Postgres adapter and `withSource`, the run route, `run-extras` and the test route call it for every source. The test route and the role check cast the connection to `PostgresConnection` to call `describeSession()`.
2. `compileQuery` (`compile.ts`) validates a `QuerySpec` against the schema and writes Postgres SQL in the same function: `"` quoting, `$n`, `date_trunc($n::text, c)`, `= ANY($n)`, `<> ALL($n)`, `ILIKE`, `NULLS LAST`, `LIMIT $n`. `assertSingleSelect` (`check-sql.ts`) is a token allow-list written for exactly that output. `displaySql` and `fillParams` (`backend/src/copy.ts`) read `"`, `$n`, `ANY` and `ALL`.
3. The Postgres adapter reads `pg_catalog`, opens read-only sessions (`default_transaction_read_only=on`) and read-only transactions, cancels with `pg_cancel_backend`, refuses a role that can change data (`describeSession().roleCanChangeData`, spec "Layer 5") and warns when it can create (`roleCanCreate`).
4. The conformance suite (`conformance/run.ts`) has 19 checks. It tests values and the corpus, but not null order, not the buckets other than `month`, and not a week start.
5. The model prompt names no database and no dialect. It lists the capabilities (`describeCatalog`) and the backend passes none, so the prompt always shows the default list (all six buckets, all thirteen operators, six aggregations).
6. `sources.type` has a `CHECK (type IN ('postgres', 'csv'))`; `pg_schema` holds the schema; the encrypted URL and the CA certificate are sealed with the row id (`<id>`, `<id>:ca`).
7. In flight and not archived: `connect-postgres-structured`, `connect-postgres-tls-hardening` and `source-role-warnings` (backend #245 and the Connect dialog #247 are merged; the changes are not archived), `query-cost-guard` (spec #249 merged, not implemented; it adds the optional `DataSourceAdapter.estimate?` and a `guard` in `Limits`), and `widget-data-export`. CI is paused by #252 (the workflow runs only when started by hand); the CI parts of this change apply whenever it runs.

## Decisions

### 1. The driver is `mysql2`

Registry facts (`npm view`, 2026-11-17; nothing installed):

| | `mysql2` | `mariadb` (connector) | `@planetscale/database` | `mysql` (legacy) |
| --- | --- | --- | --- | --- |
| Version, `latest` | 3.24.6 (2026-10-13) | 3.5.5 (2026-11-05) | 2.0.0 (2026-09-24) | 2.18.1 (2024-05-06) |
| Unpacked size | 630 KB, 135 files | 1.46 MB, 83 files | 46 KB, 20 files | 482 KB, 61 files |
| Direct dependencies | 7: `long` (Apache-2.0, 139 KB), `lru.min` (MIT, 34 KB), `iconv-lite` (MIT, 344 KB, + `safer-buffer`), `sql-escaper` (MIT, 73 KB), `aws-ssl-profiles` (MIT, 228 KB), `generate-function` (MIT, 9 KB, + `is-property`), `named-placeholders` (MIT, 7 KB) | 5: `denque` (Apache-2.0, 30 KB), `lru-cache` 11 (BlueOak-1.0.0, 3.3 MB; 11.5.3 is already in our lockfile), `iconv-lite`, `@types/node >=20` and `@types/geojson` (both as runtime dependencies) | none | 4: `bignumber.js` 9.0.0, `readable-stream` 2.3.7, `safe-buffer`, `sqlstring` |
| Licence | MIT (all dependencies MIT except `long`, Apache-2.0) | LGPL-2.1-or-later | Apache-2.0 | MIT |
| Install scripts, native code | none (no `install`, `postinstall`, `preinstall`, no `gypfile`); its README says it is "free from native bindings" | none | none | none |
| Maintenance | releases about every two weeks (3.23.1 2026-07-19 to 3.24.6 2026-10-13), daily canary builds on a separate tag; one npm maintainer; provenance attestation published | `3.5.5` and the backports `3.2.6`, `3.3.5`, `3.4.8` all on 2026-11-05; three maintainers, all at MariaDB | 2.0.0 in September 2026 | last release May 2024 |
| Engines | `node >= 8.0` | `node >= 20.0.0` | `node >= 22` | `node >= 0.6` |
| Protocol | MySQL wire protocol, TCP | MySQL wire protocol, TCP | HTTP to PlanetScale's own API only | MySQL wire protocol |
| TLS (CA, verify) | `ssl: { ca, rejectUnauthorized, ... }` takes Node's TLS options; `ca` is the certificate text, not a path; `rejectUnauthorized: false` is documented as insecure (docs page "ssl") | `ssl` as a boolean or an object, `ssl.ca` overrides the trusted CAs (connection options page) | TLS is the HTTPS client's | `ssl` object |
| Prepared statements | `execute()`, server-side (listed as a feature in the README) | not checked here | not applicable | none (client-side escaping only) |
| Local file read (`LOAD DATA LOCAL INFILE`) | refused unless `infileStreamFactory` is given (docs "extras": required since 2.0); the client flag should still be switched off (decision 5) | `permitLocalInfile` default `false` (options page) | not applicable | flag on by default in the driver's defaults (verify; not used) |
| Query timeout, connect timeout | `connectTimeout`; a client-side query `timeout`; the server side is `max_execution_time` (decision 4) | `connectTimeout` default 1000 ms; `queryTimeout` not documented on the options page | HTTP | `timeout`, `connectTimeout` |
| MySQL 8 | first-class (the project's own tests run against MySQL 8) | positioned as the MariaDB connector; its README says `mysql` and `mysql2` clients also work with MariaDB, and says nothing of MySQL as a target | n/a | no `caching_sha2_password` (the MySQL 8 default) |

Recommendation: **`mysql2`**, pinned to an exact version, as a dependency of `packages/data` only. Reasons: pure JavaScript with no install script (nothing for pnpm's `allowBuilds` to allow); MIT, which the Apache-2.0 repository takes with no review, where `mariadb`'s LGPL-2.1-or-later would need the owner's decision; the smaller tree (about 1.5 MB with its dependencies against about 5 MB plus two `@types` packages for `mariadb`); server-side prepared statements, so a value is never put into SQL text by the client; first-class MySQL 8 authentication, and MariaDB works with it. Costs, said plainly: one npm maintainer; the recently added dependency `sql-escaper` (client-side escaping, reached only by `query()` with values, which the adapter never calls); a long tail of historic bugs in prepared-statement handling (decision 6, the `LIMIT` case). `@planetscale/database` is out: it speaks HTTP to one vendor, not the wire protocol of a server the person runs. `mysql` is out: unmaintained since 2024, no prepared statements, no `caching_sha2_password`.

What was not verified, because nothing was installed: the exact `flags` syntax that removes `LOCAL_FILES`, whether `execute()` accepts the `typeCast` option and a stream, `LIMIT ?` through `execute()` on 8.0.22 and later, `caching_sha2_password` without TLS, `jsonStrings`, and the behaviour of `connection.destroy()` on a pooled connection. They are the first task of group 2 (a spike with throwaway containers, results written into the pull request), and each decision below that depends on one names it.

**To confirm with the lead:** `mysql2` (default taken: yes); an exact pin; no second driver.

### 2. One source type, `mysql`, and a stored flavor

`type` is `mysql` for MySQL and for MariaDB. At registration the adapter runs `SELECT VERSION()`; a text that contains `MariaDB` (case does not matter; MariaDB can prefix `5.5.5-`) is the flavor `mariadb`, anything else `mysql`. The flavor is stored (`sources.flavor`, nullable text, `mysql` or `mariadb`, null for the other types) and shown ("MySQL", "MariaDB"). The adapter re-detects it on every connection, because it chooses statements by it (decision 4); the stored value is for display and is not trusted for anything.

Servers that speak the MySQL protocol and are neither (TiDB, Vitess and PlanetScale, SingleStore, Aurora, Percona) are flavor `mysql`, are not tested and are not promised.

The URL form is `mysql://`. `mariadb://` is refused: the flavor is detected, not chosen.

**To confirm:** one type value with a flavor (default taken), instead of `mysql` and `mariadb` as two types. One type keeps the dialect code in one adapter and the dialect differences in a few `flavor` branches (decision 4), and the person is not asked to know which one they run.

### 3. The schema is the database

A MySQL "schema" and "database" are the same thing. The source's `database` is its schema: `introspect` reads one database, the compiler writes `` `database`.`table` ``. For `type: "mysql"` the request has `database` (required) and no `schema` key (`400` at `/schema`), and the URL form needs a path (`mysql://u:p@h:3306/shop`). The stored column is the existing `sources.pg_schema` (a name that no longer says what it holds; a rename is not worth a migration). One source reads one database; there is no cross-database query. Cross-database access is not a way to bypass hidden columns because the compiler only names tables of the introspected database.

### 4. Read-only enforcement (the heart)

MySQL's read-only transaction is weaker than Postgres'. Facts the design is built on (all to be proven by the group 2 tests, each against MySQL and MariaDB):

- `START TRANSACTION READ ONLY` refuses writes to tables with error 1792 (`ER_CANT_EXECUTE_IN_READ_ONLY_TRANSACTION`, SQLSTATE `25006`). It does **not** stop writes to `TEMPORARY` tables, `SELECT ... INTO OUTFILE` and `INTO DUMPFILE` (they need the `FILE` privilege and write a file on the server), `GET_LOCK()` (a user-level lock that blocks other sessions), `SLEEP()` and `BENCHMARK()` (time and CPU), or the assignment of a user variable (`@x := ...`).
- A statement that causes an implicit commit (DDL, `TRUNCATE`, `LOCK TABLES`, `SET autocommit = 1` and similar) ends the read-only transaction first; what runs next runs in a new transaction in the **session's** default access mode. So `SET SESSION TRANSACTION READ ONLY` is not decoration: it is what refuses a statement that has just left the explicit transaction.
- `SET SESSION TRANSACTION READ WRITE` is possible for the session user. The adapter never sends it and layer 3 refuses it, and it re-asserts the read-only default on every checkout, so a session that was changed is repaired before the next query.
- The variable that reports the mode is `transaction_read_only` on MySQL 8 and on MariaDB 11.1 and later, and `tx_read_only` on MariaDB 10.x. The statement `SET SESSION TRANSACTION READ ONLY` works on all. The adapter reads the variable by flavor and version and treats a missing variable as a failed check (fail closed).

The five layers keep their names and numbers (the living `read-only-enforcement` says "Layer 1" to "Layer 5"); the MySQL requirements are in the new capability `mysql-read-only`.

| Layer | Postgres | MySQL and MariaDB |
| --- | --- | --- |
| 1 `QuerySpec` has no write | closed vocabulary | the same, unchanged (the corpus is dialect free) |
| 2 only compiled SQL runs | `isCompiled` | the same; `execute` also compares the number of `?` with `params` |
| 3 SQL text check | token allow-list | a MySQL allow-list (below); it matters more here, because the transaction does not stop `OUTFILE`, `GET_LOCK`, user variables and temporary tables |
| 4 session and transaction | `default_transaction_read_only`, `BEGIN READ ONLY`, rollback | `SET SESSION TRANSACTION READ ONLY` on every checkout, `START TRANSACTION READ ONLY` per query, always `ROLLBACK`, `multipleStatements: false`, no `LOCAL_FILES`, `sql_mode` fixed |
| 5 the account | role check at connect (`roleCanChangeData`) | `SHOW GRANTS` parsing at connect (below), including roles |

**The SQL check for MySQL** (`assertSingleSelect(sql, "mysql")`) accepts only: whitespace; the keywords (any case) `SELECT FROM WHERE AND GROUP BY ORDER ASC DESC LIMIT AS DISTINCT IS NOT NULL LIKE IN BETWEEN CAST DATETIME INTERVAL DAY HOUR MONTH`; the function names `count sum avg min max lower isnull date date_sub date_add weekday dayofmonth year quarter hour makedate`, each immediately followed by `(`; after a `.` only a backtick identifier is accepted, never a word (a qualified call, `` `db`.count(...) ``, is a stored function of that database and is refused); backtick-quoted identifiers, skipped as a whole (a doubled backtick is an escape; empty, NUL and unterminated are refused); `?`; unsigned integers not followed by a word character; the punctuation `( ) , . * = < > - <> <= >=`; and nothing else. There is no quote of any kind (`'` and `"` are refused), no `;`, `@`, `:`, `/`, `#`, `\`, `+`, `|`, `&`, `!`, `%` and no `--`. So the following cannot be written: a second statement, a string literal, a comment of any kind (`#`, `-- `, `/* */`), a version comment (`/*! ... */`) or an optimizer hint (`/*+ ... */`), a user or system variable, `INTO`, `FOR UPDATE`, `LOCK IN SHARE MODE`, `UNION`, `JOIN`, `WITH`, a subquery, `LOAD_FILE`, `SLEEP`, `BENCHMARK`, `GET_LOCK`, any stored function. The first token must be `SELECT`. Because no quote is allowed, the check does not depend on `sql_mode` (`ANSI_QUOTES`, `NO_BACKSLASH_ESCAPES`).

**The account check** (layer 5) reads the grants the server shows for the connected account and classifies each privilege. It runs at registration and in the Test route, like the Postgres check (stored sources are not checked again).

Statements, in order: `SELECT VERSION()`; `SELECT CURRENT_USER()`; `SELECT CURRENT_ROLE()` (a list of roles, `NONE` on MySQL and `NULL` on MariaDB when none); then `SHOW GRANTS FOR CURRENT_USER()` and, for each active role, its grants. On MySQL 8 that is one statement, `SHOW GRANTS FOR CURRENT_USER() USING <role>, <role>`, with the role names from `CURRENT_ROLE()` after a check that each is `` `name`@`host` `` with no backtick, NUL or control character inside the names (a role name that fails the check makes the check fail closed). On MariaDB it is `SHOW GRANTS FOR <role>` per active role; whether a user may run it for a role it holds is to be confirmed in the spike, and if it cannot, an active role makes the check fail closed.

The tool is `SHOW GRANTS` and not `information_schema.*_PRIVILEGES` because it is the one statement both servers answer for the current account in full, with column grants and roles expanded; the `information_schema` tables are four tables with two shapes (to confirm: they do not carry the privileges of roles on MySQL 8).

Each line is parsed by a small tokenizer that knows backtick quoting (an identifier may contain the words `ON` and `TO`). A line is `GRANT <privileges> ON <object> TO <account> [REQUIRE ...] [WITH GRANT OPTION]` (MariaDB adds `IDENTIFIED BY PASSWORD '<hash>'`; the hash is dropped before anything is kept and is never logged). `REVOKE` lines (MySQL 8.0.16+ partial revokes) are ignored, which is the cautious reading: a global privilege is assumed to apply to every schema. A line that does not parse is a failed check, not a pass.

A privilege is in one of three classes:

- **Harmless:** `SELECT`, `USAGE`, `SHOW VIEW`, `SHOW DATABASES`, `REFERENCES`, `EXECUTE`, `PROCESS`, `REPLICATION CLIENT`, `SHOW_ROUTINE`.
- **Create** (the warning `role_can_create`, as for Postgres): `CREATE`, `CREATE VIEW`, `CREATE TEMPORARY TABLES`, `CREATE ROUTINE`, `INDEX`, `LOCK TABLES`. They do not change data. `CREATE TEMPORARY TABLES` is in this class because a temporary table is the one write that a read-only transaction allows.
- **Changes data or the server** (`roleCanChangeData`, the registration is refused): everything else. Named for readers: `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `ALTER ROUTINE`, `TRIGGER`, `EVENT`, `FILE`, `SUPER`, `SHUTDOWN`, `RELOAD`, `CREATE USER`, `CREATE TABLESPACE`, `REPLICATION SLAVE`, `PROXY`, `ALL [PRIVILEGES]`, `GRANT OPTION` (also as `WITH GRANT OPTION`), and every MySQL 8 dynamic privilege that is not listed as harmless (`*_ADMIN`, `SYSTEM_USER`, `SET_USER_ID`, `BACKUP_ADMIN`, ...). A name that is in no list is in this class: the check refuses what it does not recognise, so a privilege added by a later server version cannot slip through.

Scope decides whether a privilege counts: a grant on `*.*` counts; a grant on `` `db`.* `` counts when `db` is the source's database, where the name is read as the server reads it (an unescaped `_` and `%` are wildcards, `` \_ `` and `` \% `` are literal); a grant on `` `db`.`table` `` or on columns counts when `db` matches; a grant on another database is ignored, except that the server-level privileges (`FILE`, `SUPER`, the dynamic ones, `GRANT OPTION`) exist only on `*.*` anyway. A role grant line (`GRANT <role> TO <account>`) is not itself a privilege; the role's own lines come from the second statement.

Roles that are granted but not active in the session are ignored, because the adapter never runs `SET ROLE` and the SQL check forbids it. `SET DEFAULT ROLE` that is changed later changes what a new session gets; as with Postgres, a stored source is not checked again.

The refusal is the existing `422 source_role_writable`. When the check could not read or parse the grants it is the same code with a different message ("Paneloom could not confirm that this database user can only read. Use an account with direct grants and no roles."): the person is told what to do and is not told something false.

**Session statements.** After every checkout, sent without waiting for each answer and then awaited together: `SET SESSION TRANSACTION READ ONLY`, `SET SESSION time_zone = '+00:00'` (an offset, so no time zone tables are needed), `SET SESSION sql_mode = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION'` (no `ANSI_QUOTES`, `NO_BACKSLASH_ESCAPES`, `PIPES_AS_CONCAT` or `IGNORE_SPACE`, so the server reads the compiler's SQL the way the check does), `SET SESSION lock_wait_timeout = <seconds>` and the statement timeout (decision 5). If one of them fails the connection is destroyed and the call fails: no query runs on a session that is not set up. Then, per query, `START TRANSACTION READ ONLY` and at the end `ROLLBACK`.

**Honest limits.** The read-only transaction is not the layer that stops `INTO OUTFILE`, locks and variables; layer 3 and the role are. An account with `FILE` is refused at registration; a stored source whose account later got `FILE` is covered by layer 3 only. `CREATE TEMPORARY TABLES` is allowed with a warning because the person may need it for nothing we do, and layer 3 makes it unreachable.

**To confirm:** the three-class table (an unknown privilege refuses); `EXECUTE` and `PROCESS` harmless; the second message for an unverifiable account; the failure to read a role on MariaDB failing closed.

### 5. Timeouts, cancel, the row cap and the run deadline

- Statement time on MySQL: `SET SESSION max_execution_time = <ms>` (milliseconds; applies to read-only `SELECT`, which is all we run). On MariaDB: `SET SESSION max_statement_time = <seconds>` (a decimal such as `0.5`). The session variable, not the `/*+ MAX_EXECUTION_TIME(n) */` hint, because comments are forbidden. The value is a validated integer written by the adapter, never text from a request.
- `lock_wait_timeout` is set to `ceil(timeoutMs / 1000)` seconds (default is a year): a metadata lock wait ends with error 1205, which maps to `timeout`. This is what the conformance check `execute.timeout` meets, because its `blockQueries` hook is a table lock; whether `max_execution_time` also ends a metadata lock wait is to be confirmed in the spike, and `lock_wait_timeout` makes the answer not matter. The test needs `timeout` between 400 and 3000 ms for a 500 ms limit, and one second fits.
- Client backstop, as for Postgres: at `timeoutMs + 3000` a cancel is sent, at `timeoutMs + 5000` the socket is destroyed and the call rejects with `timeout`.
- Cancel: `KILL QUERY <thread id>` on a second connection opened with the same settings (as `cancelBackend` does). An account may kill its own threads without a privilege. The thread id is an integer read from the driver, never text. A connection that was the target of a `KILL QUERY` is destroyed, never returned to the pool, because the kill can land after the statement ended and would cancel the next user of that connection. Behind a proxy that rewrites thread ids (ProxySQL, MaxScale, RDS Proxy) the kill can miss; then the abort ends through the 2 second grace and the socket destroy, as it does for Postgres.
- The row cap: every compiled query has a `LIMIT` of at most `QuerySpec.limit + 1` (10 001), so a result is at most 10 001 rows; `execute` returns the first `maxRows`, and `truncated` is true when more than `maxRows` came back. Postgres reads through a cursor so that `maxRows` bounds the bytes too; MySQL has no cursor over the text or binary protocol that we can use without a stored procedure. The risk is a wide `LONGTEXT` value times 10 001 rows. It is the same bound the `QuerySpec` limit already gives; a driver stream that stops reading after `maxRows + 1` rows is to be confirmed for `execute()` in the spike and used if it exists.
- Values: `execute()` only (server-side prepared statements). `query()` with values is never called, so the client-side escaper of the driver is not reachable with data. Session statements and the grants statements are fixed text passed to `query()` with no values.

**To confirm:** `lock_wait_timeout` as a second timer; destroying a killed connection.

### 6. The compiler gets a `Dialect`

`compileQuery(spec, schema, capabilities, options, dialect)` keeps one body for everything that is not SQL text: parsing, the error order, the type checks, the alias rules, the whole-day rewrite for a date-only value on a timestamp column, the result `columns` and `enumOrder`. The SQL text moves behind an interface the Postgres adapter supplies unchanged (`postgresDialect`) and the MySQL adapter supplies new (`mysqlDialect`).

```
interface Dialect {
  name: "postgres" | "mysql";
  quote(identifier: string): string;                       // " ... " or ` ... `
  bucket(bucket, column, param): string;                   // may add a parameter (Postgres) or none (MySQL)
  inList(column, values, not, param): string;              // = ANY($n) / <> ALL($n)   |   IN (?, ?) / NOT IN (?, ?)
  textMatch(column, pattern, param): string;               // ILIKE $n                 |   LOWER(c) LIKE LOWER(?)
  orderItem(column, alias, dir): string;                   // "a" ASC NULLS LAST        |   ISNULL(`a`), `a` ASC  /  `a` DESC
  limit(n, param): string;                                 // LIMIT $n                  |   LIMIT <integer>
  groupDistinct: boolean;                                  // false: SELECT DISTINCT    |   true: GROUP BY the dimensions
  dateValue(isoString): string;                            // identity                  |   UTC "YYYY-MM-DD[ HH:MM:SS[.fff]]"
  literal(value): string;                                  // for reading: '' escape    |   '' and \\ escape
  placeholder(index): string;                              // $n                        |   ?
}
```

The guard that the refactor changes nothing for Postgres is the existing tests plus a golden test: every query in `packages/data/test/compile.test.ts` and `spec-corpus.ts` is compiled before and after and the `sql` and `params` are byte-equal, and the whole conformance suite runs against Postgres in the same pull request. `assertSingleSelect(sql)` keeps its signature and its Postgres meaning; `assertSingleSelect(sql, "mysql")` is the new form. `displaySql(sql)` keeps one argument: it learns that a backtick opens an identifier as a `"` does (the state remembers which character opened it), so one scanner reads both. `fillParams`/`sqlForReading` in the backend get the dialect of the source.

MySQL SQL, exactly (identifiers from the schema, `c` is the quoted column):

| Part | SQL |
| --- | --- |
| namespace and table | `` `db`.`table` `` |
| `count`, `count_distinct`, `sum`, `avg`, `min`, `max` | `count(*)`, `count(c)`, `count(DISTINCT c)`, `sum(c)`, `avg(c)`, `min(c)`, `max(c)` (as Postgres) |
| `hour` | `DATE_ADD(CAST(DATE(c) AS DATETIME), INTERVAL HOUR(c) HOUR)` |
| `day` | `CAST(DATE(c) AS DATETIME)` |
| `week` (ISO, Monday) | `CAST(DATE_SUB(DATE(c), INTERVAL WEEKDAY(c) DAY) AS DATETIME)` (`WEEKDAY` is 0 for Monday, so the bucket starts on Monday, as `date_trunc('week')` does) |
| `month` | `CAST(DATE_SUB(DATE(c), INTERVAL DAYOFMONTH(c) - 1 DAY) AS DATETIME)` |
| `quarter` | `CAST(DATE_ADD(MAKEDATE(YEAR(c), 1), INTERVAL (QUARTER(c) - 1) * 3 MONTH) AS DATETIME)` |
| `year` | `CAST(MAKEDATE(YEAR(c), 1) AS DATETIME)` |
| `eq`, `neq`, `gt`, `gte`, `lt`, `lte` | `c = ?`, `c <> ?`, `c > ?`, `c >= ?`, `c < ?`, `c <= ?` |
| `in`, `not_in` | `c IN (?, ?, ...)`, `c NOT IN (?, ?, ...)`, one `?` per value (at most 100) |
| `between` | `c BETWEEN ? AND ?` |
| `is_null`, `is_not_null` | `c IS NULL`, `c IS NOT NULL` |
| `contains`, `starts_with` | `` LOWER(c) LIKE LOWER(?) ``, the parameter `%v%` and `v%` with `\`, `%` and `_` escaped by a backslash (the default `LIKE` escape, kept because `sql_mode` has no `NO_BACKSLASH_ESCAPES`) |
| `GROUP BY` | `GROUP BY 1, ..., d` as for Postgres |
| the `distinct` option (dimensions, no measure) | `GROUP BY 1, ..., d` and no `DISTINCT`: it gives the same rows, and an `ORDER BY` expression on an alias is always valid with `GROUP BY` (with `DISTINCT` MySQL can refuse it with error 3065) |
| `ORDER BY`, ascending | `` ISNULL(`a`), `a` ASC `` (MySQL and MariaDB sort `NULL` first in ascending order; this puts it last, as Postgres' `NULLS LAST` does) |
| `ORDER BY`, descending | `` `a` DESC `` (`NULL` is already last) |
| `LIMIT` | `LIMIT 100`, the validated integer written into the text |

Why the limit is a literal and not `LIMIT ?`: with `execute()` the driver sends a JavaScript number as a double, and MySQL 8.0.22 and later answer `Incorrect arguments to mysqld_stmt_execute` for `LIMIT ?`; passing a string is the usual workaround, and nobody has shown it holds on both servers and on every 8.x. The number is an integer the compiler validated (1 to 10 001), not text from the request, so it cannot carry SQL, and the check accepts digits only there. The cost is that the limit is not in `params`, so the audit log's `params` for a MySQL run omits it (the `sql` shows it). If the spike shows `LIMIT ?` is reliable on every tested server the dialect can switch to it without a spec change beyond this line. **To confirm.**

Why `ISNULL(`a`)` uses the alias: MySQL and MariaDB resolve a name in `ORDER BY` against the select list first, so an alias that equals a column name still means the alias. If the spike shows otherwise for an alias inside a function the null flag repeats the select expression instead. A MySQL-only test uses an alias equal to a column of a different meaning.

Values and types:

- A date or ISO timestamp filter value is normalised to the form the servers read: `YYYY-MM-DD` stays; a value with a time is converted to UTC and written `YYYY-MM-DD HH:MM:SS[.fff]` (MySQL does not read a trailing `Z`; MariaDB reads no offset at all). The session time zone is `+00:00`, so a `TIMESTAMP` column is read and compared in UTC and a `DATETIME`, which has no zone, is read as UTC (a column that holds local time is bucketed by its local clock; the docs say so).
- A boolean value is bound as `1` or `0` by the executor; `Compiled.params` keep the JavaScript boolean (the display form writes `TRUE` and `FALSE`, which both servers read).
- A number filter is bound as a JavaScript number, which the driver sends as a double. An equality on a `DECIMAL` column with more than 15 significant digits can therefore miss. The docs say so; Postgres sends `numeric` as text and does not have it.
- Text comparison follows the column's collation. Under the common `_ci` collations `eq` and `in` ignore case and, under `_ai`, accents, and `DISTINCT` and `count(DISTINCT)` count `Paid` and `paid` once; Postgres compares exactly. This is a documented difference and not an emulation, because forcing `_bin` would defeat indexes and would surprise people who chose their collation. `contains` and `starts_with` are case-insensitive on both (the corpus requires it: `v-contains-quote`, `v-starts-with-case`); accent handling follows the collation. The future dirty-data profiling must group case variants of a `_ci` column with an explicit `COLLATE utf8mb4_bin`, since the database will not show them as different; that feature is not touched here.
- `avg` of an integer column returns a decimal with four extra digits (`div_precision_increment`, default 4); the driver result is read as a number. Integer division does not occur in a `QuerySpec`.
- Results are read as JSON values by the logical type of the result column (the compiler knows it), not by the driver's own conversion: `number` from the text or number the driver gives, with a non-finite value becoming `null`; `boolean` is `value !== 0`; `date` is `YYYY-MM-DD` and the zero date `0000-00-00` is `null`; `timestamp` is an ISO 8601 UTC string with milliseconds and `Z`; `text` is the string; anything else is its text form (a JSON column is its JSON text; a binary value is `0x` and at most 64 bytes of hex). The driver is set to return dates as strings (`dateStrings`) and large numbers as strings (`supportBigNumbers`, `bigNumberStrings`), so no `Date` object and no silent loss exist before the mapping. A `BIGINT` or `DECIMAL` beyond 2^53 loses precision in the mapping, as it does for Postgres.

**The estimate for `query-cost-guard`.** That change (spec #249) defines `DataSourceAdapter.estimate?(connection, compiled, options) -> Estimate` with `Estimate = { totalCost, planRows, heldRows, nodes? }`, runs it inside `execute` in the same session and read-only transaction before the real statement, fails open when the answer cannot be read and closed as `timeout` when `EXPLAIN_TIMEOUT` passes, and says a MySQL adapter maps `EXPLAIN FORMAT=JSON` (`query_cost` to `totalCost`, filesort and temporary-table blocks to `heldRows`, nested `table` and `ordering_operation` blocks to `nodes`). This change does not redefine any of that. It does three things: the MySQL adapter accepts `limits.guard` and `limits.onGuard` and ignores them until it has `estimate` (so the guard is simply off for a MySQL source, as the guard's own spec says for an adapter without it); the mapping is specified here so that the implementation is not invented later (task group 5, to be done after the guard is implemented); and the facts it needs are recorded.

- MySQL 8: the statement is `EXPLAIN FORMAT=JSON <the checked SELECT>` with the same bound parameters, a constant prefix on SQL that `assertSingleSelect` already accepted; `EXPLAIN` does not run the statement, and `EXPLAIN ANALYZE` is never sent. `totalCost` is `query_block.cost_info.query_cost` (a decimal string, read as a number); `planRows` is `rows_produced_per_join` of the last table of the join order; `heldRows` is the largest `rows_produced_per_join` of a table whose block is inside an `ordering_operation` or a `grouping_operation` with `using_filesort` or `using_temporary_table` true, `0` when none; `nodes` is the flat list of `table` and operation blocks in plan order with `access_type`, `key` (the index) and `rows_examined_per_scan`. Whether `EXPLAIN` takes bound `?` through `execute()` and whether `max_execution_time` bounds it are spike items; the `EXPLAIN_TIMEOUT` is the client-side timer and a `KILL QUERY` as for a query.
- MariaDB 10.11 and 11.x: `EXPLAIN FORMAT=JSON` gives a `query_block` with per-table `rows`, `access_type`, `key`, and `filesort` and `temporary_table` blocks, and, to be confirmed in the spike, no cost field that is stable across these versions. Where there is none, `estimate` rejects with `estimate_unavailable`, which the guard treats as "cannot be had" and fails open; the MariaDB source is then unguarded, and the docs say so. If the spike finds a cost, it is used. The units are each server's own, which the guard's spec already says is why its limits are per deployment.

### 7. Schema reading (`information_schema`)

One transaction, `START TRANSACTION READ ONLY`, a 10 second statement time for the catalog reads, then:

- Tables: `information_schema.TABLES` for `TABLE_SCHEMA = ?`, `TABLE_TYPE IN ('BASE TABLE', 'VIEW', 'SYSTEM VERSIONED')` (the last is MariaDB's name for a system-versioned table), ordered by `CAST(TABLE_NAME AS BINARY)` (the analogue of `COLLATE "C"`), at most 500. The server shows only objects the account has some privilege on. Kind is `table` or `view`; there is no materialized view. Sequences (MariaDB) and system views are not listed.
- Columns: `information_schema.COLUMNS` for the schema, `TABLE_NAME, COLUMN_NAME, DATA_TYPE, COLUMN_TYPE, IS_NULLABLE`, by table and `ORDINAL_POSITION`, at most 200 per table; column privileges are respected by the server.
- `nativeType` is `COLUMN_TYPE` (for example `decimal(12,2)`, `enum('a','b')`).
- Logical types: `number` for `tinyint` (not `tinyint(1)`), `smallint`, `mediumint`, `int`, `integer`, `bigint`, `decimal`, `numeric`, `float`, `double`, `real`, `year`; `boolean` for `COLUMN_TYPE` that starts with `tinyint(1)` and for `bit(1)`; `text` for `char`, `varchar`, `tinytext`, `text`, `mediumtext`, `longtext`, `enum`, `set` and MariaDB's `uuid`; `date` for `date`; `timestamp` for `datetime` and `timestamp`; `other` for `time`, `json`, `blob` and `binary` types, `geometry` types, `bit(n)` with n above 1 and anything not listed. On MariaDB a `JSON` column is `longtext` (that is how MariaDB stores it) and is `text` here. A `tinyint(1)` column that holds values above 1 is still `boolean`, with any non-zero value true, as MySQL itself reads it; the docs say so. MySQL 8.0.19 and later keep the `(1)` width of `tinyint(1)` in `COLUMN_TYPE` (the width is deprecated for the other integer types); confirmed by the test that creates `BOOLEAN`, `tinyint(1)` and `tinyint(4)` columns on every tested server.
- Enum order: `enumValues` from the labels in `COLUMN_TYPE` (`enum('a','b','it''s')`, a doubled quote is one quote), in the order written, at most 200, dropped for a hidden column. That order is the enum's sort order and its index; MySQL sorts an enum column by index, as Postgres sorts its enum type, so `enumOrder` on a dimension stays true. `set` has none.
- Distinct counts (`distinct: true`): the estimate is the largest `information_schema.STATISTICS.CARDINALITY` of an index whose `SEQ_IN_INDEX` is 1 on that column (it is an estimate, absent for an unindexed column, possibly stale: MySQL 8 caches statistics for a day, `information_schema_stats_expiry`); then the same band (25 to 100) and the same bounded exact count as Postgres: `SELECT count(*) FROM (SELECT DISTINCT c FROM db.t WHERE c IS NOT NULL LIMIT 51) AS s`, at most 40 columns, 2 s each and 10 s in all. `TABLE_ROWS` is not read.
- Category values (`values: true`) and samples: the same rules and the same constants as Postgres, because they are one shared module (decision 8): a text column that is not `uuid` or `char(36)`, not hidden, whose name is not on the exclusion list, at most 20 distinct values of at most 64 characters among the first 10 000 non-null rows, 5 s per column and 20 s in all; samples at most 10, 1000 rows read, none for `other` or hidden columns. A MySQL failure inside a transaction does not abort it, so there is no savepoint; each read has its own statement time and a failure skips the column. Under a `_ci` collation the distinct values collapse case variants, as above.
- Hidden columns: `redactColumns` and the default `SENSITIVE` pattern, `redacted: true` whatever the options, `enumValues` and `samples` removed. Identical.

### 8. What is shared and what is not

`SENSITIVE`, `PERSONAL`, `CATEGORY_MAX`, `CATEGORY_CHARS`, the budget constants, `isHidden` and the options resolver move from `postgres/introspect.ts` to one module both adapters import, unchanged. The dirty-data decision (profiling ignores `PERSONAL`; on hold for the designer) is not touched: no pattern changes.

### 9. Connection

- Fields: `host`, `port?` (default 3306), `database`, `user`, `password`, `sslmode?`, `caCertificate?`; the URL form is a `mysql://` URL (user and password, host, port, a database path, `?sslmode=<mode>`) for scripts. Exactly one form; the same refusals as Postgres: no user or password, a host that is a socket path, a `#`, a percent escape that does not decode. The only query parameter is `sslmode` (Paneloom's vocabulary, not a MySQL one). Every other parameter is `400`, because `mysql2` would apply a connection string's parameters as options (`flags`, `multipleStatements`, `ssl`, `socketPath`, `infileStreamFactory`, `localInfile`, `charset`, `timezone`, `database`, `host`...). The adapter never gives the driver a URL string: it parses the parts and passes explicit options, as `clientConfig` does for `pg`.
- Limits of the fields: `database` 1 to 64 characters, `user` 1 to 80, `password` 1 to 1024 and no NUL; no control characters; the URL-hostile characters of the Postgres rule are refused in the database.
- TLS: `disable | no-verify | verify-full` and an optional CA certificate with the same validation (`validateCaCertificate`, one to 256 PEM certificates, 512 KB), only with `verify-full`; the default is `verify-full` for every host except `localhost`, `127.0.0.1` and `::1` (`disable`) and whenever a CA is sent. The driver gets `ssl` as `false`/absent, `{ rejectUnauthorized: false }` or `{ rejectUnauthorized: true, ca? }` and nothing else. MySQL servers that generate their own certificate (`auto_generate_certs`) have a certificate with no subject alternative name, so `verify-full` fails with `certificate_untrusted` even with the right CA; the docs and the Test notice say what to do, as for a self-signed Postgres.
- The session of the driver: `multipleStatements: false`, `flags` that remove `LOCAL_FILES`, no `infileStreamFactory`, `namedPlaceholders: false`, `charset` `utf8mb4`, `connectTimeout` 10 s, keep-alive on, `dateStrings`, `supportBigNumbers`, `bigNumberStrings`, `timezone: "Z"`, a pool of at most 4 sessions (the `maxConnections` of the config; the backend gives it `SOURCE_POOL_SIZE`). The connect check is `SELECT 1` plus a `SELECT ... FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?`, cut off after 10 s.
- Reasons (the nine of the Postgres adapter, one list for every type): the mapping is in the `mysql-adapter` requirement "Connection failures carry a reason". `auth_failed` also covers `ER_DBACCESS_DENIED_ERROR` (1044, no privilege on the database) and `ER_HOST_NOT_PRIVILEGED` (1130). An authentication plugin the driver does not implement (`ed25519` on MariaDB, MySQL's `authentication_ldap_sasl`) is `other`. **To confirm:** a tenth reason `auth_unsupported` instead; it would need a sentence in the app and in every list that says "nine reasons".
- `MariaDB` with an account `REQUIRE SSL` answers 1045 to a plaintext attempt, so it reads as `auth_failed`; MySQL answers 3159 for `require_secure_transport` and maps to `ssl_required`. A known limit; the CI containers show which servers do what.
- Storage: the URL (with the resolved `sslmode`) and the CA certificate are sealed exactly as for Postgres (`<id>` and `<id>:ca`, AES-256-GCM, never returned, never logged). `sources.type` gains `mysql` (migration), `sources.flavor` is new, `sources.pg_schema` holds the database. The source view has `type: "mysql"`, `flavor`, `hasCaCertificate`, `warnings`.
- Pools: `SourcePools` is untouched (it holds a `Connection` per source and `versionOf` already hashes `source.type`). What changes in the backend is that `withSource`, the run route, `run-extras`, the test route and the role check get the adapter of the source's type from the registry (`adapterFor(source)`; a CSV source uses the Postgres adapter) and call `describeSession()` through the interface instead of casting to `PostgresConnection`.
- The CSV sandbox stays Postgres-only. Nothing about `loadCsv`, `dropDataset` or the sandbox changes.
- No SSH tunnel, no IAM or cloud token authentication, no Unix socket, no client certificate: out of scope, as for Postgres.

### 10. The Connect dialog

The designer drew "Connect PostgreSQL". A second database type needs a choice the designer has not drawn. Proposal, for her and the owner to confirm: the dialog opens with a `SegmentedControl` (an existing component) "PostgreSQL | MySQL or MariaDB" as its first control, default PostgreSQL, and the title follows the choice ("Connect PostgreSQL", "Connect MySQL or MariaDB"). Under MySQL: the Port field holds 3306, the Schema field is not shown (the Database field is the schema; a hint says so), the User hint is the same, everything else (Name with its key hint, SSL mode, CA certificate, Currency, Test connection, the Notice, the reasons) is the same component with the same text. The Sources page keeps one "Connect PostgreSQL" button renamed "Connect database"; the first-run sentence reads "Connect a database or upload a CSV file to start."; a row's badge reads "PostgreSQL", "MySQL" or "MariaDB". Alternative if she prefers: a second button "Connect MySQL" and no control inside the dialog; the spec's scenarios hold for either because they speak of the dialog's content once the type is known.

The dialog this builds on is merged (#247): Name with the key hint, Host and Port (the Port field holds the default `5432`), Database, User, Password, a collapsed "Advanced" (Schema, SSL mode, CA certificate, Currency), the ghost "Test connection" and the result Notice. Today the Sources page has "Connect PostgreSQL" and "Upload CSV", the first-run sentence says PostgreSQL, and a row's badge is "PostgreSQL" or "CSV". With "MySQL or MariaDB" chosen the Port field holds `3306` unless the person changed it, and there is no Schema field.

### 11. Conformance, CI and seeds

The shared suite is unchanged in shape and adds two dialect-neutral checks that Postgres already satisfies and that MySQL could fail silently: `execute.null-order` (`NULL` is last in ascending and in descending order) and `execute.buckets` (all six buckets on the fixture, with Sunday rows that fall in the previous ISO week). The suite becomes 21 checks. The MySQL adapter must pass all 21 with no skipped check on both flavors: the hooks are `blockQueries` (a `LOCK TABLES events WRITE` held by another session, which needs `LOCK TABLES` for the fixture owner), `attemptWrite` (an `INSERT` through `unsafeExecuteForTests` with the read-only layers off) and `badConfigs`. The 19 existing ids and the two new ones are listed in the `adapter-conformance` delta with what each means for MySQL.

CI: the `data` job already starts its own PostgreSQL container on the runner's Docker. It starts containers for MySQL and MariaDB the same way, in a matrix, from images that are pinned by digest in one test-only compose file that Dependabot watches (`packages/data/test/images/compose.yaml`; the tests read the images from it as `global-setup.ts` reads Postgres from `deploy/compose.yaml`). Required legs: MySQL 8.4 LTS and MariaDB 11.8 LTS. Floor legs: MySQL 8.0 and MariaDB 10.11 LTS (the lead's floor). MySQL 8.0 reached end of life in April 2026 (to be verified by the owner), so keeping it costs a leg for a version the vendor no longer fixes. **To confirm:** keep the 8.0 leg or move the floor to 8.4. The digests are resolved when the images are added (task 4.1); none is written here.

Seeds: the eval seeds (`packages/evals/seeds/*.sql`) are Postgres SQL and stay that way. The MySQL fixture is built in code from `conformanceFixture` (its tables, rows and types) by a MySQL seeder in the test directory: DDL in MySQL types (`events (id int primary key, kind varchar(32) not null, amount decimal(12,2) not null, happened_at datetime not null, ok boolean not null, note text)`, `accounts (id int primary key, email varchar(255) not null)`), owner and reader accounts, a `SELECT`-only reader, a second `TIMESTAMP` column in a MySQL-only table for the type test. The evals stay Postgres-only: they measure the model, the model's output is a `QuerySpec` and is dialect free, and a converted seed set would only prove the compiler, which the conformance suite proves already.

**The prompt.** `packages/model/src/prompt.ts` and `catalog-description.ts` name no database and no dialect. The only source-dependent text is the capability list, which the backend does not pass, so it is the default list. The MySQL adapter's capabilities have the same aggregations, operators and buckets as Postgres' (`features` differ: `percentile: false`; no feature is in the prompt). So **no prompt text changes, no prompt id changes, and no billed eval run is needed.** If a later change makes the backend pass capabilities, or removes one from the MySQL adapter, that is a prompt change with an eval and not part of this one. The owner should know that one thing: the model is not told that `eq` on text can be case-insensitive on MySQL, and this change does not tell it.

### 12. What the implementation changes in the documents

`docs/data-sources.md` (the MySQL read-only account, the layers, the types, the limits, a "Writing an adapter" count of 21), `docs/security.md` and `docs/threat-model.md` (new rows, below), `docs/support.md` (the tested versions), `docs/api.md` (the `mysql` fields, `flavor`, the reasons), `docs/ui.md`, `CHANGELOG.md`. This change edits none of them: they describe what is shipped, and the implementation pull requests update them with the code.

## Threat model: what changes

- **New dependency in the supply chain:** `mysql2` and seven direct dependencies (about 1.5 MB of JavaScript). All are covered by the release-age policy, `pnpm audit` and Trivy as the rest. No install script.
- **A server the admin names can attack the client.** The MySQL protocol lets the server ask the client to send a local file in answer to a statement (`LOAD DATA LOCAL INFILE`). A hostile server that an admin is tricked into connecting to could read a file of the Paneloom container (`/proc/self/environ` holds `SECRET_KEY`). `mysql2` refuses unless `infileStreamFactory` is set; the adapter also removes the `LOCAL_FILES` flag, never sets a factory, and a test serves a hostile handshake that asks for `/etc/hostname` and requires that nothing is read. This is the new row with the most weight.
- **A second SQL dialect in `assertSingleSelect`.** A larger grammar (backticks, three comment forms, versioned comments, `@`-variables, `INTO`, `FOR UPDATE`, stored functions) is more surface than Postgres had. It is closed by allow-listing tokens, not by blocking words; the tests are one reproducing test per class (the corpus below).
- **A write that the transaction does not stop** (`OUTFILE`, `GET_LOCK`, user variables, temporary tables): layer 3, the grants check and, for a stored source, layer 3 alone. Said in the docs.
- **The probe oracle** now also tells an admin whether a host speaks MySQL and whether it requires TLS; the same limits apply; the text of the "Not covered" bullet says "PostgreSQL, MySQL or MariaDB host".
- **`KILL QUERY`** runs with the source account's own right over its own threads; it is not a privilege the person is asked to grant.
- **Text comparison semantics** are a correctness difference and not a security one.

## Risks

- **Single maintainer of `mysql2`.** The npm registry lists one maintainer. The mitigation is the pin, the release-age policy, the small surface we use (`createPool`, `execute`, `query` with no values, `destroy`) and an adapter that does not depend on driver conversions (decision 7 maps values itself).
- **`execute()` prepared-statement quirks** (the `LIMIT` case above, parameter type inference). The spike and the conformance suite find them; the literal limit already avoids the known one.
- **Weaker transaction-level read-only.** Said above; compensated by layer 3 and the grants check, both with a reproducing test.
- **`SHOW GRANTS` grammar drift** between servers and versions. Mitigated by refusing what does not parse and by a table of real outputs captured from every CI server (committed as fixtures).
- **Roles on MariaDB.** If `SHOW GRANTS FOR <role>` is not allowed for the role's holder, accounts that get their privileges through a role fail closed. Honest but annoying; the message says to use direct grants.
- **CI time and cost:** four containers per `data` run, each a few seconds to start and under a minute for the suite. Only when server packages change (the `scope` job already decides).
- **`DATETIME` has no time zone.** Read as UTC. A database that stores local time gets buckets by its local clock. Documented.
- **Collation.** `eq` and distinct counts follow the column's collation. Documented, and the dirty-data profiling must account for it later.
- **Large `LONGTEXT` rows** times 10 001. Same bound as Postgres' `QuerySpec.limit`; see decision 5. The bound holds while `QuerySpec.limit` is at most 10 000 (it is, and the export of `widget-data-export` does not lift it); a change that lifts it needs the stream path of decision 5 first.
- **A MySQL-compatible server that is neither.** Not tested, not promised, may work.

## To confirm

1. Driver `mysql2`, exact pin, no second driver (decision 1).
2. One source type `mysql` with a stored `flavor`; `mysql://` only (decision 2).
3. The schema is the database; no `schema` key for `mysql` (decision 3).
4. The three-class privilege table, the unknown-privilege refusal, `EXECUTE` and `PROCESS` harmless, the second refusal message, and failing closed on an unreadable MariaDB role (decision 4).
5. The `LIMIT` as a literal integer (decision 6) and the alias in the null flag.
6. `eq` follows the collation; `contains` is case-insensitive on both (decision 6).
7. The test matrix: required MySQL 8.4 and MariaDB 11.8, floor legs MySQL 8.0 (end of life) and MariaDB 10.11 (decision 11).
8. The Connect dialog's type choice with the designer (decision 10).
9. No prompt change and no billed eval; the evals stay Postgres-only (decision 11). If the owner wants MySQL in the evals later, it is a converted seed set and a billed run.
10. `auth_unsupported` as a tenth reason, or `other` (decision 9).
11. The order of the pull requests: the dialect refactor first, behind the conformance suite; the dialog after `connect-postgres-structured` group 4.
12. The `estimate` mapping for MySQL (decision 6) and that MariaDB is unguarded until a cost field is found; the interface itself is `query-cost-guard`'s.
13. That CI is paused (#252): the legs are written for when it runs.
