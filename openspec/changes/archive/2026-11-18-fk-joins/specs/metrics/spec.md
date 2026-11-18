## ADDED Requirements

### Requirement: Join hint series

The endpoint SHALL expose `paneloom_join_hints_total{kind}` with the fixed values `index` and `view` (anything else is `other`), counting one for each run answer or `query_too_expensive` refusal that carried an index entry in `hints` and one for each that carried a view, as `join-hints` says. No label SHALL hold a source, table, column, widget, number or name, and the series SHALL be listed in `docs/operations.md` with the others (the existing test keeps the document equal to the rendered series).

#### Scenario: Counts

- **WHEN** a run with an index hint, a refusal with an index and a view, and a run with no hint are done
- **THEN** `{kind="index"}` rose by 2, `{kind="view"}` by 1

#### Scenario: Nothing sensitive

- **GIVEN** a hinted run over a table named `CANARY-TABLE`
- **WHEN** `/metrics` is read
- **THEN** the table name is nowhere in it

#### Scenario: Documented

- **WHEN** `docs/operations.md` is compared with the rendered series
- **THEN** the new series is in both
