## MODIFIED Requirements

### Requirement: The run result can carry two data-quality facts

A non-empty run result MAY carry `repeats` `[{ column, rows, distinct }]` and `nonPositive` `{ field, count, negativeOnly }`, as `data-quality-notes` defines them. The `nonPositive` query SHALL run for an `avg` target whatever notes are known, and for a `sum` target only when fewer than two data-quality notes are known. Apart from the checks of `unusual-rows`, a run SHALL send at most two extra aggregates, bounded as "The limits of the data-fact queries" says.

#### Scenario: An average with two notes known

- **WHEN** a widget averages `resolution_minutes`, and the first extra query already shows missing values and repeats
- **THEN** the non-positive query still runs and `nonPositive` is present when the count is above 0

#### Scenario: A sum with two notes known

- **WHEN** a widget sums a field and the first extra query already shows two data-quality notes
- **THEN** the non-positive query is not run

#### Scenario: Not enough time left

- **WHEN** the main query used almost all of the run's timeout
- **THEN** the extra queries are skipped and the run returns at once without the facts

## ADDED Requirements

### Requirement: The limits of the data-fact queries

The extra queries of the data-quality facts SHALL run after the main query, inside the run's source call, with its row limit and abort signal and only the time left of the run's timeout. They take no budget unit and write no audit row. A failed or skipped one leaves its facts out without failing the run, `sql`, `displaySql` and `params` stay unchanged, and no model and no Copy for AI text uses the facts.

#### Scenario: A rejected extra query

- **WHEN** the source rejects an extra query
- **THEN** the run succeeds without that fact
