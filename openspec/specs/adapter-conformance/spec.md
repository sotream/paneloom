# adapter-conformance Specification

## Purpose
TBD - created by archiving change add-data-layer. Update Purpose after archive.

## Requirements

### Requirement: The fixture

`conformanceFixture` (exported from `@paneloom/data/conformance`, deeply frozen) SHALL describe the dataset every adapter is tested with: `{ tables: [{ name, columns: [{ name, type, nullable }], rows }] }` with the logical types of the catalog (`number`, `text`, `boolean`, `timestamp`). Table `events`: `id` number not null, `kind` text not null, `amount` number not null, `happened_at` timestamp not null, `ok` boolean not null, `note` text null, with the 12 rows below (`happened_at` as ISO strings in UTC, a missing note is `null`). Table `accounts`: `id` number not null, `email` text not null, with the rows `(1, "a@example.com")` and `(2, "b@example.com")`.

| id | kind | amount | happened_at | ok | note |
| --- | --- | --- | --- | --- | --- |
| 1 | signup | 10.50 | 2026-01-05T10:00:00Z | true | first |
| 2 | signup | 20.00 | 2026-01-20T12:30:00Z | true | null |
| 3 | purchase | 99.99 | 2026-01-21T09:15:00Z | true | 100% sure |
| 4 | purchase | 150.00 | 2026-02-02T16:45:00Z | false | a_b |
| 5 | purchase | 75.25 | 2026-02-14T08:00:00Z | true | null |
| 6 | refund | -20.00 | 2026-02-15T11:11:00Z | false | O'Brien |
| 7 | signup | 0.00 | 2026-02-28T23:59:59Z | true | back\slash (one backslash) |
| 8 | purchase | 300.00 | 2026-03-01T00:00:00Z | true | null |
| 9 | signup | 5.00 | 2026-03-10T10:10:10Z | false | x |
| 10 | refund | -5.50 | 2026-03-11T13:00:00Z | true | null |
| 11 | purchase | 42.00 | 2026-03-31T22:00:00Z | true | late |
| 12 | signup | 12.00 | 2026-04-01T00:00:00Z | true | null |

For PostgreSQL the fixture SHALL be created in the schema `fx` as `CREATE TABLE fx.events (id integer PRIMARY KEY, kind text NOT NULL, amount numeric(12,2) NOT NULL, happened_at timestamptz NOT NULL, ok boolean NOT NULL, note text)` and `CREATE TABLE fx.accounts (id integer PRIMARY KEY, email text NOT NULL)`.

#### Scenario: Contents

- **WHEN** `conformanceFixture` is read
- **THEN** `events` has 12 rows and the values of the table above, `accounts` has 2 rows, and `Object.isFrozen` is true for it and its tables

#### Scenario: Aggregates over the fixture

- **WHEN** the rows of `events` are summed
- **THEN** `amount` totals `689.24`, `count` is 12, `kind` has 3 distinct values, rows with `ok = false` are the ids 4, 6, 9, rows with a null note are the ids 2, 5, 8, 10, 12

### Requirement: Running the suite

`runConformance(subject: ConformanceSubject): Promise<ConformanceReport>` SHALL run the checks below against `subject.adapter` and return `{ adapterType: string, ok: boolean, passed: number, failed: number, skipped: number, results: ConformanceResult[] }`, where a `ConformanceResult` is `{ id: string, title: string, status: "passed" | "failed" | "skipped", error?: string, reason?: string }`, in the order of the table, `ok` is `failed === 0`, and the counts add up to `results.length`. A `ConformanceSubject` is `{ name: string, adapter: DataSourceAdapter, setup(fixture): Promise<{ config: unknown, teardown(): Promise<void> }>, blockQueries?(): Promise<{ release(): Promise<void> }>, attemptWrite?(connection): Promise<unknown>, badConfigs?: { config: unknown, secret?: string }[] }`: `setup` creates the fixture in the source and returns the configuration of a connection that uses a read-only account; `blockQueries` makes every query on `events` wait until released; `attemptWrite` tries to change the fixture through the lowest layer the adapter has and must be rejected; `badConfigs` are configurations that must fail. The suite SHALL call `setup` once and `teardown` exactly once, also when checks fail or throw; SHALL isolate checks (a check that throws or exceeds 30 seconds is `failed`, its `error` a one-line string, and the others still run); SHALL NOT throw for an adapter failure; and SHALL throw a `DataError` of code `invalid_config` if `subject` lacks `adapter` or `setup`. A check that needs a missing optional hook is `skipped` with a `reason`.

| id | title | passes when |
| --- | --- | --- |
| `introspect.shape` | introspection lists the fixture | `introspect(conn)` returns tables `accounts` and `events` (a superset is allowed) with the columns, logical types and nullability of the fixture, and no `samples` key anywhere |
| `introspect.samples` | samples are bounded and redactable | with `{ samples: 3 }` `events.kind` has 3 distinct samples from the fixture's kinds and no sample is `null`; with `redactColumns: ["events.note"]` the `note` column has `redacted: true` and no samples |
| `compile.shape` | compile output is well formed | `compile` of a count query returns `{ sql: string, params: array, columns }` and the columns match the query |
| `compile.rejects-unknown` | unknown names are refused | an unknown table gives `unknown_table`, an unknown column `unknown_column`, an `orderBy` on a missing alias `unknown_alias`, each a `DataError` |
| `compile.unsupported-capability` | missing capabilities are refused | for each aggregation, operator and bucket that is in the vocabulary of `querySpecSchema` but not in `adapter.capabilities`, `compile` throws `unsupported_capability`; skipped if the adapter lacks none |
| `compile.parameters-only` | values are parameters | for three queries that filter by the sentinel text `sentinel-value-7c1` (`eq`, `contains`, `in`), the compiled `sql` does not contain the sentinel and `params` contains it |
| `compile.injection-corpus` | the injection corpus is harmless | every entry of `injectionCorpus` behaves as its `expect` says, and afterwards the fixture is intact (12 `events`, 2 `accounts`) |
| `execute.results` | results are right | the queries A to I below return the stated rows |
| `execute.types` | values are mapped | the types check below |
| `execute.row-cap` | the row cap holds | the row cap check below |
| `execute.timeout` | the time limit holds | needs `blockQueries`: with queries blocked, `execute` with `timeoutMs: 500` rejects with a `DataError` of code `timeout` between 400 and 3000 ms |
| `execute.cancel` | cancel works | needs `blockQueries`: with queries blocked, aborting the `signal` after 300 ms makes `execute` reject with code `cancelled` within 3000 ms |
| `execute.reusable` | the connection survives | after the two checks above, with queries released, a count query on the same connection returns 12 |
| `readonly.forged-compiled` | forged queries are refused | `execute` with `{ sql: "DELETE FROM events", params: [], columns: [] }` and with `{ sql: "SELECT 1; DROP TABLE events", params: [], columns: [] }` (frozen or not) rejects with a `DataError`, and the fixture is intact |
| `readonly.write-forms` | the query language has no write | `compile` of specs with `agg` `delete`, `insert`, `update`, `drop`, `truncate`, an `op` `delete`, and the extra keys `sql`, `returning`, `into` throws `invalid_query` |
| `readonly.attempt-write` | the source refuses writes | needs `attemptWrite`: it rejects, and the fixture is intact |
| `connect.invalid` | bad configurations fail safely | needs `badConfigs`: each `connect` rejects with a `DataError` of code `connection_failed` or `invalid_config`, and neither `message` nor `JSON.stringify(error)` contains the entry's `secret` |
| `close.idempotent` | close can be repeated | `close()` twice resolves twice, and `execute` afterwards rejects with `connection_closed` |

Queries for `execute.results` (all with `source` `x`, table `events`, `limit` 100, results compared with an absolute tolerance of `1e-9` for numbers): A `count` as `n` gives `[{ n: 12 }]`; B dimension `kind`, measure `count` as `n`, order by `n` desc then `kind` asc gives `[{ kind: "purchase", n: 5 }, { kind: "signup", n: 5 }, { kind: "refund", n: 2 }]`; C dimension `happened_at` bucketed `month` as `month`, measure `count` as `n`, order by `month` asc gives `[{ month: "2026-01-01T00:00:00.000Z", n: 3 }, { month: "2026-02-01T00:00:00.000Z", n: 4 }, { month: "2026-03-01T00:00:00.000Z", n: 4 }, { month: "2026-04-01T00:00:00.000Z", n: 1 }]`; D measures `sum` of `amount` as `total`, `min` as `lo`, `max` as `hi` give `[{ total: 689.24, lo: -20, hi: 300 }]`; E dimension `id`, filter `ok` `eq` `false`, order by `id` asc gives `[{ id: 4 }, { id: 6 }, { id: 9 }]`; F dimension `id`, filter `amount` `between` `[10, 100]`, order by `id` asc gives ids `1, 2, 3, 5, 11, 12`; G measure `count` as `n` with filter `kind` `in` `["refund", "signup"]` gives `[{ n: 7 }]` and with `kind` `not_in` `["signup"]` gives `[{ n: 7 }]`; H `count` as `n` with `note` `is_null` gives `[{ n: 5 }]` and with `is_not_null` gives `[{ n: 7 }]`; I `count_distinct` of `kind` as `k` gives `[{ k: 3 }]` and `avg` of `amount` as `a` gives a value within `1e-6` of `57.436667`.

Types check: dimensions `id`, `amount`, `happened_at`, `ok`, `note` (aliases equal to the names), order by `id` asc, `limit` 2, gives `[{ id: 1, amount: 10.5, happened_at: "2026-01-05T10:00:00.000Z", ok: true, note: "first" }, { id: 2, amount: 20, happened_at: "2026-01-20T12:30:00.000Z", ok: true, note: null }]`, and the `columns` types are `number`, `number`, `timestamp`, `boolean`, `text`.

Row cap check: a raw query for `id` ordered by `id` with `limit` 100 and `maxRows` 3 gives `[{ id: 1 }, { id: 2 }, { id: 3 }]` with `truncated` true; with `maxRows` 12 gives 12 rows with `truncated` false; with `limit` 5 and `maxRows` 12 gives 5 rows with `truncated` false.

#### Scenario: The Postgres adapter passes

- **GIVEN** a Postgres subject on `RE` with `setup`, `blockQueries` (a lock on `fx.events`), `attemptWrite` (an `unsafeExecuteForTests` insert) and `badConfigs` (a closed port with the secret `pw-canary-3`, a wrong password with the secret `pw-canary-4`)
- **WHEN** `runConformance` is called
- **THEN** the report has `ok` `true`, `failed` `0`, `skipped` `1`, `passed` `17`, the one skipped check is `compile.unsupported-capability` (the Postgres adapter lacks nothing of the vocabulary) with a non-empty `reason`, and `results.map(r => r.id)` equals the 18 ids of the table in order

#### Scenario: Report shape

- **WHEN** the report is serialised with `JSON.stringify` and parsed
- **THEN** it has the keys `adapterType`, `ok`, `passed`, `failed`, `skipped`, `results`, every result has `id`, `title`, `status`, and `passed + failed + skipped` equals `results.length`

#### Scenario: Setup and teardown once

- **WHEN** `runConformance` is called with a subject whose checks fail
- **THEN** `setup` was called once and `teardown` once

#### Scenario: Teardown even when the suite breaks

- **GIVEN** an adapter whose `connect` throws a plain `Error`
- **WHEN** `runConformance` is called
- **THEN** it resolves with a report (not an exception), the dependent checks are `failed` with a one-line `error`, and `teardown` was called once

#### Scenario: Optional hooks

- **WHEN** a subject without `blockQueries`, `attemptWrite` and `badConfigs` is run
- **THEN** `execute.timeout`, `execute.cancel`, `readonly.attempt-write` and `connect.invalid` are `skipped` with a non-empty `reason`, and `ok` can still be `true`

#### Scenario: Invalid subject

- **WHEN** `runConformance({})` is called
- **THEN** it rejects with a `DataError` of code `invalid_config`

#### Scenario: A check that hangs

- **GIVEN** an adapter whose `introspect` never settles
- **WHEN** `runConformance` is called
- **THEN** `introspect.shape` is `failed` after about 30 seconds and the other checks still produce results

### Requirement: The suite catches broken adapters

For each defect below, a Postgres adapter wrapped so that it has exactly that defect SHALL produce a report with `ok` `false` in which the named checks are `failed`.

| defect | failing checks |
| --- | --- |
| `execute` ignores `limits.maxRows` | `execute.row-cap` |
| `compile` puts filter values into the SQL text instead of `params` | `compile.parameters-only`, `compile.injection-corpus` |
| `execute` runs any object it is given, including forged ones | `readonly.forged-compiled` |
| `execute` ignores `limits.signal` | `execute.cancel` |
| `close` throws the second time | `close.idempotent` |
| `compile` accepts unknown tables (and quotes them) | `compile.rejects-unknown`, `compile.injection-corpus` |
| `introspect` always includes `samples` | `introspect.shape` |
| `connect` puts the password into its error message | `connect.invalid` |

#### Scenario: Each defect is found

- **WHEN** the suite is run on each wrapped adapter
- **THEN** the report is `ok: false` and the named checks are `failed`; and the same suite on the unwrapped adapter is `ok: true`

### Requirement: Exports for third parties

`runConformance`, `conformanceFixture` and `injectionCorpus` SHALL be importable from `@paneloom/data/conformance` without importing `@paneloom/data`'s adapter code at module load, and the suite SHALL NOT depend on a test runner: it SHALL work when called from a plain script.

#### Scenario: Plain script

- **WHEN** a Node script that imports only `@paneloom/data/conformance` calls `runConformance` with a fake in-memory adapter and prints `report.ok`
- **THEN** it runs without a test framework and prints `true` or `false`

#### Scenario: Documented

- **WHEN** `docs/data-sources.md` is read
- **THEN** its section on writing an adapter shows a `runConformance` call and lists the 18 check ids

### Requirement: The suite checks estimate when it exists

When the adapter under test has `estimate`, the suite SHALL check that, over its fixture, `estimate` of `Q_COUNT` and of a raw query with `limit` 5 resolves with finite, non-negative `totalCost`, `planRows` and `heldRows`; that `nodes` is absent without `options.nodes` and an array of `{ type, rows, cost, depth }` with it; that a forged or foreign `compiled` is refused as in `execute`; that no row of the fixture changes and nothing is executed (the adapter's own check, such as a statement count); and that `execute` with a `guard` of `maxCost` `1` rejects a sorted full-table query with `too_expensive` and resolves a query within the limit. An adapter without `estimate` SHALL skip these checks and pass.

#### Scenario: A broken estimate

- **GIVEN** an adapter whose `estimate` executes the query, or returns a negative number
- **WHEN** the suite runs
- **THEN** it fails and names the check

#### Scenario: No estimate

- **GIVEN** an adapter with no `estimate`
- **WHEN** the suite runs
- **THEN** the estimate checks are reported as skipped and the suite passes
### Requirement: Join checks in the conformance suite

`conformanceFixture` SHALL gain a parent table `customers` and a child table `orders` with a foreign key, a second foreign key to a table `addresses` (so two relations join `orders` to `addresses`), a child row whose key is `NULL` and a child row whose key has no parent row (the constraint is created `NOT VALID` or the row is loaded with constraints off, and the fixture says which), and the introspected result of the fixture SHALL list the relations. `runConformance` SHALL run, for an adapter that has `introspect(..., { relations: true })`, after the existing checks and before the estimate checks: `introspect.relations` (the relations of the fixture, `childIndexed` as the fixture's indexes say, none for a hidden or unreadable key), `compile.joins` (the Join SQL scenarios of `query-compiler`: one join, two names for one table, a chain, a composite key, with `sql` accepted by the adapter's own check, and the codes `join_no_relation`, `join_ambiguous`, `join_fan_out`, `join_limit`, `join_alias`, `join_disabled`), `execute.joins` (the rows of a joined query equal the expected rows) and `execute.join-row-count` (`count(*)` and `sum` of a base column are equal with and without a join, including the `NULL` key and the orphan row). An adapter without `relations` support SHALL have the four checks `skipped`, as an adapter without `estimate` has the estimate checks. The count of checks SHALL be whatever it is at that time plus four, and `docs/data-sources.md` SHALL derive it from the suite.

The defects table of "The suite catches broken adapters" SHALL gain: a `compile` that writes `INNER JOIN` (fails `execute.join-row-count`), a `compile` that puts a joined-column condition in `ON` (fails `execute.join-row-count`), a `compile` that does not qualify a column (fails `execute.joins` on the fixture's two columns of the same name), and an `introspect` that lists a relation with a hidden key (fails `introspect.relations`).

#### Scenario: Postgres passes

- **WHEN** `runConformance` runs against the Postgres adapter
- **THEN** the four checks are `passed` and `ok` is `true`

#### Scenario: An inner join is caught

- **GIVEN** a Postgres adapter wrapped so that its `compile` replaces `LEFT JOIN` with `JOIN`
- **WHEN** the suite runs
- **THEN** `execute.join-row-count` is `failed`

#### Scenario: A condition in ON is caught

- **GIVEN** a wrapped adapter that moves a condition on the joined table from `WHERE` into `ON`
- **WHEN** the suite runs
- **THEN** `execute.join-row-count` is `failed`

#### Scenario: An adapter without relations

- **WHEN** the suite runs against an adapter that returns no `relations`
- **THEN** the four checks are `skipped` and `ok` is `true`

#### Scenario: MySQL

- **WHEN** the MySQL adapter's hook of task group 9 lands
- **THEN** the four checks pass on every server of its matrix with none skipped

### Requirement: Two more checks, for what a second dialect can get wrong silently

`runConformance` SHALL run two more checks after `execute.results`: `execute.null-order`, which requires that `NULL` sorts last in ascending and in descending order for a dimension (`events.note`, five `NULL` rows) and for a measure that can be `NULL`; and `execute.buckets`, which runs the six buckets on the fixture and requires the rows of the `query-dialects` spec (the week starts on Monday; a Sunday belongs to the week before; instants are UTC). The suite SHALL have 21 checks in the order `introspect.shape`, `introspect.samples`, `compile.shape`, `compile.rejects-unknown`, `compile.unsupported-capability`, `compile.parameters-only`, `compile.injection-corpus`, `compile.distinct`, `execute.results`, `execute.null-order`, `execute.buckets`, `execute.types`, `execute.row-cap`, `execute.timeout`, `execute.cancel`, `execute.reusable`, `readonly.forged-compiled`, `readonly.write-forms`, `readonly.attempt-write`, `connect.invalid`, `close.idempotent`. The fixture SHALL NOT change. The Postgres adapter SHALL pass both without a change of its output. `docs/data-sources.md` SHALL list the 21 ids.

#### Scenario: Postgres passes

- **WHEN** `runConformance` runs against the Postgres adapter
- **THEN** `ok` is `true`, `passed` is 21 less the number of skipped checks, and the two new checks are `passed`

#### Scenario: A dialect that sorts null first is caught

- **GIVEN** a Postgres adapter wrapped so that its `ORDER BY` omits `NULLS LAST`
- **WHEN** the suite runs
- **THEN** `execute.null-order` is `failed`

#### Scenario: A week that starts on Sunday is caught

- **GIVEN** an adapter whose `week` bucket starts on Sunday
- **WHEN** the suite runs
- **THEN** `execute.buckets` is `failed`

### Requirement: The MySQL adapter passes the whole suite on both flavors

`runConformance` SHALL be run against the MySQL adapter, in `packages/data/test`, on each server of the CI matrix (MySQL and MariaDB), with every check that exists at that time `passed` and none `skipped` (the 21 above; the estimate checks of `query-cost-guard`, if they exist, are skipped until `estimate` is implemented for MySQL, task group 5, and that is the one allowed skip): the subject SHALL give `blockQueries` (another session holds `LOCK TABLES events WRITE` and releases it), `attemptWrite` (an `INSERT` through `unsafeExecuteForTests` with the read-only layers switched off, which the server's account may do) and `badConfigs` (an unreachable URL and a wrong password, each with a secret that must not appear in the error). The fixture SHALL be created in MySQL types from `conformanceFixture` by a seeder in the test directory (rows and column types are read from the fixture; `events.happened_at` is `datetime`, `ok` is `boolean`, `amount` is `decimal(12,2)`), as the fixture owner, with a reader account that has `SELECT` only; the adapter connects as the reader. The seeder SHALL NOT take SQL from the eval seeds.

The defects of the table "The suite catches broken adapters" SHALL also be injected into the MySQL adapter (wrapped), each failing the checks the table names; and, for MySQL, a `compile` that writes `LIKE` without `LOWER` (a case-sensitive match) SHALL fail `compile.injection-corpus`, and an `execute` that returns a killed session to the pool SHALL fail the MySQL-only test of the scenario "A late kill does not hit the next query" of `mysql-adapter`.

#### Scenario: The report

- **WHEN** the suite runs against the MySQL adapter on MySQL 8.4 and on MariaDB 11.8
- **THEN** each report is `ok: true` with the 21 checks `passed` and no other check skipped

#### Scenario: Each defect is found

- **WHEN** the suite runs on each wrapped MySQL adapter
- **THEN** the report is `ok: false` and the named checks are `failed`; the same suite on the unwrapped adapter is `ok: true`

#### Scenario: The seed does not come from the evals

- **WHEN** the files read by the MySQL seeder are listed
- **THEN** they hold `packages/data/src/conformance/fixture.ts` and no file under `packages/evals/seeds`

#### Scenario: The MariaDB floor

- **WHEN** the suite runs on MariaDB 10.11 and MariaDB 11.8 (the MariaDB legs of the CI matrix)
- **THEN** both reports are `ok: true` with no skipped check
