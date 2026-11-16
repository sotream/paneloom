## ADDED Requirements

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
