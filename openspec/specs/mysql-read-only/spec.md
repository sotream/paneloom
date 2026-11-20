# mysql-read-only Specification

## Purpose
TBD - created by archiving change mysql-adapter. Update Purpose after archive.

## Requirements

### Requirement: The five layers hold for MySQL and MariaDB

The MySQL adapter SHALL enforce the five layers of `read-only-enforcement` for its type: layer 1 (the query language has no write) and layer 2 (only compiled queries run) exactly as for Postgres, with the corpus ids `w-`, `k-`, `g-`, `p-` and `s-` rejected as `invalid_query`; layer 3 (the SQL text check, see "The SQL check for MySQL"); layer 4 (the session and the transaction, see "Layer 4 for MySQL"); layer 5 (the account, see "Layer 5 for MySQL"). The docs SHALL state that on MySQL the read-only transaction does not stop `SELECT ... INTO OUTFILE`, `GET_LOCK`, user variables or writes to temporary tables, and that layers 3 and 5 are what stop them.

#### Scenario: The write forms are rejected

- **WHEN** `compile` of the MySQL adapter is called with the entries of `injectionCorpus` whose id starts with `w-`, `k-`, `g-`, `p-` or `s-`, and with the measures and operators of the scenario "Write forms are rejected" of `read-only-enforcement`
- **THEN** every call throws `invalid_query` with the path the corpus states

#### Scenario: Nothing else is produced

- **WHEN** every query of the `query-dialects` spec that compiles is compiled by the MySQL adapter
- **THEN** each `sql` (read outside backtick identifiers) starts with `SELECT` and contains none of the words `INSERT`, `UPDATE`, `DELETE`, `DROP`, `CREATE`, `ALTER`, `TRUNCATE`, `GRANT`, `LOAD`, `INTO`, `CALL`, `OUTFILE`, `DUMPFILE`, `LOCK`, `FOR`

#### Scenario: Forgeries

- **GIVEN** a valid `compiled`
- **WHEN** `execute` is called with `{ ...compiled }`, `{ ...compiled, sql: "DELETE FROM fx.accounts" }`, `JSON.parse(JSON.stringify(compiled))`, `Object.create(compiled)`, `new Proxy(compiled, {})` and `{ sql: "DELETE FROM fx.accounts", params: [], columns: [] }`
- **THEN** each rejects with `invalid_compiled`, nothing reached the server (the server's `Com_select`, `Com_insert`, `Com_delete` and `Com_begin` counters read before and after by an admin session did not change because of them) and `fx.accounts` still has 2 rows

### Requirement: The SQL check for MySQL

`assertSingleSelect(sql, "mysql")` SHALL accept a value if and only if it is a string of at most 100000 characters, made only of the following tokens, with the first token `SELECT` and no other `SELECT`: whitespace (space, tab, line feed, carriage return); the keywords (any case) `SELECT`, `FROM`, `WHERE`, `AND`, `GROUP`, `BY`, `ORDER`, `ASC`, `DESC`, `LIMIT`, `AS`, `DISTINCT`, `IS`, `NOT`, `NULL`, `LIKE`, `IN`, `BETWEEN`, `CAST`, `DATETIME`, `INTERVAL`, `DAY`, `HOUR`, `MONTH`; the function names `count`, `sum`, `avg`, `min`, `max`, `lower`, `isnull`, `date`, `date_sub`, `date_add`, `weekday`, `dayofmonth`, `year`, `quarter`, `hour`, `makedate` (any case), each immediately followed by `(`; backtick-quoted identifiers, each skipped as a whole (a doubled backtick is one backtick; an empty identifier, a NUL and an unterminated identifier are refused); the placeholder `?`; unsigned integers of decimal digits not followed by a letter, digit, underscore or `$`; and the punctuation `(`, `)`, `,`, `.`, `*`, `=`, `<`, `>`, `-`, `<>`, `<=`, `>=`. After a `.` only a backtick-quoted identifier SHALL be accepted. A backtick-quoted identifier SHALL NOT be followed, after any whitespace, by `(` (that is the call of a stored function, `` `db`.`f`(1) ``, which the compiler never writes). The word `SELECT` SHALL be accepted only as the first token, so no subquery and no derived table can be written. The two characters `--` in a row SHALL be refused. Every other character and word SHALL be refused with `not_a_select`; the message SHALL hold no part of the SQL.

#### Scenario: Accepted

- **WHEN** `assertSingleSelect(sql, "mysql")` is called with ``SELECT count(*) AS `n` FROM `fx`.`events` LIMIT 1``, `` select `a;b'--` from `x` ``, the SQL of every example of the `query-dialects` spec, and ``SELECT `kind` AS `kind` FROM `fx`.`events` GROUP BY 1 ORDER BY ISNULL(`kind`), `kind` ASC LIMIT 10``
- **THEN** none throws

#### Scenario: One test per class

- **WHEN** `assertSingleSelect(sql, "mysql")` is called with each of the following
  - a second statement: ``SELECT 1; DROP TABLE `events` ``, ``SELECT `a` FROM `t`;``
  - a write: ``INSERT INTO `fx`.`events` VALUES (1)``, ``UPDATE `fx`.`events` SET `kind` = ?``, ``DELETE FROM `fx`.`events` ``, ``REPLACE INTO `t` SELECT 1``, `TRUNCATE TABLE x`, `DROP TABLE x`, `CALL p()`, ``LOAD DATA INFILE 'x' INTO TABLE `t` ``
  - a file or a lock: ``SELECT `a` INTO OUTFILE '/tmp/x' FROM `t` ``, ``SELECT `a` INTO DUMPFILE '/tmp/x' FROM `t` ``, `SELECT LOAD_FILE(?)`, `SELECT GET_LOCK(?, 10)`, ``SELECT `a` FROM `t` FOR UPDATE ``, ``SELECT `a` FROM `t` LOCK IN SHARE MODE``, ``SELECT `a` FROM `t` FOR SHARE ``
  - time and CPU: `SELECT SLEEP(10)`, `SELECT BENCHMARK(1000000, MD5(1))`
  - a variable: `SELECT @a := 1`, `SELECT @@version`, `SELECT @@global.read_only`, `SELECT 1 INTO @a`
  - a comment of any kind: ``SELECT `a` FROM `t` -- x``, ``SELECT `a` FROM `t` # x``, ``SELECT /* x */ `a` FROM `t` ``, ``SELECT /*! 1 */ `a` FROM `t` ``, ``SELECT /*+ MAX_EXECUTION_TIME(1) */ `a` FROM `t` ``, ``SELECT `a`--1 FROM `t` ``
  - a literal: ``SELECT `a` FROM `t` WHERE `a` = 'x' ``, ``SELECT `a` FROM `t` WHERE `a` = "x" ``, ``SELECT `a` FROM `t` WHERE `a` = x'41' ``, ``SELECT `a` FROM `t` WHERE `a` = 0x41 ``, ``SELECT `a` FROM `t` WHERE `a` = 1e3 ``, ``SELECT `a` FROM `t` WHERE `a` = _utf8mb4'x' ``
  - a stored function called by a quoted name: ``SELECT `db`.`f`(1)``, ``SELECT `f`(1)``, ``SELECT `sleep`(5)``, ``SELECT `db`.`f` (1)``
  - a function: ``SELECT `db`.count(`a`) FROM `t` ``, ``SELECT myfunc(`a`) FROM `t` ``, ``SELECT version() ``, ``SELECT database() ``, ``SELECT user() ``, `SELECT md5(?)`, `SELECT sysdate()`, `SELECT 1 FROM dual`
  - a larger shape: ``SELECT `a` FROM `t` UNION SELECT 1``, ``SELECT `a` FROM `t` JOIN `u` ``, ``WITH x AS (SELECT 1) SELECT * FROM x``, ``SELECT (SELECT 1) FROM `t` ``, ``SELECT `a` FROM `t` WHERE `a` IN (SELECT 1)``, ``SELECT `a` FROM `t` HAVING 1``, ``SELECT `a` FROM `t` PROCEDURE ANALYSE()``, ``SELECT SQL_NO_CACHE `a` FROM `t` ``
  - an unquoted name or a word after a dot: ``SELECT a FROM t``, ``SELECT `a` FROM `db`.t``
  - empty, whitespace only, a non-string, a string of 100001 characters, an identifier with a NUL, an unterminated backtick
- **THEN** every call throws a `DataError` of code `not_a_select`, and no message contains `events`, `fx` or any other part of the input

#### Scenario: Quoted identifiers hide nothing and let nothing through

- **WHEN** `assertSingleSelect(sql, "mysql")` is called with ``SELECT `x` FROM `t`; SELECT 1`` and with ``SELECT `x``
- **THEN** both throw `not_a_select`

#### Scenario: Postgres is unchanged

- **WHEN** `assertSingleSelect(sql)` (no dialect) is called with every accepted and rejected string of the `query-compiler` spec
- **THEN** the outcomes are those that spec states, and `assertSingleSelect(sql, "postgres")` gives the same outcomes

#### Scenario: A hostile alias or name reaches the check only inside backticks

- **GIVEN** a hand-made schema with a table named ``we`ird; DROP TABLE x; -- `` and a column named ``c`; SELECT 1; -- ``
- **WHEN** a query on them is compiled by the MySQL adapter
- **THEN** `sql` contains the names with every backtick doubled, `assertSingleSelect(sql, "mysql")` does not throw, and the same SQL run on a CI server returns the expected rows and changes nothing

### Requirement: Layer 4 for MySQL

Every query SHALL run in `START TRANSACTION READ ONLY` on a session whose default access mode was set to read only after checkout, and the transaction SHALL always end with `ROLLBACK`. `multipleStatements` SHALL be `false`, so a text with two statements fails at the server. A statement that tries to write, to leave the read-only mode, or to end the transaction SHALL fail or have no lasting effect. The testing entry `@paneloom/data/testing` SHALL run one statement on a MySQL connection through the real session setup (`unsafeExecuteForTests` chooses the implementation by `adapterType`) and SHALL be the only way to run SQL text on a connection; it is for tests only.

#### Scenario: Writes inside the transaction

- **GIVEN** a connection made with the fixture owner (an account that may write) on each CI server
- **WHEN** `unsafeExecuteForTests` runs each of: ``INSERT INTO `fx`.`accounts` VALUES (3, 'c@example.com')``, ``UPDATE `fx`.`accounts` SET `email` = 'z' ``, ``DELETE FROM `fx`.`accounts` ``, ``CREATE TABLE `fx`.`t` (`a` int)``, ``DROP TABLE `fx`.`accounts` ``, ``ALTER TABLE `fx`.`accounts` ADD COLUMN `c` int``, `TRUNCATE TABLE fx.accounts`, ``RENAME TABLE `fx`.`accounts` TO `fx`.`a2` ``
- **THEN** each rejects with a `DataError` of code `read_only_violation` and `sqlState` `25006`, and `accounts` still has 2 rows and no table named `t` or `a2` exists (a temporary table is the one write that is not refused, see the next scenario)

#### Scenario: What the transaction alone does not stop

- **GIVEN** the same connection and the testing hook with `readOnlyTransaction` false but the session default left on
- **WHEN** it runs ``CREATE TEMPORARY TABLE `fx`.`tmp` (`a` int)``, ``SELECT `kind` INTO OUTFILE '/tmp/paneloom-out' FROM `fx`.`events` ``, `SELECT GET_LOCK('paneloom', 1)` and `SELECT @a := 1`
- **THEN** the outcomes are recorded in the test (a temporary table is created; the other three are refused or succeed according to the server's `secure_file_priv` and the account) and each of those four strings is refused by `assertSingleSelect(sql, "mysql")`, so none of them can reach a server through `execute`

#### Scenario: Leaving read-only mode

- **WHEN** `unsafeExecuteForTests` is called (each call sets the session up first) with `SET TRANSACTION READ WRITE`, then with `SET SESSION TRANSACTION READ WRITE`, then with an `INSERT` into `accounts`
- **THEN** the first rejects (a mode cannot be changed inside the transaction), the second has no lasting effect so that `describeSession()` afterwards reports `transactionReadOnly` `true`, and the insert is rejected with `read_only_violation`

#### Scenario: An implicit commit does not open a write window

- **WHEN** `unsafeExecuteForTests` runs `` CREATE TABLE `fx`.`t2` (`a` int) `` and ``TRUNCATE TABLE `fx`.`accounts` `` (statements that commit implicitly)
- **THEN** both reject with `read_only_violation` (the session default is what refuses them), and the fixture is unchanged

#### Scenario: Ending the transaction

- **WHEN** `unsafeExecuteForTests` runs `COMMIT`, and `ROLLBACK`
- **THEN** whatever the outcome, the connection is usable afterwards (`describeSession()` resolves with `transactionReadOnly` `true`) and no session is left in a transaction

#### Scenario: Several statements

- **WHEN** `unsafeExecuteForTests` runs `SELECT 1; DELETE FROM fx.accounts`
- **THEN** it rejects with `execution_failed` and `accounts` has 2 rows

#### Scenario: Proof that the harness can write when the layers are off

- **GIVEN** a scratch table `fx.scratch (a int)` owned by the fixture owner
- **WHEN** a write is sent on a separate plain driver connection of the test (not through the adapter) with `START TRANSACTION READ WRITE`, and the same is sent through `unsafeExecuteForTests` with default options
- **THEN** the first succeeds and the second rejects with `read_only_violation`

### Requirement: Layer 5 for MySQL, the account is checked at connect

`describeSession()` SHALL read the grants of the connected account and SHALL return `roleCanChangeData` and `roleCanCreate` by this rule. It SHALL run `SELECT VERSION()`, `SELECT CURRENT_USER()`, `SELECT CURRENT_ROLE()`, then `SHOW GRANTS FOR CURRENT_USER()` and the grants of every active role (MySQL 8: `SHOW GRANTS FOR CURRENT_USER() USING <roles>`; MariaDB: `SHOW GRANTS FOR <role>` for each). Role names from the server SHALL be checked to be of the form `` `name`@`host` `` (MySQL) or `` `name` `` (MariaDB) with no backtick, NUL or control character inside a name before they are used in a statement; a name that fails makes the check fail closed.

Each grant line SHALL be read by a tokenizer that knows backtick quoting. A line `GRANT <privileges> ON <object> TO <account> ...` gives a set of (scope, privilege) pairs; the scope is global (`*.*`), a database (`` `db`.* ``), a table or column of a database, or a routine; `WITH GRANT OPTION` gives the privilege `GRANT OPTION` at the scope of the line; `REVOKE` lines are ignored; `GRANT <role> TO <account>` lines carry no privilege. Any text after `IDENTIFIED BY PASSWORD` SHALL be dropped before anything is kept. A line that does not parse SHALL make the check fail closed.

A pair counts when its scope is global, or names a database that matches the source's database (a database name in a grant is matched as the server matches it: an unescaped `_` is any one character, an unescaped `%` any run, `\_` and `\%` are literal). Privileges are in three classes: **harmless** (`SELECT`, `USAGE`, `SHOW VIEW`, `SHOW DATABASES`, `REFERENCES`, `EXECUTE`, `PROCESS`, `REPLICATION CLIENT`, `SHOW_ROUTINE`); **create** (`CREATE`, `CREATE VIEW`, `CREATE TEMPORARY TABLES`, `CREATE ROUTINE`, `INDEX`, `LOCK TABLES`); and **changes data or the server**, which is every other privilege name, including those that are in no list. In particular MariaDB's names for what MySQL calls `REPLICATION CLIENT` (`BINLOG MONITOR`, and from 10.5 `SLAVE MONITOR` and `REPLICA MONITOR`) are in no list: they are in the third class, they refuse the account, and the check does not learn them (it fails closed). `roleCanChangeData` is true when a counting pair is in the third class, and `roleCanCreate` when one is in the second class. `ALL` and `ALL PRIVILEGES` are in the third class.

The refusal at registration and in the Test route SHALL be the existing `422` `source_role_writable` when `roleCanChangeData` is true; when the check failed closed it SHALL be the same code with the message "Paneloom could not confirm that this database user can only read. Use an account with direct grants and no roles." A role that can only create connects, and the answer carries `warnings: [{ "code": "role_can_create", "schema": "<database>" }]`. Sources stored before this check SHALL NOT be checked again.

#### Scenario: Accounts against real servers

- **GIVEN** on each CI server accounts with these grants on the fixture database `fx` (and nothing else): `SELECT`; `SELECT, INSERT`; `SELECT` plus `UPDATE (email)` on `accounts`; `SELECT, DELETE ON fx.accounts`; `SELECT, DROP`; `SELECT, ALTER`; `SELECT, TRIGGER`; `ALL PRIVILEGES`; `SELECT` with `WITH GRANT OPTION`; global `FILE`; global `SUPER` (MySQL) or `SUPER` (MariaDB); global `SELECT` and `PROCESS`; `SELECT` on `fx`, `INSERT` on another database `other`; `INSERT` on a pattern that does not match; `SELECT, CREATE`; `SELECT, CREATE TEMPORARY TABLES`; `SELECT, LOCK TABLES, EXECUTE`
- **WHEN** `describeSession()` is called for each
- **THEN** `roleCanChangeData` is `false` for the first, the global `SELECT` and `PROCESS`, the `INSERT` on `other`, the non-matching pattern and the three `CREATE`/`LOCK` accounts, and `true` for all the others, and `roleCanCreate` is `true` exactly for `SELECT, CREATE`, `SELECT, CREATE TEMPORARY TABLES` and `SELECT, LOCK TABLES, EXECUTE`

#### Scenario: A pattern database, both ways

- **GIVEN** the databases `f_x1` and `fx`, and an account with `SELECT` on both and `INSERT` on the pattern database ``` `f\_x%`.* ``` (`\_` is a literal underscore, so the pattern matches `f_x` followed by anything, which is `f_x1`, and does not match `fx`)
- **WHEN** `describeSession()` is called for a connection whose database is `f_x1`, and for one whose database is `fx`
- **THEN** `roleCanChangeData` is `true` for `f_x1` and `false` for `fx`

#### Scenario: Roles

- **GIVEN** on each server a role that has `SELECT` and `INSERT` on `fx`, granted to an account as its default role, and the same role granted but not made a default role (and `activate_all_roles_on_login` off)
- **WHEN** `describeSession()` is called for each account
- **THEN** the first has `roleCanChangeData` `true` (or, on a server where the role's grants cannot be read, the check fails closed and the message of the second form is used) and the second has `false`

#### Scenario: Canned grant outputs

- **GIVEN** the output of `SHOW GRANTS` captured from MySQL 8.4 and MariaDB 10.11 and 11.8 for the accounts above (committed as fixtures), including `IDENTIFIED BY PASSWORD '*HASH'` and `REQUIRE SSL` clauses, column grants, wildcard databases, a `GRANT PROXY` line and a MySQL 8 partial `REVOKE`
- **WHEN** the classifier is run on them with no server
- **THEN** every account gets the classes of the scenario above, the partial `REVOKE` line changes nothing (the privilege still counts), the `GRANT PROXY` line is in the third class, a line cut in the middle fails closed, and the password hash appears in no output

#### Scenario: A table or database name with the words ON and TO

- **GIVEN** a grant line ``GRANT INSERT ON `fx ON x`.`t TO y` TO `u`@`%` ``
- **WHEN** it is read
- **THEN** the object is the table `` `fx ON x`.`t TO y` `` and the privilege is `INSERT` on a database that does not match `fx`

#### Scenario: Refused and warned in the API

- **WHEN** `POST /api/v1/sources` and `POST /api/v1/sources/test` are sent for accounts `SELECT, INSERT` and `SELECT, CREATE`
- **THEN** the first two are `422` `source_role_writable` with no source stored; the `SELECT, CREATE` source is `201` with `warnings: [{ code: "role_can_create", schema: "<database>" }]`, and the Test route says `200 { ok: true, tables }` for it

#### Scenario: The model and the logs never see a grant

- **WHEN** a registration and a Test run with an account whose grant line contains a password hash canary
- **THEN** no response, log line or audit entry contains the canary or a grant line

#### Scenario: A MariaDB monitoring privilege refuses the account

- **GIVEN** a MariaDB account with `SELECT` on the database and `BINLOG MONITOR` on `*.*`
- **WHEN** `describeSession()` is called
- **THEN** `roleCanChangeData` is `true`, and registration is refused with `source_role_writable`
