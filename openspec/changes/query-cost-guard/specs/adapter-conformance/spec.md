## ADDED Requirements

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
