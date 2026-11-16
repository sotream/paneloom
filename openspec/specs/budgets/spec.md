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

`MODEL_TOKEN_BUDGET` (input plus output tokens per actor per rolling 24 hours; default `0`, off; validated like the above) SHALL bound model use across replicas. Tokens SHALL be added when a model call ends, from the provider's reported usage; a call whose provider reports none adds 0 and a log line SHALL say so once per model name per process. When the sum has reached the budget, `POST /api/v1/generate` and the widget `edit` route SHALL be refused before the model is called with `429` `{"error":"budget_exceeded","budget":"model_tokens"}` and `retry-after`, an audit entry with `status` `rejected`, and `paneloom_budget_rejected_total{budget="model_tokens"}`. A call that starts under the budget MAY end over it (the documentation says so). A repair call counts like any other call. Another actor's use SHALL NOT affect this one.

#### Scenario: Budget spent

- **GIVEN** `MODEL_TOKEN_BUDGET=1000` and a fake provider reporting 600 tokens per call
- **WHEN** three generations are sent
- **THEN** the first two succeed (1200 tokens counted), the third is `429` `budget_exceeded` and the provider was called twice

#### Scenario: No usage reported

- **GIVEN** a provider that reports no usage
- **WHEN** many generations are sent
- **THEN** none is refused and one log line says usage is not reported

#### Scenario: Edit shares the budget

- **WHEN** a generation spends the budget and a widget edit follows
- **THEN** the edit is `429`

### Requirement: Storage

Counts SHALL live in a table `usage(kind, key, bucket_start, amount)` created by migration `0004_usage.sql`, with `(kind, key, bucket_start)` unique. Keys SHALL be the source id or the actor id, never request text. The writer that creates a bucket SHALL delete buckets older than 48 hours; there is no background timer. A failure to write a count SHALL NOT fail a request that was within budget, and SHALL be logged without any counted content.

#### Scenario: Cleanup

- **GIVEN** buckets 3 days old
- **WHEN** a new bucket is created
- **THEN** the old buckets are gone

#### Scenario: Store failure

- **WHEN** the count write fails during a run under budget
- **THEN** the run still succeeds and a log line records the failure
