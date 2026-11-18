# job-scheduler Specification

## Purpose
TBD - created by archiving change alerts-and-reports. Update Purpose after archive.

## Requirements

### Requirement: One runner per due job, through a lease

Every replica of `serve` with `SCHEDULER_ENABLED` not `false` SHALL run the scheduler loop after the store answers and migrations have run. Every 5 seconds (with up to 1 second of random jitter) a replica SHALL claim at most `SCHEDULER_CONCURRENCY` minus its running fires of the jobs that are `enabled`, whose `next_run_at` is not after the store's `now()` and whose lease is empty or past, with one statement that locks the candidate rows `FOR UPDATE SKIP LOCKED` and sets `lease_owner` (a random id of the process) and `lease_until` (`now()` plus `QUERY_TIMEOUT` plus 60 seconds). While a fire runs the replica SHALL extend the lease every third of its length. Two replicas SHALL never hold the same job's lease at once, and a replica SHALL NOT wait for a row another replica has locked. The result of a fire (the job's state, the run record, the outbox rows, the next `next_run_at`) SHALL be written in one transaction that first checks that `lease_owner` is still the replica's; when it is not, the replica SHALL abort the fire's source query, write nothing and send nothing. A job whose runner stopped (crash, kill, a stuck process) SHALL be claimed by another replica after its lease ends, at most one lease length plus one tick later, and its slot SHALL be worked from the start.

#### Scenario: Two replicas, one job

- **GIVEN** two replicas and one due alert
- **WHEN** both ticks run at the same moment
- **THEN** exactly one claims it, the other claims nothing and does not block, and the alert runs once

#### Scenario: A runner dies

- **GIVEN** a replica that claimed a due report and is killed before it commits
- **WHEN** its lease ends and another replica ticks
- **THEN** the other replica claims the job within one lease plus one tick, runs the slot and sends the report once (the first replica sent nothing)

#### Scenario: A lost lease

- **GIVEN** a runner that stalls past its lease while another replica takes the job and commits the slot
- **WHEN** the first runner resumes and tries to commit
- **THEN** its commit changes no row, no delivery of its fire exists, and `paneloom_scheduler_claims_total{result="lost"}` is incremented

#### Scenario: Disabled scheduler

- **GIVEN** `SCHEDULER_ENABLED=false` on a replica
- **WHEN** jobs become due
- **THEN** that replica claims none, and the API of that replica still serves the job routes

### Requirement: Time comes from the store

Whether a job is due and whether a lease is alive SHALL be decided by SQL against the store's `now()`. The claim SHALL return `now()` and the next slot SHALL be computed from it. No replica SHALL compare its own clock with `next_run_at` or `lease_until`. A replica's local clock SHALL be used only for the webhook timestamp header, the email `Date` header and metrics.

#### Scenario: A skewed replica

- **GIVEN** a replica whose clock is 10 minutes fast and another that is correct, and a report due at 08:00
- **WHEN** both tick around 08:00 by the store's clock
- **THEN** the report is claimed once, at the slot of the store's time, not 10 minutes early

### Requirement: Schedules are presets

An alert's schedule SHALL be `{ "everyMinutes": n }`, `n` an integer from `JOBS_MIN_PERIOD` (default 5) to 1440; its slots are `anchor_at + k * n` minutes (the anchor is the creation time and is kept when the period changes), in elapsed time, with no time zone. A report's schedule SHALL be `{ "frequency", "time" }` and `timezone`: `frequency` `daily`, `weekly` (with `weekdays`, 1 to 7 ISO weekdays, at least one, no duplicates) or `monthly` (with `dayOfMonth`, an integer 1 to 28 or the string `"last"`); `time` is `HH:MM`, 24-hour, whole minutes. A report SHALL have at most one slot per local date. Any other key, a value out of range, a `dayOfMonth` of 29 to 31, a `timezone` that is not an IANA zone name known to the runtime (an offset such as `UTC+2` and an empty value included), or a `timezone` on an alert SHALL be `400` with an issue at its path.

#### Scenario: Valid and invalid

- **WHEN** a report is created with `{ "frequency": "weekly", "weekdays": [1, 4], "time": "08:30" }` and `Europe/Kyiv`, and others with `dayOfMonth` 31, `time` `24:00`, `weekdays` `[]`, `timezone` `UTC+2`, and an alert with `everyMinutes` 1 (the minimum is 5)
- **THEN** the first is `201` and each other is `400` `invalid_request` with the path of its field

### Requirement: Time zones and clock changes

A local wall time on a local date SHALL become an instant by one rule: if exactly one instant has that wall time it is that instant; if none has it (the clocks jump over it) it is the instant of the wall time plus the length of the gap, on the same local date; if two have it (the clocks repeat it) it is the first. The next slot SHALL be computed from the local calendar (the next local date that has a slot), never by adding 24 hours. A report SHALL NOT be skipped, and SHALL NOT fire twice, because of a clock change. A local date that does not exist in the zone has no slot.

#### Scenario: Daily 02:30 that does not exist

- **GIVEN** a daily report at 02:30 in `America/New_York`
- **WHEN** the slot of 2026-03-08 is computed (the clocks go from 02:00 to 03:00)
- **THEN** it is 2026-03-08 07:30:00 UTC (03:30 EDT), and the slots of 03-07 and 03-09 are 07:30 UTC on 03-07 (02:30 EST is 07:30 UTC) and 06:30 UTC on 03-09

#### Scenario: A time that happens twice

- **GIVEN** a daily report at 01:30 in `America/New_York`
- **WHEN** the slot of 2026-11-01 is computed (the clocks go from 02:00 EDT back to 01:00 EST)
- **THEN** it is 2026-11-01 05:30:00 UTC (the first 01:30, EDT), and only that one fires that day

#### Scenario: Kyiv

- **GIVEN** a daily report at 03:30 in `Europe/Kyiv`
- **WHEN** the slots of 2026-03-29 and 2026-10-25 are computed
- **THEN** they are 2026-03-29 01:30:00 UTC (04:30 EEST, the clocks went from 03:00 to 04:00) and 2026-10-25 00:30:00 UTC (the first 03:30, EEST, the clocks go back from 04:00 to 03:00)

#### Scenario: Weekly and monthly

- **GIVEN** a weekly report on Monday and Thursday at 08:30 in `Europe/Kyiv`, and a monthly one on `"last"` at 23:30 in `UTC`
- **WHEN** the slots after 2026-02-26 12:00 UTC are computed
- **THEN** the weekly ones are Monday 2026-03-02 and Thursday 2026-03-05 at 06:30 UTC (08:30 EET) and the monthly one is 2026-02-28 23:30 UTC

### Requirement: Missed runs

When a job's `next_run_at` is past by the time it is claimed: an alert SHALL run one check at once, count it as one check whatever the number of missed slots, and set `next_run_at` to the first slot after now; a report SHALL consider only its latest missed slot, SHALL run it once if it is at most `JOBS_MISFIRE_GRACE` minutes (default 360) late, and otherwise SHALL record a run with status `skipped` and reason `missed` (with the number of slots folded into it), send nothing, and set `next_run_at` to the first slot after now. Enabling a paused job or changing its schedule SHALL set `next_run_at` from the present moment, so pausing creates no misfire.

#### Scenario: Down over two alert slots

- **GIVEN** an alert every 5 minutes and every replica stopped for 22 minutes
- **WHEN** a replica starts
- **THEN** one check runs at once (one run record), the `for N` counter moves by one, and the next slot is the first one after now

#### Scenario: A late report

- **GIVEN** a daily report at 08:00 and a service that was down from 07:50 to 09:30 (grace 360)
- **WHEN** it starts
- **THEN** the report runs once at 09:30 and the next slot is tomorrow 08:00

#### Scenario: A report too late

- **GIVEN** a weekly report and a service that was down for 3 days across its slot
- **WHEN** it starts
- **THEN** a run with status `skipped` and reason `missed` is recorded, nothing is sent, and `paneloom_job_runs_total{kind="report",status="skipped"}` is incremented

### Requirement: Failed fires are retried, a bounded number of times

A fire whose failure is transient (`source_unreachable`, `query_timeout`, `budget_exceeded`, a busy run slot) SHALL be tried up to 3 times in all, 30 seconds and 2 minutes apart, inside the same slot; a failure that is not transient (`column_hidden`, `query_rejected`, `query_too_expensive`, a removed or changed widget, `not_numeric`, `truncated`) SHALL NOT be retried in the slot. A slot that ends in a failure SHALL be recorded as one run with status `error` and an error class, and SHALL count as one failed fire; a successful fire SHALL reset the count. A fire the alert's `onNoData: "ignore"` ignores is not a failed fire. A retry SHALL use the same slot (`scheduled_for`), so the run record is unique per job and slot.

#### Scenario: A source blip

- **GIVEN** a source that refuses the first attempt and answers the second
- **WHEN** the alert's slot fires
- **THEN** one run record exists with `attempts` 2 and status `ok`, and the failed fire count is 0

#### Scenario: A rejected query

- **GIVEN** an alert whose widget now reads a hidden column
- **WHEN** its slot fires
- **THEN** one attempt is made, the run is `error` with class `column_hidden`, and no value, SQL or column name is in the run's `outcome`

### Requirement: Limits on jobs

`JOBS_MAX` (default 100, 0 to 1000) SHALL bound the number of jobs (alerts and reports together, paused ones included); creating one over it SHALL be `409` `jobs_limit`; `0` SHALL refuse every creation. A fire SHALL run its queries through `executeWidget` with the actor `job:<id>`, so the per-source run slots, the source's hourly budget, the cost guard, the run deadline and `QUERY_MAX_ROWS` apply to it as to a person; a fire that finds the source's slots full or its budget spent SHALL be treated as a transient failure. A report fire SHALL stop starting new queries after 300 seconds and mark the rest `unavailable` (`timeout`). At most `SCHEDULER_CONCURRENCY` (1 to 16, default 2) fires SHALL run at once in one replica.

#### Scenario: The cap

- **GIVEN** `JOBS_MAX=2` and two jobs
- **WHEN** a third is created
- **THEN** the answer is `409` `jobs_limit` and nothing is stored

#### Scenario: A job shares the ceilings

- **GIVEN** `RUN_CONCURRENCY_SOURCE=1`, a person's run in flight on a source, and an alert due on that source
- **WHEN** the alert fires
- **THEN** the alert's attempt is a transient failure, is retried in 30 seconds, and takes no unit of the budget while refused

### Requirement: The scheduler stops with the service

On SIGTERM or SIGINT the scheduler SHALL stop claiming at once, let running fires and sends finish within `SHUTDOWN_TIMEOUT`, abort what is still running at the deadline (cancelling its source query), set `lease_until` to now for every lease it holds, and count its running fires in the in-flight count that decides when the process may exit. A fire that was aborted SHALL leave its slot due, so another replica works it.

#### Scenario: Graceful stop

- **GIVEN** a replica running one fire that ends in 2 seconds and `SHUTDOWN_TIMEOUT` 30
- **WHEN** it gets SIGTERM
- **THEN** it claims nothing new, the fire commits, the process exits 0, and no job of this replica has a live lease

#### Scenario: Forced stop

- **GIVEN** a fire that would run past `SHUTDOWN_TIMEOUT`
- **WHEN** the timeout is reached
- **THEN** the fire is aborted, its lease is released, nothing of it is committed, and another replica runs the slot
