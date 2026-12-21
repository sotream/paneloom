## MODIFIED Requirements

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
