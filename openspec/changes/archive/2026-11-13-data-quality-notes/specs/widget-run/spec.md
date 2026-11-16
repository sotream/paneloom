## ADDED Requirements

### Requirement: The run result can carry two data-quality facts

For a non-empty result, the run result SHALL be able to carry **`repeats`** `[{ column, rows, distinct }]` and **`nonPositive`** `{ field, count, negativeOnly }`. `repeats` SHALL be present when the widget has a `count` measure with no field and the widget's table has id-like columns (a `text` or `number` column named `id` or `uuid`, ending in `_id`, `_uuid`, `_no`, `_num` or `_number`, or `ticket_`, `order_`, `invoice_` followed by `ref`, `code`, `no` or `id`; the bare names `order`, `ticket` and `invoice` do not count) that are not hidden (not in Settings `redactColumns`, not matched by the default redaction pattern or the category-values denylist) and not a dimension of the widget, at most 3 of them; it SHALL list only the columns whose `count(distinct)` is lower than `count(*)` under the widget's own filters. `nonPositive` SHALL be present when the widget has an `avg` field (the rows where it is 0 or less) or else a `sum` field (the rows where it is negative), for the first such field in measure order, and only when the count is above 0. They SHALL come from at most two extra aggregate queries per run in all (the first is the one that already carries the counts and bounds, the second counts the non-positive rows with one more filter and runs only when fewer than two data-quality notes are known), executed after the main query has returned, inside the run's source call with its row limit and abort signal and only the time that remains of the run's timeout (an extra that would exceed it SHALL be skipped, so a note never delays or fails the widget), taking no extra budget unit and writing no audit row. A failed, timed-out or rejected extra query SHALL leave its facts out and SHALL NOT fail the run. There SHALL be no row cap. `sql`, `displaySql` and `params` SHALL stay those of the widget's own query, and the facts SHALL NOT be sent to a model or put in Copy for AI.

#### Scenario: Repeated ticket numbers

- **WHEN** a KPI counts rows of a table with 400 rows and 380 distinct `ticket_no`
- **THEN** the result has `repeats` `[{ column: "ticket_no", rows: 400, distinct: 380 }]`

#### Scenario: Zeros in an average

- **WHEN** a KPI averages `resolution_minutes` and 12 of the filtered rows hold 0 or less
- **THEN** `nonPositive` is `{ field: "resolution_minutes", count: 12, negativeOnly: false }`; for a sum only negative rows count and `negativeOnly` is true

#### Scenario: A clean table

- **WHEN** the table has a unique `id` and no non-positive value in the field
- **THEN** the result has neither field

#### Scenario: A hidden column

- **WHEN** `ticket_no` is in Settings `redactColumns`
- **THEN** it is never compared and `repeats` is absent

#### Scenario: Two notes already

- **WHEN** the first extra query already shows two data-quality notes
- **THEN** the non-positive query is not run

#### Scenario: Not enough time left

- **WHEN** the main query used almost all of the run's timeout
- **THEN** the extra queries are skipped, the run returns at once without the facts and its answer is unchanged

#### Scenario: A failing extra query

- **WHEN** an extra query times out
- **THEN** the run still returns its rows, without the facts of that query
