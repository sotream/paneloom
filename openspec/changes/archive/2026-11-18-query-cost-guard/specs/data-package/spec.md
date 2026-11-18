## ADDED Requirements

### Requirement: An adapter may estimate a query

`DataSourceAdapter` SHALL have an optional function `estimate(connection, compiled, options): Promise<Estimate>`, with `options` `{ timeoutMs: number, signal?: AbortSignal, nodes?: boolean }` (`timeoutMs` an integer from 1 to 600000) and

```
Estimate = { totalCost: number, planRows: number, heldRows: number, nodes?: PlanNode[] }
PlanNode = { type: string, relation?: string, index?: string, rows: number, cost: number, depth: number }
```

All numbers SHALL be finite and not negative. `totalCost` is the database's estimated total cost of the query in its own units, `planRows` its estimated number of result rows, `heldRows` the largest estimated number of rows that one step of the plan must hold before it returns a row (a sort, a hash table, a window, a materialisation), `0` when there is none. `nodes` is present only when `options.nodes` is `true`: the plan's steps in plan order, with the nesting `depth`, the planner's step `type`, the `relation` and `index` names when the step has them, and its estimated `rows` and `cost`. `estimate` SHALL NOT execute the query, SHALL validate `compiled` as `execute` does (`invalid_compiled`, `not_a_select`), and SHALL reject with `estimate_unavailable` when the database's answer cannot be turned into an `Estimate`. The names in `nodes` SHALL stay inside the process: the backend SHALL NOT put them in an answer, a log line, an audit entry or a metric. An adapter without `estimate` is valid; `execute` then ignores `limits.guard`.

`Limits` SHALL have an optional `guard`: `{ maxCost: number, maxRows: number, explainTimeoutMs: number }`, `maxCost` and `maxRows` integers from 0 to 1000000000000 (`0` is off), `explainTimeoutMs` an integer from 1 to 10000. A `guard` that is not valid is `invalid_limits`. `Limits` SHALL also have an optional `onGuard(event)`, called by `execute` with `{ result: "passed" }` or `{ result: "unavailable", reason: string }` so that a caller can count them; an `onGuard` that throws SHALL NOT change the result. `defaultLimits` SHALL NOT have a `guard` (the guard is off unless a caller sets it). When both `maxCost` and `maxRows` are `0`, or the adapter has no `estimate`, `guard` has no effect and nothing is sent.

`dataErrorCodes` SHALL also contain `too_expensive` (the guard refused the query: `details` `{ reason: "rows" | "cost", estimated: number, limit: number, estimatedCost: number, estimatedRows: number }`) and `estimate_unavailable`. The message of both SHALL be one fixed sentence with no number, name or SQL.

#### Scenario: The shape

- **WHEN** `createPostgresAdapter()` is read
- **THEN** it has a function `estimate`, and the `Limits` and `Estimate` types are exported from `@paneloom/data`

#### Scenario: No guard by default

- **WHEN** `defaultLimits` is read
- **THEN** it equals `{ timeoutMs: 15000, maxRows: 10000 }` and has no `guard`

#### Scenario: Invalid guard

- **WHEN** `execute` is called with a `guard` whose `maxCost` is `-1`, `1.5` or `"5"`, whose `explainTimeoutMs` is `0` or `10001`, or that is not an object
- **THEN** each call rejects with `invalid_limits` before anything reaches the database

#### Scenario: An adapter without estimate

- **GIVEN** an adapter that has no `estimate`
- **WHEN** `execute` is called with a `guard`
- **THEN** the query runs as without it
