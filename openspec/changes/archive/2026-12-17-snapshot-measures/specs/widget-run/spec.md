## ADDED Requirements

### Requirement: A KpiCard run reports a partial last bucket

The run extras SHALL report `partialBuckets` for a KpiCard with a week, month, quarter or year bucket, from the data's own bounds, as for a LineChart, with no new query.

#### Scenario: Partial month

- **WHEN** a KPI by month runs on data until 16 Nov
- **THEN** `partialBuckets.last` is true with `until` 2026-11-16

#### Scenario: Day bucket

- **WHEN** the bucket is day or hour
- **THEN** nothing is partial
