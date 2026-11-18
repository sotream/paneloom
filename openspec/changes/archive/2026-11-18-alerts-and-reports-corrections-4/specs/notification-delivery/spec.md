## MODIFIED Requirements

### Requirement: A notice holds only what the widget shows

Every message an alert or a report sends, by any channel, SHALL be rendered from one typed `Notice` built by the evaluator: `{ event, job: { id, kind, name }, dashboard: { id, title }, items: [{ title, status, value, formatted, bucket? }], alert?: { operator, threshold, state, previousState }, test }`, where `status` is `ok`, `no_data` or `unavailable` (with a fixed class), `value` is a finite number or `null`, `formatted` is the text of the value, and `bucket` is the ISO date of a time bucket. A channel renderer SHALL take a `Notice` and nothing else. A notice SHALL NOT contain a row, a column value that is not the one measure read, a category or dimension value other than a time bucket, a column name, SQL, query parameters, a sample value, an error message, a source name or address, or the id of a source. A result that is not the number of a `KpiCard` or `LineChart` measure SHALL NOT produce a notice (see `alerts`, `scheduled-reports`). Audit entries of kind `alert` and `report` are the exception to the rule on SQL and parameters: they hold `sql` and `params` as an entry of kind `run` does (`audit-log`), for the reader of the audit log; a notice, a message, a webhook body, an answer, a run record and a log line never do. A column hidden by Settings or by the default pattern SHALL never reach a notice: the run is refused before any value exists (`column_hidden`) and the job reports that class. The PERSONAL name pattern SHALL NOT block a numeric aggregate (it governs only what goes to a model); the hidden-column rule is the one that applies.

#### Scenario: Canaries

- **GIVEN** a source whose rows hold `CANARY-ROW` in a text column and `CANARY-HIDDEN` in a hidden column, an alert and a report on KPI cards over it, and a recipient and a webhook
- **WHEN** both fire and every message, webhook body, answer, run record and log line is read, and the audit entries of the two jobs
- **THEN** no message, webhook body, answer, run record or log line contains `CANARY-ROW`, `CANARY-HIDDEN`, SQL text, a parameter, the source's host or name; the audit entries of kind `alert` and `report` may hold `sql` and `params` as a run entry holds them (`audit-log`), and hold no row, no value of a hidden column, no source host or name

#### Scenario: A hidden column

- **GIVEN** an alert whose measure is `sum(salary_hidden)` and `salary_hidden` is in `redactColumns`
- **WHEN** it fires
- **THEN** the run is `error` with class `column_hidden`, no number is computed, and the notice that goes out (after three failed fires) names the class and no column

#### Scenario: A personal-looking measure

- **GIVEN** a `KpiCard` over `count_distinct(email)` and `email` is not hidden
- **WHEN** an alert on it fires
- **THEN** the number is sent (PERSONAL does not block an aggregate); with `email` in `redactColumns` the run is refused as above

#### Scenario: Renderers see only a notice

- **WHEN** the renderers of the email and the webhook are called with a `Notice` object that has an extra field `rows`
- **THEN** their output does not contain it (the type has no such field and the renderers read named fields only)
