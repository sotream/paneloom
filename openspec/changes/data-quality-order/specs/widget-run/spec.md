## MODIFIED Requirements

### Requirement: The run result can carry two data-quality facts

For a non-empty result, the run result SHALL be able to carry **`repeats`** `[{ column, rows, distinct }]` and **`nonPositive`** `{ field, count, negativeOnly }`, as `data-quality-notes` defines them, with one change to when the second extra aggregate (the count of the non-positive rows with one more filter) runs: it SHALL run whenever the target is an `avg` field, whatever data-quality notes are already known, and for a `sum` target only when fewer than two data-quality notes are known from the first aggregate. Everything else SHALL stay as defined there: at most two extra aggregates per run in all, executed after the main query inside the run's source call with its row limit and abort signal and only the time that remains of the run's timeout, no budget unit, no audit row, a failed or skipped extra query leaves its facts out without failing the run, the widget's `sql`, `displaySql` and `params` unchanged, and no use of the facts by a model or in Copy for AI.

#### Scenario: An average with two notes known

- **WHEN** a widget averages `resolution_minutes`, and the first extra query already shows missing values and repeats
- **THEN** the non-positive query still runs and `nonPositive` is present when the count is above 0

#### Scenario: A sum with two notes known

- **WHEN** a widget sums a field and the first extra query already shows two data-quality notes
- **THEN** the non-positive query is not run

#### Scenario: Not enough time left

- **WHEN** the main query used almost all of the run's timeout
- **THEN** the extra queries are skipped and the run returns at once without the facts
