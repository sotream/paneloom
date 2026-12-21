## MODIFIED Requirements

### Requirement: A currency suffix in a column name is the format

`humanColumn(key)` of `@paneloom/catalog` SHALL be `humanField(key)`, except that when the key has two or more words and its last word is, in any case, `usd`, `eur`, `gbp`, `uah`, `pln`, `chf`, `cad`, `aud` or `jpy`, that word is left out and written after ", " as the sign: "$", "€", "£", and for the others the code in capitals: "UAH", "PLN", "CHF", "CAD", "AUD", "JPY". Only `usd`, `eur` and `gbp` get a symbol. Only the last word counts; `humanField` and its scenarios do not change.

#### Scenario: A currency suffix

- **WHEN** `humanColumn` is given `mrr_usd`, `price_eur`, `cost_gbp`, `revenue_uah` and `net_revenue_USD`
- **THEN** it returns "MRR, $", "Price, €", "Cost, £", "Revenue, UAH" and "Net revenue, $"

#### Scenario: A currency suffix shown as the code

- **WHEN** `humanColumn` is given `amount_pln`, `fee_chf`, `tax_cad`, `sales_aud`, `price_jpy` and `mrr_PLN`
- **THEN** it returns "Amount, PLN", "Fee, CHF", "Tax, CAD", "Sales, AUD", "Price, JPY" and "MRR, PLN"

#### Scenario: Camel case and other separators

- **WHEN** `humanColumn` is given `mrrUsd`, `MRR-USD`, `amount.eur`, `priceJpy`
- **THEN** it returns "MRR, $", "MRR, $", "Amount, €" and "Price, JPY"

#### Scenario: Not a suffix

- **WHEN** `humanColumn` is given `usd`, `pln`, `usd_rate`, `jpy_rate`, `amount_try`, `total_all`, `mrr_usd_2024` and `status`
- **THEN** it returns "Usd", "Pln", "Usd rate", "Jpy rate", "Amount try", "Total all", "MRR usd 2024" and "Status": only the last word of a key of two or more words, and only the nine codes, count (`amount_pln` is no longer in this list: it is "Amount, PLN")

#### Scenario: Other keys keep `humanField`

- **WHEN** `humanField` is given `mrr_usd` and `amount_pln`, and `nameFromFile("sales_usd.csv")` is made
- **THEN** they return "MRR usd", "Amount pln" and "Sales usd"

### Requirement: Where a column is named

Every place that names a column of a source for a person on a dashboard SHALL use `humanColumn`: the `aliasName` fallback, Query details, the empty title, the missing-values note, the series and headers of a chart and suggestions made from column names. Source tables (View data), joins, sources, file names, buckets and the SQL block keep `humanField` or the key. A stored label (`label`, `title`) SHALL win and be shown as written. The header of a column of a `DataTable` widget is its stored `label` (a column always has one), shown as written; no `humanField` result SHALL be a table widget's header.

#### Scenario: A stored label wins

- **GIVEN** a `DataTable` column `{ field: "mrr_usd", label: "Monthly revenue" }`
- **WHEN** its header and the missing-values note name it
- **THEN** both read "Monthly revenue"

#### Scenario: A table header with a formatted label

- **GIVEN** a `DataTable` column `{ field: "mrr_usd", label: "MRR, $" }` and a `LineChart` over the same source with `sum` of `mrr_usd` and no stored label
- **WHEN** the table's header and the chart's series name are shown on one dashboard
- **THEN** both read "MRR, $", and the table header is never "MRR usd"

#### Scenario: A source table keeps the raw name

- **WHEN** View data shows the column `mrr_usd`, or a joined table `sales_usd` is named
- **THEN** they read as `humanField` or the key does ("MRR usd", "Sales usd"), with no comma

### Requirement: Charts and their tables name columns in readable words

The series of a `LineChart` (legend, end labels, tooltip, hidden table) and the headers of the table view of a `LineChart` and a `BarChart` SHALL be `aliasName(widget, alias)`: the column's stored `label` where one exists, else `humanColumn(alias)` ("mrr_usd" is "MRR, $"; it read "MRR usd" with `humanField`). A week bucket's header SHALL stay "Week of". Cells, rows, order, the export and every copied text SHALL NOT change.

#### Scenario: A line chart

- **WHEN** a line chart has the measures `lead_count` and `won_count` by `month`
- **THEN** the end labels or the legend read "Lead count" and "Won count", and "Show as table" has the columns "Month", "Lead count" and "Won count"

#### Scenario: A currency column

- **WHEN** a line chart has the measure `mrr_pln` by `month`
- **THEN** the legend reads "MRR, PLN" and "Show as table" has the columns "Month" and "MRR, PLN"

#### Scenario: A week

- **WHEN** the dimension has the bucket `week`
- **THEN** its header is "Week of"
