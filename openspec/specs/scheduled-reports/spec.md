# scheduled-reports Specification

## Purpose
TBD - created by archiving change alerts-and-reports. Update Purpose after archive.

## Requirements

### Requirement: What a report holds

A report SHALL name a dashboard, an optional list `widgetIds` (distinct ids of `KpiCard` widgets of that dashboard, at most 12; absent means every `KpiCard` of the dashboard's current version in layout order, row then column, at most 12), a schedule and `timezone` (see `job-scheduler`), and at least one channel. An id that is not a `KpiCard` of the dashboard SHALL be `422` `not_reportable` (a chart, table or filter cannot be in a report in this version). At each fire the dashboard SHALL be read at its current version and every selected card run, one after the other, through `executeWidget` with kind `report`, no dashboard filter and no extra aggregates, so the cost guard, the run deadline, the row cap, the source budget and the hidden-column refusal apply to each. A selected id that no longer exists, and a dashboard that has no `KpiCard`, SHALL be the line status `unavailable` with class `widget_gone` or the run error `no_widgets`.

#### Scenario: Default selection

- **GIVEN** a dashboard with a bar chart, a filter and three KPI cards
- **WHEN** a report is created without `widgetIds`
- **THEN** it reports the three cards in layout order, and a card added later is in the next report

#### Scenario: A chart in the list

- **WHEN** `widgetIds` names a `LineChart`
- **THEN** the answer is `422` `not_reportable` and nothing is stored

### Requirement: The lines of a report

Each card SHALL produce one line: its title, and its number formatted with the card's `format`, `decimals` and `unit` and the source's currency by `formatReading` of `@paneloom/catalog`, which has the rules of the frontend's `formatValue` (`packages/frontend/src/charts/format.ts:16-39`, locale `en-US`; a percent is stored as a fraction and shown as a percentage, as the card does); the card's last bucket when it has a time bucket, with that bucket's date; the text `no data` when the result has no rows or a null measure; or `unavailable (<class>)` when its run failed, `<class>` being one of the fixed classes (`source_unreachable`, `query_timeout`, `budget_exceeded`, `column_hidden`, `query_rejected`, `query_too_expensive`, `not_numeric`, `truncated`, `widget_gone`, `timeout`). A value that is not a finite number SHALL be `unavailable (not_numeric)`; it is never printed. The message SHALL say "No dashboard filters applied." A failed card's transient failure SHALL be retried by re-running the whole report up to 3 times in all (see `job-scheduler`); after the last attempt the lines still failing SHALL be `unavailable`.

#### Scenario: Three kinds of line

- **GIVEN** a card with 1 240 000, a card over an empty table and a card over a hidden column
- **WHEN** the report fires
- **THEN** the lines are the first card's formatted number, `no data` and `unavailable (column_hidden)`, and the run status is `partial`

#### Scenario: A percent and a currency

- **GIVEN** a card with `format: "percent"` and value 0.1234, a card with `format: "currency"` and no unit over a source with currency `EUR` and value 1234.5, and a card with `unit: "ms"` and value 87
- **WHEN** the report is rendered
- **THEN** each line is exactly the string the frontend's `formatValue` gives for the same inputs (`12.34%` style rounding, `€1,234.50`, `87 ms`; the test pins the strings and the cases of `packages/frontend/test` for `formatValue`)

### Requirement: When a report is sent and when it is not

A fire where at least one line is a number or `no data` SHALL queue one delivery per channel (run status `ok`, or `partial` when some line is `unavailable`). A fire where every line is `unavailable` SHALL be run status `error`, queue nothing and not notify the recipients; the job's state SHALL be `error` until a later fire is `ok` or `partial`, and the state, the run history and the `paneloom_job_runs_total` series are its signal. A report SHALL NOT be sent for a `skipped` run.

#### Scenario: Everything failed

- **GIVEN** a source that is unreachable at all three attempts
- **WHEN** the report fires
- **THEN** the run is `error` (class `source_unreachable`), no delivery exists, and the job's state is `error`

#### Scenario: Run now previews

- **WHEN** `POST /api/v1/reports/{id}/run` is called
- **THEN** the answer holds the lines and the rendered subject and text, nothing is sent, the state does not change, and a run record with `trigger` `manual` is written
