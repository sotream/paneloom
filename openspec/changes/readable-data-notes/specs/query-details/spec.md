## ADDED Requirements

### Requirement: Aggregation names the measure by its label

In `readableQueryDetails`, a measure of a widget that stores a label for it (the `label` of the `DataTable` column that shows its alias, the `title` of a `KpiCard`) SHALL read "<Sum of|Average of|Smallest of|Largest of|Count of|Distinct count of> <label>", the label as written. Without a stored label it SHALL read as before, with the human name of the field (`humanField`). `queryDetails` and `describeQuery` SHALL NOT change.

#### Scenario: A KPI with a title

- **WHEN** a `KpiCard` titled "MRR, $" has `sum` of `mrr_usd`
- **THEN** Aggregation reads "Sum of MRR, $", not "Sum of MRR usd"

#### Scenario: No stored label

- **WHEN** a `BarChart` has `sum` of `amount`
- **THEN** Aggregation reads "Sum of Amount" and `queryDetails` still reads "sum of amount as total"

#### Scenario: A line chart with no stored label

- **WHEN** a `LineChart` has `sum` of `mrr_usd`
- **THEN** Aggregation reads "Sum of MRR usd" (the `humanField` result)
