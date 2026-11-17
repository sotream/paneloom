## Why

Roadmap item 4, approved by the owner on 2026-11-17: "MySQL/MariaDB adapter with the full conformance suite and read-only enforcement." The spec (section 3.1) made the data source a strategy and says every adapter must pass a shared conformance suite before it is accepted; it names `mysql` as the next one. MySQL and MariaDB are the second most common databases a person would point a dashboard tool at, and the adapter interface was built for exactly this.

Three facts make it more than a copy of the Postgres adapter, and this change is spec only so that they are decided before code:

1. **Read-only is weaker on MySQL.** `START TRANSACTION READ ONLY` refuses writes to tables but does not stop `SELECT ... INTO OUTFILE`, `GET_LOCK`, user variables or writes to temporary tables, and a statement that commits implicitly leaves the transaction. Layers 3 (the SQL text check) and 5 (the account) must carry more of the weight than they do for Postgres, and a connecting server can ask the client for a local file.
2. **The compiler writes Postgres SQL in the same function that validates.** A second dialect needs the SQL text behind an interface, without changing a byte of what Postgres produces.
3. **Several behaviours differ silently:** `NULL` sorts first ascending, the week function has modes, `LIKE` follows the collation, `AVG` of integers is a decimal, `BIGINT` and `DECIMAL` arrive as strings, a trailing `Z` is not a date. The shared suite does not test null order or any bucket but `month`, so it gets two more checks first.

## What Changes

- **Driver** (`design.md`, decision 1): `mysql2`, exact pin, with the registry facts of four candidates; `mariadb` (LGPL), `@planetscale/database` (HTTP only) and `mysql` (unmaintained) are not chosen.
- **Adapter** (`mysql-adapter`): `createMysqlAdapter`, `type` `mysql`, flavors `mysql` and `mariadb` detected from `SELECT VERSION()`; explicit driver options only (no connection string, `multipleStatements: false`, no `LOCAL_FILES`); a pool; session set up on every checkout; `execute()` prepared statements only; the timeout (`max_execution_time` / `max_statement_time`, `lock_wait_timeout`), `KILL QUERY` cancel with the killed session destroyed, the row cap, the run deadline; values mapped by the logical type of the result column; the reasons of a failed connection mapped from MySQL error codes.
- **Read-only** (`mysql-read-only`): the five layers for MySQL; a SQL text check for the MySQL dialect that allow-lists tokens (no quote, no comment of any kind, no `@`, no `INTO`, no `FOR`, no function but sixteen built-ins); `SET SESSION TRANSACTION READ ONLY` and `START TRANSACTION READ ONLY`; and a connect-time account check that parses `SHOW GRANTS` (roles included) and refuses `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `FILE`, `SUPER`, `GRANT OPTION`, `ALL` and anything it does not recognise, and warns on `CREATE`.
- **Schema** (`mysql-introspection`): `information_schema`, the type mapping (`tinyint(1)` is a boolean, `datetime` and `timestamp` are read as UTC), enum order, hidden columns and the budgets shared with Postgres from one module.
- **Dialect** (`query-dialects`): a `Dialect` for the compiler; MySQL SQL written out (backticks, `?`, six bucket expressions with ISO Monday weeks, `ISNULL` for null-last, `GROUP BY` for the `distinct` option, a literal `LIMIT`); value normalisation; collation semantics documented; `displaySql` and the reading SQL for both dialects; the Postgres output proven byte-equal.
- **Conformance** (`adapter-conformance`): two new checks (`execute.null-order`, `execute.buckets`), 21 in all; the MySQL adapter passes all 21 with none skipped on both flavors; the seed is code from `conformanceFixture`, not the eval seeds.
- **Sources** (`sources-api`, `source-screens`): `type: "mysql"` with fields or a `mysql://` URL, the schema is the database, the TLS vocabulary and default of Postgres, the Test route, a flavor, a migration; the adapter is chosen by the source's type; the Connect dialog's type choice and the list's badges.
- **CI and docs** (`ci-pipeline`, `support-policy`, `threat-model`, `data-package`): MySQL 8.4 and MariaDB 11.8 and 10.11 containers pinned by digest, the threat-model rows (the hostile server asking for a local file is the new one with weight), `docs/support.md`, the optional `describeSession`, a tenth connection reason `auth_unsupported`, and the source view's `capabilities.estimate`.
- **The estimate** (`query-dialects`): the MySQL mapping of `EXPLAIN FORMAT=JSON` to the `estimate` of `query-cost-guard`, specified now and implemented after that change (task group 5). MariaDB is guarded by rows only (no cost is compared; the spec widens `totalCost` to optional); where a source cannot be guarded the list says so. A MySQL source is unguarded until group 5.
- **The prompt does not change.** It names no database and the MySQL adapter's capabilities list the same aggregations, operators and buckets, so no prompt text, no prompt id and no billed eval run changes. The evals stay Postgres-only.

## Capabilities

### New Capabilities

- `mysql-adapter`: the driver, connect, session, execute, errors, reasons, values.
- `mysql-read-only`: the five layers, the SQL check and the account check for MySQL and MariaDB.
- `mysql-introspection`: the schema from `information_schema`.
- `query-dialects`: the `Dialect` and the MySQL SQL.

### Modified Capabilities

None. Every delta is an `ADDED` requirement, on purpose: `connect-postgres-structured`, `connect-postgres-tls-hardening` and `source-role-warnings` are in flight and each modifies "Register a PostgreSQL source" and the Connect screen, so a `MODIFIED` copy here would conflict at archive. One scenario of the living `sources-api` is knowingly overtaken: "Invalid bodies" sends `type: "mysql"` and expects `400`. The implementation pull request of group 3 amends that scenario (it sends another type) in the same change that archives, after the in-flight changes are archived.

- `sources-api` (added): "Register a MySQL or MariaDB source", "Test a MySQL or MariaDB connection", "A source is read through the adapter of its type", "The sources table holds the new type and the flavor".
- `source-screens` (added): "The Connect dialog offers a database type", "The sources list names the type".
- `adapter-conformance` (added): "Two more checks...", "The MySQL adapter passes the whole suite on both flavors".
- `data-package` (added): "The MySQL adapter is part of the public API", "Optional members of the adapter interface", "The introspection rules are one module".
- `threat-model` (added): "MySQL and MariaDB sources are in the threat model".
- `support-policy` (added): "The tested MySQL and MariaDB versions are stated".
- `ci-pipeline` (added): "MySQL and MariaDB servers in the integration jobs".

## Impact

- `packages/data`: new `src/mysql/` (`adapter.ts`, `connection.ts`, `introspect.ts`, `grants.ts`, `errors.ts`, `values.ts`, `tls.ts` or a shared `tls.ts`), `src/dialect.ts`, `src/introspect-shared.ts`, `compile.ts`, `check-sql.ts`, `display-sql.ts`, `registry-default.ts`, `testing/index.ts`, `conformance/run.ts`, the test directory and its images file; one dependency, `mysql2`.
- `packages/backend`: `api/context.ts`, `api/access.ts`, `api/sources.ts`, `api/connection.ts`, `api/store.ts`, `api/dashboards.ts`, `api/run-extras.ts`, `copy.ts`, `api/openapi.ts`, a migration (`sources.type` check, `sources.flavor`), its upgrade fixture.
- `packages/frontend`: `screens/Sources.tsx`, `api.ts`, `types.ts`, `messages.ts` (after `connect-postgres-structured` group 4).
- `docs/data-sources.md`, `docs/security.md`, `docs/threat-model.md`, `docs/support.md`, `docs/api.md`, `docs/ui.md`, `CHANGELOG.md`, `.github/workflows/ci.yaml`, `.github/dependabot.yml`.
- New egress: the service connects to the MySQL or MariaDB host the admin names, as it does for PostgreSQL. No new secret store. One new supply-chain dependency (`mysql2`, seven direct dependencies, no install script).
- No change to `docs/spec.md`, to a merged change or to the archive.

## Out of scope

- The query cost guard and the shape of `estimate` (`query-cost-guard` specifies them; this change only maps them for MySQL, as task group 5).
- MySQL in the evals, converted seeds, and any prompt text about dialects (a billed run, and nothing needs it).
- CSV on MySQL: the sandbox stays PostgreSQL.
- SSH tunnels, IAM or cloud-token authentication, Unix sockets, client certificates, an `ed25519` or LDAP authentication plugin.
- Servers that speak the protocol and are not MySQL or MariaDB (TiDB, Vitess, PlanetScale, SingleStore) as a promise.
- Cross-database queries, stored routines, views' materialisation, MariaDB sequences.
- A change of the dirty-data work (it stays on hold; only the case behaviour of `_ci` collations is noted for it).
