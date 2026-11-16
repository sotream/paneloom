# bar-chart-contract Specification

## Purpose
TBD - created by archiving change change-bar-chart-and-data-table-contract. Update Purpose after archive.

## Requirements

### Requirement: BarChart data rules

A `BarChart` SHALL have exactly one measure and exactly one dimension, and the dimension SHALL NOT have a time bucket. Its query `limit` SHALL be at most 50.

#### Scenario: Two measures

- **WHEN** a BarChart has two measures
- **THEN** validation fails and names the measures

#### Scenario: A time dimension

- **WHEN** a BarChart's dimension has a `bucket`
- **THEN** validation fails and says to use a LineChart

#### Scenario: Too many categories

- **WHEN** a BarChart's `limit` is 200
- **THEN** validation fails and names `/query/limit`

### Requirement: BarChart props

`BarChart` props SHALL be `title`, `yFormat`, `categoryOrder` (`value_desc` or `natural`, default `value_desc`), `summable` (boolean, default false) and `top` (an integer from 3 to 20). Any other prop, including `variant` and `showLegend`, SHALL be rejected. A dashboard SHALL be valid without any of them.

#### Scenario: Valid props

- **WHEN** a BarChart has `categoryOrder` `natural`, `summable` true and `top` 7
- **THEN** it validates

#### Scenario: A removed prop

- **WHEN** a BarChart has `variant` `stacked`
- **THEN** validation fails and names `/props/variant`

#### Scenario: `top` out of range

- **WHEN** `top` is 2 or 21
- **THEN** validation fails
