## ADDED Requirements

### Requirement: A bucket that today has not left is partial

For `week`, `month`, `quarter` and `year` buckets, `partialBuckets.last` SHALL be true, whatever 'The run result can carry three data facts' says of the maximum date, when the last bucket holds today (UTC) or is after it, or ends after `until`. `until` SHALL be the latest date of the filtered rows that is not after today, absent when there is none. It applies to `LineChart` and `KpiCard`.

#### Scenario: Rows dated in the future

- **GIVEN** today is 27 Dec 2026, monthly data up to 2 Dec 2026 and three rows of 5 to 7 Jan 2027
- **WHEN** the chart runs
- **THEN** `partialBuckets` has `last: true`, `lastCount: 2` and `until: "2026-12-02"`

#### Scenario: The current month with no future rows

- **WHEN** today is 31 Dec 2026 and the data runs until 31 Dec 2026
- **THEN** December is partial

#### Scenario: A finished month

- **WHEN** today is 2 Jan 2027 and the data runs until 31 Dec 2026
- **THEN** December is not partial

### Requirement: The run result counts the trailing partial buckets

`partialBuckets` SHALL carry `lastCount`, the number of trailing result buckets that are partial, only when it is 2 or more; `last: true` without it means one. A trailing bucket is partial by the rule of 'A bucket that today has not left is partial'.

#### Scenario: One partial bucket

- **WHEN** only the last bucket is partial
- **THEN** `lastCount` is absent

### Requirement: Finding the latest date that is not after today

Only when the maximum date of the filtered rows is after today, the run extras SHALL send one more single-row aggregate, the maximum of the bucket's column with the added filter "not after today", beyond the limit of extra queries in 'The run result can carry two data-quality facts'. It follows the same time, budget, audit and failure rules as the other extra queries. When it fails, `until` is absent and the calendar rule still applies.

#### Scenario: No future date

- **WHEN** no date of the filtered rows is after today
- **THEN** no additional query is sent
