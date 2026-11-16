## ADDED Requirements

### Requirement: Keyed query details

`queryDetails(query)` SHALL return `{ period, filters, aggregation, grouping, sort, limit }`: `period` the period line or `null`, `filters` the other condition lines (empty when none), `aggregation` the measure lines joined by `"; "`, `grouping`, `sort` and `limit` a line or `null`. `describeQuery` SHALL be built from it and SHALL keep its exact output. It SHALL NOT call a model or a database and SHALL NOT change its input.

#### Scenario: Same lines

- **WHEN** `describeQuery` runs on the existing fixtures
- **THEN** every existing expectation passes unchanged, and `queryDetails` returns the same lines split by key

#### Scenario: Nothing filtered

- **WHEN** the query has no filters
- **THEN** `filters` is `[]` and `period` is `null`
