## ADDED Requirements

### Requirement: Snapshot and flow cases

The harness SHALL have a seed `saas-daily` (one row per day, region, plan and channel; levels `mrr_usd` and `paying_accounts`, flows `signups` and `revenue_booked`, a partial last month) and 12 cases with four checks: `agg_is` (`alias`, `agg`, `dateField`), `no_last_day_line`, `snapshot_choice_line`, `result_series` (execute mode). `snapshot_choice_line` passes when the assumptions of one widget name the last day and what the measure was summed over, in one line or two.

#### Scenario: Snapshot and flow

- **WHEN** the cases run with the scripted provider
- **THEN** "MRR by month", "paying accounts now", "month-end balance by region" pass `agg_is` `sum_last` and `snapshot_choice_line`; "signups by month", "revenue booked by quarter", "orders per month" pass `agg_is` `sum` or `count` and `no_last_day_line`

#### Scenario: Execute-mode truth

- **WHEN** "MRR by month" runs in execute mode
- **THEN** `result_series` equals the sum over regions, plans and channels on the last day of each month

#### Scenario: Not billed

- **WHEN** an implementer runs the offline tests
- **THEN** only the scripted provider is called; the billed run is `tasks.md` group 5
