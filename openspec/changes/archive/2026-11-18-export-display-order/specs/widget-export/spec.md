## MODIFIED Requirements

### Requirement: What is exported

The file SHALL hold the result of the widget's own query, with the dashboard filters applied exactly as a run applies them (the same `applyFilters`, the same date-range rule), **in the order the widget displays its rows**, with the widget's `limit` and the server's `QUERY_MAX_ROWS`; the cap SHALL NOT be lifted. The display order is: for a BarChart with `categoryOrder` `value_desc` (the default), the measure largest first; for `natural`, the natural order of the category, in the direction of an `orderBy` on the category (ascending without one), and the query's order when the `orderBy` is on the measure; for every other widget, the query's order (`orderBy`). Rows that compare equal keep the query's order, and a value that is not a number sorts last. The SQL of the run SHALL NOT change; the rows are ordered after the run. The export SHALL run the one query and no extra aggregates (no comparison, missing-value, repeats or non-positive query). Columns, values, headers and exclusions are as `widget-data-export` first stated them: a sort a person chose in a table and a chart's folding into "Other" SHALL NOT affect the file.

#### Scenario: Leads by stage

- **GIVEN** a BarChart "Leads by stage" with `categoryOrder` `value_desc` over rows returned as lost 5, qualified 9, won 9, new 2
- **WHEN** it is exported as CSV
- **THEN** the data rows are qualified, won, lost, new (value descending, the tie in the query's order)

#### Scenario: A widget with an orderBy keeps it

- **GIVEN** a BarChart with `categoryOrder` `natural` and `orderBy` `stage` `desc`, and a DataTable with `orderBy` `amount` `asc`
- **WHEN** each is exported
- **THEN** the chart's rows are in descending natural order of the stage and the table's rows are in the query's order

#### Scenario: Ties are stable

- **WHEN** two rows have equal values
- **THEN** they appear in the order the query returned them

### Requirement: The export route

The route, its checks and their order are as `widget-data-export` stated them, with one correction: a body with a filter that is not a Filter widget's id, or any other bad filter body, SHALL be `400` `invalid_filters`, the code `POST .../run` answers; `invalid_request` stays for a missing or other `format`.

#### Scenario: Bad filters

- **WHEN** the body has a filter whose `filterId` is not a Filter widget of the dashboard
- **THEN** the answer is `400` `invalid_filters`, the same as the run, and no slot, budget unit or audit row is used
