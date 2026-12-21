## MODIFIED Requirements

### Requirement: Aggregation names the measure by its label

In `readableQueryDetails`, a measure of a widget that stores a label for it (the `label` of the `DataTable` column that shows its alias, the `title` of a `KpiCard`) SHALL read "<Sum of|Average of|Smallest of|Largest of|Count of|Distinct count of> <label>", the label as written. Without a stored label it SHALL read as before, with the name of the field made by `humanColumn` (`readable-names`). `queryDetails` and `describeQuery` SHALL NOT change. (Only the missing-values note stopped using a KPI's title as the column's name; Query details keeps it.)

#### Scenario: A KPI with a title

- **WHEN** a `KpiCard` titled "MRR, $" has `sum` of `mrr_usd`
- **THEN** Aggregation reads "Sum of MRR, $"

#### Scenario: No stored label

- **WHEN** a `BarChart` has `sum` of `amount`
- **THEN** Aggregation reads "Sum of Amount" and `queryDetails` still reads "sum of amount as total"

#### Scenario: A line chart with no stored label

- **WHEN** a `LineChart` has `sum` of `mrr_usd`
- **THEN** Aggregation reads "Sum of MRR, $" (the `humanColumn` result; it read "Sum of MRR usd" with `humanField`)
