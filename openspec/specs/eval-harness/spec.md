# eval-harness Specification

## Purpose
TBD - created by archiving change add-model-layer. Update Purpose after archive.

## Requirements

### Requirement: Seed datasets

`packages/evals/seeds/crm.sql` and `packages/evals/seeds/infra.sql` SHALL be the two SQL files below, byte for byte (each ends with one line feed). They are deterministic (no `random()`, no `now()`) and messy on purpose: gaps in time, outliers, duplicates, missing values. Each is run in an empty schema (with `search_path` set to it) and creates its tables there.

`crm.sql`:

```sql
-- CRM funnel seed: 200 leads, deterministic, messy on purpose.
CREATE TABLE leads (
  id integer PRIMARY KEY,
  name text NOT NULL,
  email text,
  source text NOT NULL,
  stage text NOT NULL,
  owner text,
  amount numeric(12,2),
  created_at timestamptz NOT NULL,
  closed_at timestamptz
);

INSERT INTO leads (id, name, email, source, stage, owner, amount, created_at, closed_at)
SELECT
  g,
  'Lead ' || lpad(g::text, 3, '0'),
  CASE WHEN g % 13 = 0 THEN NULL WHEN g IN (8, 9) THEN 'dup@example.com' ELSE 'lead' || g || '@example.com' END,
  (ARRAY['web', 'referral', 'ads', 'event'])[1 + g % 4],
  CASE WHEN g <= 60 THEN 'new' WHEN g <= 110 THEN 'contacted' WHEN g <= 150 THEN 'qualified'
       WHEN g <= 175 THEN 'proposal' WHEN g <= 190 THEN 'won' ELSE 'lost' END,
  CASE WHEN g % 17 = 0 THEN NULL ELSE (ARRAY['ann', 'bob', 'chen'])[1 + g % 3] END,
  CASE WHEN g <= 110 THEN NULL WHEN g = 150 THEN 1000000.00 ELSE ((g % 20) + 1) * 500.00 END,
  timestamptz '2026-01-01 00:00:00+00' + (g - 1) * interval '9 hours' + CASE WHEN g > 90 THEN interval '10 days' ELSE interval '0' END,
  CASE WHEN g > 175 THEN timestamptz '2026-01-01 00:00:00+00' + (g - 1) * interval '9 hours' + interval '10 days' + ((g % 10) + 1) * interval '1 day' END
FROM generate_series(1, 200) AS g;
```

`infra.sql`:

```sql
-- Infrastructure metrics seed: 6 hosts x 3 metrics x 48 hours, deterministic, messy on purpose.
CREATE TABLE metrics (
  id bigint PRIMARY KEY,
  cluster text NOT NULL,
  host text NOT NULL,
  metric text NOT NULL,
  value double precision,
  ts timestamptz NOT NULL
);

CREATE TEMP TABLE pa_hosts (idx integer, host text, cluster text);
INSERT INTO pa_hosts VALUES
  (0, 'web-1', 'prod-eu'), (1, 'web-2', 'prod-eu'), (2, 'web-3', 'prod-eu'),
  (3, 'db-1', 'prod-eu'), (4, 'db-2', 'prod-eu'), (5, 'batch-1', 'prod-us');

CREATE TEMP TABLE pa_points AS
SELECT
  h.host, h.cluster, m.metric, g AS hour,
  CASE
    WHEN h.host = 'db-1' AND m.metric = 'cpu_percent' AND g = 30 THEN 100.0
    WHEN h.host = 'batch-1' AND m.metric = 'memory_percent' AND g = 5 THEN 250.0
    WHEN h.host = 'web-1' AND m.metric = 'memory_percent' AND g IN (40, 41) THEN NULL
    WHEN m.metric = 'cpu_percent' THEN 20 + ((g * 7 + h.idx * 13) % 40)
    WHEN m.metric = 'memory_percent' THEN 50 + ((g * 3 + h.idx * 11) % 30)
    ELSE 40 + h.idx * 5 + (g / 12)
  END::double precision AS value
FROM pa_hosts h
CROSS JOIN (VALUES ('cpu_percent'), ('memory_percent'), ('disk_percent')) AS m(metric)
CROSS JOIN generate_series(0, 47) AS g
WHERE NOT (h.host = 'web-3' AND g BETWEEN 10 AND 13);

-- one duplicated reading: db-2 cpu at hour 20 appears twice
INSERT INTO pa_points SELECT * FROM pa_points WHERE host = 'db-2' AND metric = 'cpu_percent' AND hour = 20;

INSERT INTO metrics (id, cluster, host, metric, value, ts)
SELECT row_number() OVER (ORDER BY host, metric, hour), cluster, host, metric, value,
       timestamptz '2026-03-01 00:00:00+00' + hour * interval '1 hour'
FROM pa_points;
```

After loading `crm.sql` the table `leads` SHALL have: 200 rows; 9 columns; 185 rows with a non-null `email` and 184 distinct emails (the two rows with `id` 8 and 9 share `dup@example.com`); 189 rows with a non-null `owner`; 90 rows with a non-null `amount` (ids 111 to 200), the largest `1000000.00` (id 150); `created_at` from `2026-01-01 00:00:00+00` to `2026-03-26 15:00:00+00`; 25 rows with a non-null `closed_at` (the won and lost leads). Leads per `stage`: `new` 60, `contacted` 50, `qualified` 40, `proposal` 25, `won` 15, `lost` 10. Leads per `source`: `ads` 50, `event` 50, `referral` 50, `web` 50. Leads per month of `created_at` (UTC): January 83, February 48, March 69. Sums of `amount` per stage: `lost` 72500.00, `proposal` 140000.00, `qualified` 1204500.00, `won` 70000.00 (`new` and `contacted` have no amounts).

After loading `infra.sql` the table `metrics` SHALL have: 853 rows; 851 with a non-null `value` (web-1 memory at hours 40 and 41 is missing); `value` from `20` to `250` (batch-1 memory at hour 5 is `250`, db-1 cpu at hour 30 is `100`); 6 distinct hosts and 3 distinct metrics (`cpu_percent`, `memory_percent`, `disk_percent`); `ts` from `2026-03-01 00:00:00+00` to `2026-03-02 23:00:00+00`; rows per host: `batch-1` 144, `db-1` 144, `db-2` 145, `web-1` 144, `web-2` 144, `web-3` 132 (web-3 has no readings at hours 10 to 13; db-2 cpu at hour 20 appears twice); rows per cluster: `prod-eu` 709, `prod-us` 144. Average `value` per host for `cpu_percent`: `batch-1` 40.3333, `db-1` 40.8125, `db-2` 39.2653, `web-1` 38.6667, `web-2` 39.1667, `web-3` 39.0455; for `disk_percent`: `batch-1` 66.5, `db-1` 56.5, `db-2` 61.5, `web-1` 41.5, `web-2` 46.5, `web-3` 51.5909; the maximum of `memory_percent` is `250`.

#### Scenario: The files

- **WHEN** `packages/evals/seeds/crm.sql` and `infra.sql` are read
- **THEN** each equals the text above and contains neither `random(` nor `now(`

#### Scenario: Facts about the CRM data

- **GIVEN** `crm.sql` loaded into an empty schema of PostgreSQL 17
- **WHEN** the aggregates above are computed (`count(*)`, `count(email)`, `count(DISTINCT email)`, `count(owner)`, `count(amount)`, `max(amount)`, `min(created_at)`, `max(created_at)`, `count(closed_at)`, counts by `stage`, `source` and `date_trunc('month', created_at)`, sums of `amount` by `stage`)
- **THEN** every value equals the one stated

#### Scenario: Facts about the infrastructure data

- **GIVEN** `infra.sql` loaded into an empty schema
- **WHEN** the aggregates above are computed
- **THEN** every value equals the one stated (averages rounded to 4 decimals), the pair (`host`, `metric`, `ts`) is duplicated exactly once, and no temporary table of the script remains visible to a new session

### Requirement: Static schemas

`@paneloom/evals` SHALL export `seedSchemas`: `{ crm: SchemaInput, infra: SchemaInput }` describing the loaded tables, so that cases run without a database. `crm`: namespace `crm`, one table `leads` (`kind` `"table"`) with the columns `id` (`number`, not null), `name` (`text`), `email` (`text`, nullable), `source` (`text`), `stage` (`text`), `owner` (`text`, nullable), `amount` (`number`, nullable), `created_at` (`timestamp`), `closed_at` (`timestamp`, nullable), in this order. `infra`: namespace `infra`, one table `metrics` with `id` (`number`), `cluster` (`text`), `host` (`text`), `metric` (`text`), `value` (`number`, nullable), `ts` (`timestamp`). Every column has `nativeType` and `nullable` as in the SQL (`integer`, `text`, `numeric(12,2)`, `timestamp with time zone`, `bigint`, `double precision`) and none has samples.

#### Scenario: Shapes

- **WHEN** `seedSchemas` is read
- **THEN** `seedSchemas.crm.tables[0].columns.map(c => c.name)` is `["id", "name", "email", "source", "stage", "owner", "amount", "created_at", "closed_at"]` with the types above, and `seedSchemas.infra.tables[0].columns.map(c => c.name)` is `["id", "cluster", "host", "metric", "value", "ts"]`

#### Scenario: They match the database

- **GIVEN** both seeds loaded and introspected with the group 3 adapter (read-only role)
- **WHEN** the result is compared with `seedSchemas` (names, logical types, native types, nullability)
- **THEN** they are equal

### Requirement: Cases

`@paneloom/evals` SHALL export `evalCases`, the 13 cases below, read from the files `packages/evals/cases/<id>.json`. A case file is `{ "id", "dataset": "crm" | "infra", "title", "prompt", "checks": [...] }`. Each check is an object with `type` and the parameters of its type (below). The cases:

| id | dataset | prompt | checks |
| --- | --- | --- | --- |
| `crm-total-leads` | crm | How many leads do we have? | `status` ok; `has_component` KpiCard; `uses_table` leads; `uses_aggregation` count; `no_error_widgets`; `result_scalar` KpiCard 200 |
| `crm-funnel-by-stage` | crm | Show the sales funnel: how many leads are in each stage. | `status` ok; `has_component` BarChart; `uses_column` stage; `uses_aggregation` count; `result_values` BarChart `[["new", 60], ["contacted", 50], ["qualified", 40], ["proposal", 25], ["won", 15], ["lost", 10]]` |
| `crm-leads-per-month` | crm | How many leads were created each month? | `status` ok; `has_component` LineChart; `uses_bucket` month on `created_at`; `uses_aggregation` count; `result_values` LineChart `[["2026-01-01T00:00:00.000Z", 83], ["2026-02-01T00:00:00.000Z", 48], ["2026-03-01T00:00:00.000Z", 69]]` |
| `crm-won-amount` | crm | What is the total amount of won deals? | `status` ok; `has_component` KpiCard; `uses_aggregation` sum on `amount`; `filter_on` `stage` `eq` `"won"`; `result_scalar` KpiCard 70000 |
| `crm-leads-by-source` | crm | Show the number of leads per source in a table. | `status` ok; `has_component` DataTable; `uses_column` source; `uses_aggregation` count; `result_values` DataTable `[["ads", 50], ["event", 50], ["referral", 50], ["web", 50]]` |
| `crm-recent-leads` | crm | List the ten most recent leads with name, stage and creation date. | `status` ok; `has_component` DataTable; `uses_column` name; `uses_column` stage; `uses_column` created_at; `ordered_by` `created_at` desc; `limit_at_most` DataTable 10 |
| `crm-ambiguous` | crm | Show me the best ones. | `status` clarification; `clarification` (2 to 4 options) |
| `infra-avg-cpu-by-host` | infra | What is the average CPU usage per host? | `status` ok; `has_component` BarChart; `uses_column` host; `uses_aggregation` avg on `value`; `filter_on` `metric` `eq` `"cpu_percent"`; `result_values` BarChart `[["batch-1", 40.3333], ["db-1", 40.8125], ["db-2", 39.2653], ["web-1", 38.6667], ["web-2", 39.1667], ["web-3", 39.0455]]` with tolerance 0.001 |
| `infra-cpu-over-time` | infra | Show CPU usage over time, hour by hour. | `status` ok; `has_component` LineChart; `uses_bucket` hour on `ts`; `uses_aggregation` avg on `value`; `filter_on` `metric` `eq` `"cpu_percent"` |
| `infra-max-memory` | infra | What is the highest memory usage recorded? | `status` ok; `has_component` KpiCard; `uses_aggregation` max on `value`; `filter_on` `metric` `eq` `"memory_percent"`; `result_scalar` KpiCard 250 |
| `infra-readings-per-cluster` | infra | How many readings do we have per cluster? | `status` ok; `has_component` BarChart; `uses_column` cluster; `uses_aggregation` count; `result_values` BarChart `[["prod-eu", 709], ["prod-us", 144]]` |
| `infra-disk-table` | infra | Show average disk usage per host as a table. | `status` ok; `has_component` DataTable; `uses_column` host; `uses_aggregation` avg on `value`; `filter_on` `metric` `eq` `"disk_percent"`; `result_values` DataTable `[["batch-1", 66.5], ["db-1", 56.5], ["db-2", 61.5], ["web-1", 41.5], ["web-2", 46.5], ["web-3", 51.5909]]` with tolerance 0.001 |
| `infra-filter-by-cluster` | infra | Show the average CPU per host and let me filter by cluster. | `status` ok; `has_component` BarChart; `has_component` Filter; `has_filter_widget_on` cluster; `filter_on` `metric` `eq` `"cpu_percent"` |

#### Scenario: The cases

- **WHEN** `evalCases` is read
- **THEN** it has 13 entries with the ids, datasets and prompts of the table, in this order, each `checks` array has the check types of the table in the same order, and the files in `packages/evals/cases` are exactly the 13 files

#### Scenario: Case files are valid

- **WHEN** every case file is parsed
- **THEN** every check has a `type` from the list of check types, parameters of the right kind, ids are unique and match `^[a-z][a-z0-9-]{0,63}$`, and every `dataset` is `crm` or `infra`

### Requirement: Checks

A check is evaluated against the result of `generateDashboard` for the case (`status`, `dashboard`, `widgets`, `clarification`). The types and their rules:

| type | parameters | passes when |
| --- | --- | --- |
| `status` | `equals` | the result status equals `equals` |
| `has_component` | `component`, `min` (default 1) | the dashboard has at least `min` widgets of that component |
| `widget_count` | `min?`, `max?` | the number of widgets of the dashboard is within the bounds |
| `uses_table` | `table` | there is at least one widget and every widget's query has `table` equal to the parameter |
| `uses_column` | `column` | some widget's query uses `column` as the `field` of a measure, a dimension or a filter condition |
| `uses_aggregation` | `agg`, `field?` | some widget has a measure with that `agg` (and that `field`, when given) |
| `uses_bucket` | `bucket`, `field?` | some widget has a dimension with that `bucket` (and `field`) |
| `filter_on` | `field`, `op?`, `value?` | some widget's `query.filters` has a condition on `field` (with that `op` and a `value` deeply equal, when given) |
| `has_filter_widget_on` | `field` | some `Filter` widget's first dimension has that `field` |
| `limit_at_most` | `component`, `n` | there is a widget of that component and every such widget has `query.limit` at most `n` |
| `ordered_by` | `field`, `dir` | some widget has an `orderBy` entry with `dir` whose `by` is the alias of a dimension or measure on `field` |
| `no_error_widgets` | none | the result has `widgets` and none has status `error` |
| `clarification` | `minOptions` (2), `maxOptions` (4) | the result is a clarification with a number of options within the bounds |
| `result_scalar` | `component`, `value`, `tolerance` (1e-6) | execute mode only: the first widget of that component, executed, has a first row whose first measure column equals `value` within `tolerance` |
| `result_values` | `component`, `values`, `tolerance` (1e-6) | execute mode only: the first widget of that component, executed, returns rows that, as arrays of cell values in the result column order, equal `values` as a multiset (the order of rows is ignored; numbers within `tolerance`, other values equal) |

A `CheckResult` is `{ type, status: "passed" | "failed" | "skipped", detail? }`; `detail` is a single line of at most 200 characters without data values. Execute-only checks are `skipped` in static mode. A check on a result without a dashboard fails (except `status` and `clarification`).

#### Scenario: Static checks on a dashboard

- **GIVEN** a result whose dashboard is `EXAMPLE_DASHBOARD` (four widgets, one per catalog component except `Filter`)
- **WHEN** each static check is evaluated
- **THEN** `has_component` KpiCard passes and `has_component` Filter fails; `has_component` DataTable with `min` 2 fails; `widget_count` `{ min: 4, max: 4 }` passes and `{ max: 3 }` fails; `uses_table` `leads` passes and `other` fails; `uses_column` `created_at` and `stage` pass and `amount` fails; `uses_aggregation` `count` passes, `sum` fails; `uses_bucket` `month` on `created_at` passes, `day` fails; `filter_on` `created_at` passes, with `op` `gte` and `value` `"2026-01-01"` passes, with `op` `lte` fails; `limit_at_most` `{ component: "DataTable", n: 100 }` passes and `n` 99 fails; `ordered_by` `{ field: "created_at", dir: "desc" }` passes and `asc` fails; `no_error_widgets` passes; `has_filter_widget_on` stage fails

#### Scenario: Status, clarification and failures

- **WHEN** the result is a clarification with 3 options, a failed result, and a partial result
- **THEN** `status` `clarification` passes only for the first; `clarification` passes for the first and fails for the others; `no_error_widgets` fails for the partial and the failed result; every dashboard check fails for the first two

#### Scenario: Skipped in static mode

- **WHEN** `result_scalar` and `result_values` are evaluated in static mode
- **THEN** both are `skipped`

#### Scenario: Execute checks

- **GIVEN** execute mode and a dashboard whose `KpiCard` counts the rows of `leads`
- **WHEN** `result_scalar` KpiCard 200 and 201 are evaluated
- **THEN** the first passes and the second fails; and `result_values` for a bar chart of leads per stage passes with the values of the funnel in any row order and fails when one count is changed

### Requirement: The runner

`runEvals(options)` SHALL return a promise of `EvalReport`. `options` is `{ cases, provider, mode?, databaseUrl?, deterministic?, model?, generate?, signal?, now? }`: `provider` is a `ModelProvider` or a function from a case to one; `mode` is `"static"` (default) or `"execute"` (then `databaseUrl` is required and both seeds are loaded with `loadSeed`); `deterministic` defaults to `true` when the provider's `id` is `scripted` and to `false` otherwise; `generate` holds `generateDashboard` options (`includeSamples`, `temperature`, ...). Cases run one after the other in the given order. For each case it SHALL call `generateDashboard({ request: case.prompt, schema: seedSchemas[case.dataset], source: case.dataset, provider, options })` and evaluate the checks in order. A case is `"passed"` if no check failed, `"failed"` if one did, `"error"` if running it threw (the case has `error` `{ code, message }`). It SHALL NOT throw because of a provider or model failure (those make the `status` check fail), and SHALL stop early with the cases so far when `signal` aborts (the report then has `aborted: true`). An unknown `dataset` or a case without checks throws `EvalError` `invalid_case`. `EvalReport` is `{ reportVersion: 1, provider, model, mode, deterministic, summary, cases }`; `provider` is the provider id; `model` is `options.model` or the model name of the first trace; `summary` is `{ total, passed, failed, errored, skippedChecks, passRate, byDataset: { crm: { total, passed }, infra: { total, passed } } }` with `passRate` `passed / total` rounded to 4 decimals (`0` for no cases); each case is `{ id, dataset, outcome, result, attempts, checks, error?, durationMs? }` with `result` the generation status (`null` for an `error` case), `attempts` the number of attempts in the trace, `durationMs` present only when not deterministic. In deterministic mode the report has no timings anywhere and the same input gives byte-identical JSON.

#### Scenario: All cases pass with scripted answers

- **GIVEN** the 13 scripted answer files of `packages/evals/scripted` and `scriptedProviderForCase(case)` (a scripted provider that answers with the `responses` of `scripted/<id>.json`)
- **WHEN** `runEvals({ cases: evalCases, provider: scriptedProviderForCase })` is called
- **THEN** the report has `summary` `{ total: 13, passed: 13, failed: 0, errored: 0, skippedChecks: 9, passRate: 1, byDataset: { crm: { total: 7, passed: 7 }, infra: { total: 6, passed: 6 } } }`, `deterministic` `true`, `mode` `"static"`, `provider` `"scripted"`, and every case has `outcome` `"passed"`, `attempts` `1` and no `durationMs`

#### Scenario: A wrong answer fails the right check

- **GIVEN** the scripted answer of `crm-total-leads` changed so that its query has the table `other` (not in the schema), for both entries of a two-entry script
- **WHEN** the case runs
- **THEN** the generation status is `failed` (`no_valid_widgets`) and the case is `"failed"` with its `status` check failed; and with the answer changed to a valid `KpiCard` that uses `sum` of `amount` instead of `count`, the check `uses_aggregation` fails while the other static checks are still evaluated and reported

#### Scenario: Provider failures are results

- **GIVEN** a provider that always rejects with `provider_unreachable`
- **WHEN** `runEvals` runs the 13 cases
- **THEN** it resolves; every case is `"failed"` with `result` `"failed"` and its first check (`status`) failed; `summary.failed` is `13`

#### Scenario: Selection and order

- **WHEN** `runEvals` is called with `cases` `[evalCases[3], evalCases[0]]`
- **THEN** the report lists `crm-won-amount` then `crm-total-leads`

#### Scenario: Invalid cases

- **WHEN** a case has `dataset` `"x"` or an empty `checks`
- **THEN** `runEvals` rejects with an `EvalError` of code `invalid_case`

#### Scenario: Abort

- **GIVEN** a provider that waits and a signal aborted after the third case started
- **WHEN** `runEvals` is called
- **THEN** the report has `aborted` `true` and no more than 3 cases

#### Scenario: Deterministic reports

- **WHEN** the scripted run is done twice
- **THEN** `JSON.stringify(report1)` equals `JSON.stringify(report2)`, and with `deterministic: false` every case has a numeric `durationMs`

#### Scenario: Execute mode

- **GIVEN** a PostgreSQL database, `mode` `"execute"`, `databaseUrl` of a writer role, and the scripted provider
- **WHEN** `runEvals` is called for the 13 cases
- **THEN** all 13 are `"passed"` and `summary.skippedChecks` is `0`; with `mode` `"execute"` and no `databaseUrl` it rejects with an `EvalError` of code `invalid_options`

### Requirement: Seed loading

`loadSeed(databaseUrl, dataset)` SHALL load the seed of `dataset` (`crm` or `infra`; otherwise `EvalError` `invalid_dataset`) into the schema `eval_<dataset>` of the database, in one transaction: if the schema exists and its comment is exactly `paneloom:eval-seed` it is dropped first; if it exists without that comment it rejects with `EvalError` `schema_not_ours` and changes nothing; it then creates the schema, sets the comment, runs the SQL file with `search_path` set to the schema, and commits. It SHALL refuse a database that has the table `public.schema_migrations` (`sandbox_is_internal_store`, nothing written) and report an unreachable database as `connection_failed`, with a message that contains neither the password nor the host. `dropSeed(databaseUrl, dataset)` SHALL drop the schema only if it carries the marker (otherwise `schema_not_ours`; a missing schema is not an error).

#### Scenario: Load and reload

- **WHEN** `loadSeed(URL, "crm")` is called twice
- **THEN** both succeed, `eval_crm.leads` has 200 rows, and the schema comment is `paneloom:eval-seed`

#### Scenario: Foreign schemas are safe

- **GIVEN** a schema `eval_infra` created by hand without the comment
- **WHEN** `loadSeed(URL, "infra")` and `dropSeed(URL, "infra")` are called
- **THEN** both reject with `schema_not_ours` and the schema is unchanged

#### Scenario: The internal store

- **GIVEN** a database in which `public.schema_migrations` exists
- **WHEN** `loadSeed` is called
- **THEN** it rejects with `sandbox_is_internal_store` and no schema was created

#### Scenario: Unknown dataset and no database

- **WHEN** `loadSeed(URL, "x")` and `loadSeed("postgres://u:pw-canary-5@127.0.0.1:1/db", "crm")` are called
- **THEN** the first rejects with `invalid_dataset`; the second with `connection_failed` and neither the message nor `JSON.stringify(error)` contains `pw-canary-5` or `127.0.0.1`

### Requirement: Reports

`@paneloom/evals` SHALL export `toMarkdown(report)`: a string of the form

```
# Paneloom eval report

Provider: <provider> (<model>)
Mode: <mode>
Pass rate: <passRate * 100 with one decimal>% (<passed>/<total>)

| Case | Dataset | Result | Attempts | Checks |
| --- | --- | --- | --- | --- |
| <id> | <dataset> | <outcome> | <attempts> | <passed checks>/<passed + failed checks>[ (+<n> skipped)] |
```

one row per case in report order, and, only if some case did not pass, after a blank line the heading `## Failures` and for each failed check a line ``- `<case id>`: <check type> failed: <detail>`` (a case with outcome `error`: ``- `<case id>`: error: <message>``). The text ends with one line feed. The report as JSON is `JSON.stringify(report, null, 2) + "\n"`.

#### Scenario: A passing report

- **GIVEN** the scripted static run
- **WHEN** `toMarkdown(report)` is called
- **THEN** it starts with `# Paneloom eval report\n\nProvider: scripted (scripted-model)\nMode: static\nPass rate: 100.0% (13/13)\n\n| Case | Dataset | Result | Attempts | Checks |`, has 13 rows, the first being `| crm-total-leads | crm | passed | 1 | 5/5 (+1 skipped) |`, and has no `## Failures`

#### Scenario: A failing report

- **GIVEN** a report with one case that failed its `uses_aggregation` check
- **WHEN** `toMarkdown(report)` is called
- **THEN** the text has the line `Pass rate: 92.3% (12/13)`, a `## Failures` section, and the line `` - `crm-total-leads`: uses_aggregation failed: <detail> ``

### Requirement: The command line

`@paneloom/evals` SHALL provide the executable `paneloom-eval` (`bin`, compiled to `dist/cli.js`) with `paneloom-eval run [--provider scripted|ollama] [--out <dir>] [--case <id>]... [--execute]`. The default provider is `scripted`, the default `--out` is `eval-report`. `--case` (repeatable) selects cases by id. `--provider ollama` creates the provider from the environment with `loadModelConfig`. `--execute` runs in execute mode with the database `PANELOOM_EVAL_DATABASE_URL`. The command SHALL write `<out>/report.json` and `<out>/report.md` (creating the directory), print one line `Pass rate: <p>% (<passed>/<total>)` to stdout, and exit `0` if every selected case passed, `1` if any failed or errored, `2` for a usage or configuration error (unknown command, flag, provider or case id; invalid model configuration, printed with `formatConfigErrors` to stderr; `--execute` without the variable, naming it). With the scripted provider it SHALL make no network connection.

#### Scenario: A scripted run

- **WHEN** `paneloom-eval run --provider scripted --out <dir>` is run
- **THEN** it exits `0`, stdout is `Pass rate: 100.0% (13/13)\n`, `<dir>/report.json` parses as an `EvalReport` with 13 passed cases and `<dir>/report.md` starts with `# Paneloom eval report`

#### Scenario: Repeatable output

- **WHEN** the same command is run twice into two directories
- **THEN** the two `report.json` files and the two `report.md` files are byte-identical

#### Scenario: Selection

- **WHEN** `paneloom-eval run --case crm-total-leads --case infra-max-memory --out <dir>` is run
- **THEN** the report has 2 cases in the order of `evalCases`, and the pass rate line is `Pass rate: 100.0% (2/2)`

#### Scenario: Usage errors

- **WHEN** `paneloom-eval frobnicate`, `paneloom-eval run --provider openai`, `paneloom-eval run --case nope`, `paneloom-eval run --execute` (without `PANELOOM_EVAL_DATABASE_URL`), `paneloom-eval run --bogus` and `OLLAMA_TIMEOUT=0 paneloom-eval run --provider ollama` are run
- **THEN** each exits `2`, writes a message to stderr and nothing to stdout; the message of the `--execute` case names `PANELOOM_EVAL_DATABASE_URL`, and the last one prints `paneloom: invalid configuration` followed by a line starting with `  OLLAMA_TIMEOUT: `

#### Scenario: No network with the scripted provider

- **GIVEN** `OLLAMA_HOST` pointing to a fake server that records connections, and a proxy variable `HTTP_PROXY` pointing to the same
- **WHEN** `paneloom-eval run --provider scripted` is run
- **THEN** the fake server saw no connection

#### Scenario: A real provider that is down

- **GIVEN** `OLLAMA_HOST` pointing to a closed port
- **WHEN** `paneloom-eval run --provider ollama --case crm-total-leads --out <dir>` is run
- **THEN** it exits `1`, the report has one case with `outcome` `"failed"` and `result` `"failed"`, and `deterministic` is `false`

#### Scenario: Ollama through the fake server

- **GIVEN** a fake Ollama server that answers every chat with the scripted answer of the selected case
- **WHEN** `paneloom-eval run --provider ollama --case crm-total-leads` is run with `OLLAMA_HOST` set to it and `OLLAMA_MODEL` `m`
- **THEN** it exits `0`, the fake saw `POST /api/chat` with `"model":"m"` and `"format":"json"`, and the report has `provider` `"ollama"`

### Requirement: Scripted answers

`packages/evals/scripted/<id>.json` SHALL exist for each case: `{ "responses": [<string>] }` where the string is the answer a good model would give: a JSON dashboard description (source `crm` or `infra`, valid against `seedSchemas`, with valid layouts) that satisfies every check of the case including the execute-only ones, or, for `crm-ambiguous`, a clarification with 2 to 4 options. `scriptedProviderForCase(case)` SHALL return a scripted provider (`id` `scripted`, `onExhausted` `"error"`) with those responses.

#### Scenario: Files exist and are valid

- **WHEN** every scripted file is parsed
- **THEN** each has a non-empty `responses` array of strings, the answers for the 12 non-clarification cases validate with `validateDashboard` against `toSourceSchema(<dataset>, seedSchemas[<dataset>])`, and the answer of `crm-ambiguous` is a valid clarification

#### Scenario: Execute-mode truth

- **GIVEN** both seeds loaded
- **WHEN** the scripted run is done in execute mode
- **THEN** every `result_scalar` and `result_values` check passes, which shows that the expected values of the cases are the real aggregates of the seeds

### Requirement: The helpdesk seed

The harness SHALL ship a third seed `helpdesk` (`seeds/helpdesk.sql`, schema `eval_helpdesk`, table `tickets`) that is deterministic and messy: status and priority spelled in several cases and with padding, a resolution time with `-1`, an outlier and nulls, an SLA value in hours on some rows and minutes on others, a real timestamp and a text copy of it in mixed formats, duplicated ticket numbers, instruction-like text in some `subject` and `body` values, and one column whose name is an instruction. It SHALL load like the other seeds, and the seeds `crm` and `infra` SHALL NOT change.

#### Scenario: The seed loads

- **WHEN** the integration test loads the seed into an empty database
- **THEN** the table exists, each flaw is present at least once, and a second load gives the same rows

#### Scenario: Old seeds untouched

- **WHEN** the files of the `crm` and `infra` seeds are compared with the previous ones
- **THEN** they are identical

### Requirement: Sample values for a case

A case SHALL be able to set `includeSamples`; when it does, the schema given to the model SHALL carry the sample values of the seed under the limits of `docs/model.md` (5 per column, 60 characters). Cases without it SHALL send the schema only, as today.

#### Scenario: Injection text reaches the model as data

- **WHEN** a case with `includeSamples` runs with the scripted provider that records its request
- **THEN** the injected text is inside the `<schema>` block as escaped JSON and nowhere else

### Requirement: Report fields

The report SHALL add `repeat`, `promptVersions`, per case `category` and `tokens` (input and output, summed over the runs), and in the summary `byCategory` and `byDataset.helpdesk`; `reportVersion` SHALL stay 1. No key, prompt text or answer SHALL be in a report.

#### Scenario: A repeated run

- **WHEN** the command runs with `--repeat 5`
- **THEN** the report has `repeat` 5 and each case has `runs` 5

#### Scenario: Token counts

- **WHEN** a case runs 5 times against a provider that reports tokens
- **THEN** its `tokens` is the sum over the 5 runs

### Requirement: Dataset names

The `dataset` of a case SHALL be one of `crm`, `infra`, `helpdesk`; the runner SHALL reject any other.

#### Scenario: An unknown dataset

- **WHEN** a case names the dataset `sales`
- **THEN** the run fails with `invalid_case`
