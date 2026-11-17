# budgets Specification

## Purpose
TBD - created by archiving change add-limits-and-metrics. Update Purpose after archive.

## Requirements

### Requirement: Source query budget

`SOURCE_QUERY_BUDGET` (queries per source per rolling hour; default `0`, off; a non-integer or a value above 10000000 is a configuration error) SHALL bound the widget runs against one source across all replicas. A run SHALL be counted when it starts. When the count of the last hour (hour buckets, so accurate to the hour) has reached the budget, a run for that source SHALL be refused before any query with `429` `{"error":"budget_exceeded","budget":"source_queries"}` and `retry-after`, an audit entry of kind `run` with `status` `rejected`, and `paneloom_budget_rejected_total{budget="source_queries"}`. The counter SHALL be incremented atomically in the internal store so concurrent replicas cannot exceed the budget by racing. A refusal SHALL NOT start a query and SHALL NOT change another source's count.

#### Scenario: Budget spent

- **GIVEN** `SOURCE_QUERY_BUDGET=2`
- **WHEN** three runs go to one source
- **THEN** the first two run and the third is `429` `budget_exceeded` with no query sent to the source (the test source records its queries) and an audit entry `rejected`

#### Scenario: Other sources unaffected

- **WHEN** a second source is run after the first is at its budget
- **THEN** the run succeeds

#### Scenario: Racing

- **GIVEN** budget 5 and 20 concurrent runs against the same source on two application instances sharing one store
- **WHEN** they finish
- **THEN** exactly 5 queries reached the source

#### Scenario: Window moves

- **WHEN** the clock (test clock) passes one hour and a bucket
- **THEN** a run succeeds again

### Requirement: Model token budget

`MODEL_TOKEN_BUDGET` (input plus output tokens per actor per rolling 24 hours; default `0`, off; validated like the above) SHALL bound model use across replicas. A model call SHALL reserve tokens before it starts: unless the sum of the window has reached the budget, `min(8000, budget)` tokens are added atomically to the actor's count (concurrent calls of one actor, on any replica, see each other's reservations). When the call ends the reservation SHALL be replaced by the provider's reported usage (input plus output); a call that fails, and a provider that reports no usage, give the reservation back (the count is 0 for it) and a log line SHALL say once per model name per process that usage is not reported. When the sum has reached the budget, `POST /api/v1/generate`, the widget `edit` route and the chat route SHALL be refused before the model is called with `429` `{"error":"budget_exceeded","budget":"model_tokens"}` and `retry-after`, an audit entry with `status` `rejected`, and `paneloom_budget_rejected_total{budget="model_tokens"}`. The sum MAY pass the budget only by the excess of one call's reported usage over its reservation. A repair call counts like any other call (it is part of the flow). Another actor's use SHALL NOT affect this one. When the budget is on and the reservation cannot be written, the call SHALL be refused before the model is called with `503` `{"error":"budget_unavailable"}` and `retry-after` (fail closed); when the budget is off the store SHALL NOT be asked.

#### Scenario: Budget spent

- **GIVEN** `MODEL_TOKEN_BUDGET=1000` and a fake provider reporting 600 tokens per call
- **WHEN** three generations are sent one after another
- **THEN** the first two succeed (1200 tokens counted), the third is `429` `budget_exceeded` and the provider was called twice

#### Scenario: Calls that arrive together

- **GIVEN** `MODEL_TOKEN_BUDGET=1000` and a provider that answers after 800 ms with 600 tokens
- **WHEN** eight generations are sent at once
- **THEN** one succeeds, the others are `429` `budget_exceeded`, the provider was called once and 600 tokens are counted

#### Scenario: A failed call costs nothing

- **WHEN** the provider answers `500`
- **THEN** the count of the actor is 0 afterwards

#### Scenario: No usage reported

- **GIVEN** a provider that reports no usage
- **WHEN** many generations are sent
- **THEN** none is refused and one log line says usage is not reported

#### Scenario: Edit shares the budget

- **WHEN** a generation spends the budget and a widget edit follows
- **THEN** the edit is `429`

#### Scenario: The store cannot be used

- **GIVEN** `MODEL_TOKEN_BUDGET=1000` and a store whose `usage` table cannot be read
- **WHEN** a generation and an edit are sent
- **THEN** both are `503` `budget_unavailable` with `retry-after` and the provider was not called; with the budget off the same generation succeeds

### Requirement: Storage

Counts SHALL live in a table `usage(kind, key, bucket_start, amount)` created by migration `0004_usage.sql`, with `(kind, key, bucket_start)` unique; `amount` of a row MAY be negative (a settled reservation). Keys SHALL be the source id or the actor id, never request text. The writer that creates a bucket SHALL delete buckets older than 48 hours; there is no background timer. A failure to write the count of the source query budget SHALL NOT fail a run that was within budget (that budget fails open), a failure to write the reservation of the model token budget SHALL refuse the call (see above), and a failure to settle a reservation SHALL be logged without any counted content and ignored (the reservation stays counted).

#### Scenario: Cleanup

- **GIVEN** buckets 3 days old
- **WHEN** a new bucket is created
- **THEN** the old buckets are gone

#### Scenario: Store failure of the source query budget

- **WHEN** the count write fails during a run under budget
- **THEN** the run still succeeds and a log line records the failure
