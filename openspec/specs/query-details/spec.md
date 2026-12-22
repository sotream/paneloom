# query-details Specification

## Purpose
TBD - created by archiving change add-query-details-and-copy-for-ai. Update Purpose after archive.

## Requirements

### Requirement: Query details

`describeQuery` SHALL turn a widget's query into a list of plain lines without calling a model or a database: the aggregation of each measure ("sum of mrr as total"), the grouping of each dimension with its bucket ("by month"), each filter ("country is Germany", "month between 2026-01-01 and 2026-11-30"), the period when a date or bucket field is filtered, the sort ("highest total first"), and the limit ("first 10 rows"). It SHALL NOT invent a meaning for a field and SHALL NOT change its input.

#### Scenario: A grouped sum

- **WHEN** the query has the measure `sum` of `mrr`, the dimension `country` and `orderBy` the measure `desc`
- **THEN** the lines say the sum of mrr, grouped by country, highest first

#### Scenario: A period

- **WHEN** a filter is `between` on a date field
- **THEN** the details give the period from both bounds

#### Scenario: No filters

- **WHEN** the query has no filters
- **THEN** the details say nothing is filtered

#### Scenario: Every operator

- **WHEN** a query uses any filter operator the catalog allows
- **THEN** the line for that filter reads in plain words and never shows a raw operator token

### Requirement: Keyed query details

`queryDetails(query)` SHALL return `{ period, filters, aggregation, grouping, sort, limit }`: `period` the period line or `null`, `filters` the other condition lines (empty when none), `aggregation` the measure lines joined by `"; "`, `grouping`, `sort` and `limit` a line or `null`. `describeQuery` SHALL be built from it and SHALL keep its exact output. It SHALL NOT call a model or a database and SHALL NOT change its input.

#### Scenario: Same lines

- **WHEN** `describeQuery` runs on the existing fixtures
- **THEN** every existing expectation passes unchanged, and `queryDetails` returns the same lines split by key

#### Scenario: Nothing filtered

- **WHEN** the query has no filters
- **THEN** `filters` is `[]` and `period` is `null`

### Requirement: The Dashboard filter row

Query details SHALL keep showing the widget's own filters only. When the widget's last run result has `dashboardFilters.applied`, it SHALL show one more row "Dashboard filter" with the `text` of each applied filter, and SHALL NOT list skipped filters. The SQL shown SHALL be the SQL of that run.

#### Scenario: A filtered KPI

- **WHEN** a KPI was run with the plan filter "Pro" applied
- **THEN** Query details shows its own filters, a row "Dashboard filter: Plan is Pro", and the SQL with the condition

#### Scenario: No dashboard filter

- **WHEN** nothing was applied
- **THEN** there is no "Dashboard filter" row

### Requirement: Query details name the joins and the table of a field

This requirement extends "Query details" and "Keyed query details". `describeQuery` and `queryDetails` SHALL, for a query with `joins`, add a line (and a `joins` key of `QueryDetails`, `null` when there is none) that says what was joined, in plain words and in the order resolved: "joined: customers, products" (the names of the joins, `as` where given, written "customers (as billing)" when `as` differs from `table`), without a key column, a relation name or a join type. A field of a joined table SHALL be written `<name>.<field>` in every line that names a field (a measure, a dimension, a filter, the period, the sort by field of a result alias is unchanged): "by customers.region as region", "customers.region is EU". A field of the base table (no `table`, or the base table's own name) SHALL stay as written without a join: "sum of amount as revenue". A condition on a joined column SHALL say what a missing match does only for `is_null` and `is_not_null` ("customers.region is empty or has no match" and "customers.region is not empty"). Lines of a query with no join SHALL be identical to what they were. The period of a query SHALL be (a) a two-bound filter (`between`) on the same (table, field) as a time bucket, or (b) a `between` on the BASE table whose bounds read as dates. A field is keyed by its table, so a bucket on `orders.created_at` and a filter on `customers.created_at` are not one period, and a `between` on a joined table's field is the period only when that very field is bucketed; otherwise it is an ordinary filter line ("customers.created_at is between ...") and is not left out of `filters`. Nothing SHALL be invented, no model is called, and the input is not changed.

#### Scenario: A joined grouping

- **WHEN** the query joins `customers` and groups by `region` of `customers`, with `sum` of `amount`
- **THEN** the lines say "joined: customers", "sum of amount as revenue", "by customers.region as region"

#### Scenario: A renamed join

- **WHEN** a join is `{ table: "addresses", as: "billing", via: "..." }` and a dimension uses `city` of `billing`
- **THEN** the lines say "joined: addresses (as billing)" and "by billing.city as city", and no relation name appears

#### Scenario: A joined between is the period only when its field is bucketed

- **GIVEN** a bucket on `born` of `customers` and a `between` on `born` of `customers`, and (second query) a `between` on `born` of `customers` with no bucket
- **WHEN** the details are made
- **THEN** the first filter is the period; the second is not, and it is listed with the other filters as "customers.born ..."

#### Scenario: Same field name in two tables

- **GIVEN** a bucket on `created_at` of the base and a `between` filter on `created_at` of `customers`
- **WHEN** the details are made
- **THEN** the filter is not read as the period

#### Scenario: No join

- **WHEN** every query of the existing tests is described
- **THEN** the lines and `QueryDetails` equal what they were, with `joins` `null`

#### Scenario: Empty value

- **WHEN** the condition is `is_null` on a joined column
- **THEN** the line reads "customers.region is empty or has no match"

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

### Requirement: Aggregation names the measure by its label

In `readableQueryDetails`, a measure of a widget that stores a label for it (the `label` of the `DataTable` column that shows its alias) SHALL read "<Sum of|Average of|Smallest of|Largest of|Count of|Distinct count of> <label>", the label as written. A `KpiCard` stores no label for its measure: its `title` is free text and SHALL NOT name the column. Without a stored label (a `KpiCard`, a `LineChart`, a `BarChart`) it SHALL read with the name of the field made by `humanColumn` (`readable-names`). `queryDetails` and `describeQuery` SHALL NOT change. (Before this change the sentence also named the `title` of a `KpiCard`: "Sum of Leads" for a KPI titled "Leads" over `amount`.)

#### Scenario: A KPI with a title

- **WHEN** a `KpiCard` titled "Leads" has `sum` of `amount` (a title that does not name the column)
- **THEN** Aggregation reads "Sum of Amount", not "Sum of Leads"

#### Scenario: A KPI over a currency column

- **WHEN** a `KpiCard` titled "Monthly revenue" has `sum` of `mrr_pln`
- **THEN** Aggregation reads "Sum of MRR, PLN"

#### Scenario: A table column with a label

- **WHEN** a `DataTable` column `{ field: "total", label: "Amount, $" }` shows `sum` of `amount` as `total`
- **THEN** Aggregation reads "Sum of Amount, $"

#### Scenario: No stored label

- **WHEN** a `BarChart` has `sum` of `amount`
- **THEN** Aggregation reads "Sum of Amount" and `queryDetails` still reads "sum of amount as total"

#### Scenario: A line chart with no stored label

- **WHEN** a `LineChart` has `sum` of `mrr_usd`
- **THEN** Aggregation reads "Sum of MRR, $"

### Requirement: Query details name the two steps

For `sum_last`, Aggregation SHALL read "Sum per day, last day of each <bucket>" ("last day of the period" with no bucket), and `queryDetails` "sum of <field> per day, last day of each <bucket> as <alias>". Labels follow #1106.

#### Scenario: By month

- **WHEN** a query has `sum_last` of `mrr_usd` and the dimension `date` by `month`
- **THEN** Aggregation reads "Sum per day, last day of each month"

#### Scenario: No bucket

- **WHEN** the query has `sum_last` and no time dimension
- **THEN** Aggregation reads "Sum per day, last day of the period"

#### Scenario: A flow

- **WHEN** the measure is `sum`
- **THEN** Aggregation reads "Sum of <label>" as before
