## ADDED Requirements

### Requirement: The run result counts what unasked filters left out

For a widget with `unasked` filters the run result SHALL carry `notCounted` `{ rows, total, from?, until? }`, only when `rows` is above 0. `total` is the rows that pass every other filter, the dashboard's filters and row rules included; `rows` is how many of them the unasked filters drop together. A cleaning filter is not among them (see `leftOut`). A marked filter that a dashboard filter replaced is not counted as unasked.

#### Scenario: One basis picked

- **GIVEN** 3,044 rows, 948 of them with VAT
- **WHEN** a sum with the unasked filter `vat_included` `eq` false is run
- **THEN** `notCounted` has `rows` 948 and `total` 3044

#### Scenario: With a filter the person asked for

- **WHEN** the same widget also has the asked filter `region` `eq` "North"
- **THEN** both numbers are of rows in North only

#### Scenario: Nothing left out

- **WHEN** every row passes the unasked filter
- **THEN** `notCounted` is absent

### Requirement: The dates of the rows that stay

`notCounted` SHALL carry `from` when the first day of the rows that stay is later than that of `total`, and `until` when their last day is earlier. The column is the widget's first date or timestamp column as in `unusual-rows` (for a KPI also one that another widget on the table reads), else the only such column of the table, else none. A hidden column is never read.

#### Scenario: The last months are gone

- **GIVEN** rows from 1 January to 31 December and VAT from 1 September
- **WHEN** only rows without VAT stay
- **THEN** `until` is 31 August and `from` is absent

#### Scenario: The same dates

- **WHEN** the rows that stay have the first and the last day of all
- **THEN** there is neither key

### Requirement: The cost of counting unasked filters

`notCounted` SHALL take at most two single-row aggregate queries, through the read-only adapter and under "The limits of the data-fact queries", beyond the limit of two extra aggregates. A widget with no `unasked` filter SHALL take none. A failed or skipped one leaves the fact out.

#### Scenario: No time left

- **WHEN** the main query used the run's timeout
- **THEN** the run succeeds without `notCounted`
