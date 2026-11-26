## ADDED Requirements

### Requirement: Readable query details

`readableQueryDetails(widget)` of `@paneloom/catalog` (`reading.ts`) SHALL return a `QueryDetails` in words a person reads, built from the same parts as `queryDetails`, with no SQL alias and no key. The Query tab SHALL show its Period, Filters, Joins, Aggregation, Grouping and Sort rows from it. `queryDetails` and `describeQuery` SHALL keep their output. It SHALL NOT call a model or a database and SHALL NOT change its input.

#### Scenario: Count by month

- **WHEN** a widget's query has `count` with no field as `row_count` and the dimension `date` with the bucket `month` as `month`
- **THEN** Aggregation reads "Count of rows" and Grouping "Month of Date", and neither holds `as`, `row_count` or `by`

#### Scenario: Measures

- **WHEN** the measures are `sum` of `amount`, `avg` of `amount`, `min` and `max` of `amount`, `count` of `order_id` and `count_distinct` of `customer_id`
- **THEN** they read "Sum of Amount", "Average of Amount", "Smallest of Amount", "Largest of Amount", "Count of Order ID" and "Distinct count of Customer ID", joined by "; "

#### Scenario: A sum with a filter and a sort

- **WHEN** a `BarChart` has `sum` of `amount` as `total`, the dimension `lead_source`, the filter `lead_source` `neq` `Partner` and `orderBy` `total` `desc`
- **THEN** the rows read Aggregation "Sum of Amount", Grouping "Lead source", Filters "Lead source is not Partner" and Sort "Total, highest first"

#### Scenario: Conditions keep their words and values

- **WHEN** the filters are `stage` `in` `won`, `lost` and `region` of the join `customers` `is_null`
- **THEN** they read "Stage is one of won, lost" and "Region (Customers) is empty or has no match": the operator words of `queryDetails`, the values as stored

#### Scenario: Joins

- **WHEN** the query joins `customers` and `addresses` as `billing`, and groups by `city` of `billing`
- **THEN** Joins reads "Customers, Addresses (as Billing)" and Grouping "City (Billing)"

#### Scenario: A period

- **WHEN** the query has a `between` from 2026-01-01 to 2026-11-30 on `created_at`, bucketed by month
- **THEN** the Period row reads "Created at from 2026-01-01 to 2026-11-30" and Grouping "Month of Created at"

#### Scenario: The keyed details are unchanged

- **WHEN** `queryDetails` and `describeQuery` run on the existing fixtures
- **THEN** every existing expectation passes unchanged ("count of rows as row_count", "by month of created_at as month")

### Requirement: The inspector's meta line names the period in readable words

The meta line under the inspector's title (`<component> · <period>`) SHALL take its period from the same readable Period text as the Query tab, or "All time".

#### Scenario: The meta line

- **WHEN** the inspector opens for a bar chart whose period is a `between` from 2026-01-01 to 2026-11-30 on `created_at`
- **THEN** its meta line ends with "Created at from 2026-01-01 to 2026-11-30", not "created_at from"
