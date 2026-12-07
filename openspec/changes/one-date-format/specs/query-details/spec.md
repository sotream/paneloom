## MODIFIED Requirements

### Requirement: Readable query details

`readableQueryDetails(widget)` of `@paneloom/catalog` (`reading.ts`) SHALL return a `QueryDetails` in words a person reads, built from the same parts as `queryDetails`, with no SQL alias and no key. The Query tab SHALL show its Period, Date column, Filters, Joins, Aggregation, Grouping and Sort rows from it. Every date it writes SHALL be written by `date-formats`: the Period as a range without the column ("1 Feb – 31 Mar 2026", "4 Dec 2026" for one day), the column as its own `dateColumn` ("Created at", `null` when there is no period), a date inside a Filters line as a day with the year ("Created at is at least 1 Feb 2026", "Created at between 1 Jan 2026 and 30 Nov 2026") and a timestamp value there as a day and a time in UTC without seconds ("Created at is at least 1 Feb 2026, 14:30"; `date-formats` "A raw timestamp"), and with no period `period` is `null` (the screens write "No date limit"). `readableQueryDetails` SHALL return `dateColumn` in addition to the keys of `queryDetails`; `queryDetails` and `describeQuery` SHALL NOT have it. `queryDetails` and `describeQuery` SHALL keep their output, ISO dates included: they feed "Copy for AI" and the model's text, which stay as a machine reads them. It SHALL NOT call a model or a database and SHALL NOT change its input.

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
- **THEN** the Period row reads "1 Jan – 30 Nov 2026", the Date column row "Created at" and Grouping "Month of Created at"

#### Scenario: The keyed details are unchanged

- **WHEN** `queryDetails` and `describeQuery` run on the existing fixtures
- **THEN** every existing expectation passes unchanged ("count of rows as row_count", "by month of created_at as month")

#### Scenario: A condition on a day

- **WHEN** the filters hold `created_at` `gte` `2026-02-01` that is not a period
- **THEN** Filters reads "Created at is at least 1 Feb 2026"

#### Scenario: No period

- **WHEN** the query has no period filter
- **THEN** `period` and `dateColumn` are `null`

### Requirement: The inspector's meta line names the period in readable words

The meta line under the inspector's title (`<component> · <period>`) SHALL take its period from the same readable Period text as the Query tab, without the column ("KPI card · 1 Feb – 31 Mar 2026"), or "No date limit".

#### Scenario: The meta line

- **WHEN** the inspector opens for a bar chart whose period is a `between` from 2026-01-01 to 2026-11-30 on `created_at`
- **THEN** its meta line ends with "1 Jan – 30 Nov 2026", not "Created at from 2026-01-01 to 2026-11-30"

#### Scenario: No period

- **WHEN** the inspector opens for a table with no period
- **THEN** its meta line ends with "No date limit", not "All time"
