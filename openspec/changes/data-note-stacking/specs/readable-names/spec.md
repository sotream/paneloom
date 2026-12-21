## ADDED Requirements

### Requirement: A currency suffix in a column name is the format

`humanColumn(key)` of `@paneloom/catalog` SHALL be `humanField(key)`, except that when the key has two or more words and its last word is, in any case, `usd`, `eur`, `gbp` or `uah`, that word is left out and written after ", " as the sign: "$", "€", "£", "UAH". Only the last word counts; `humanField` and its scenarios do not change.

#### Scenario: A currency suffix

- **WHEN** `humanColumn` is given `mrr_usd`, `price_eur`, `cost_gbp`, `revenue_uah` and `net_revenue_USD`
- **THEN** it returns "MRR, $", "Price, €", "Cost, £", "Revenue, UAH" and "Net revenue, $"

#### Scenario: Camel case and other separators

- **WHEN** `humanColumn` is given `mrrUsd`, `MRR-USD`, `amount.eur`
- **THEN** it returns "MRR, $", "MRR, $" and "Amount, €"

#### Scenario: Not a suffix

- **WHEN** `humanColumn` is given `usd`, `usd_rate`, `amount_pln`, `mrr_usd_2024` and `status`
- **THEN** it returns "Usd", "Usd rate", "Amount pln", "MRR usd 2024" and "Status": only the last word of a key of two or more words, and only the four codes, count

#### Scenario: Other keys keep `humanField`

- **WHEN** `humanField` is given `mrr_usd` and `nameFromFile("sales_usd.csv")` is made
- **THEN** they return "MRR usd" and "Sales usd"

### Requirement: Where a column is named

Every place that names a column of a source for a person SHALL use `humanColumn`: the `aliasName` fallback, Query details, the empty title, the missing-values note and suggestions made from column names. Tables, joins, sources, file names and buckets keep `humanField`. A stored label (`label`, `title`) SHALL win and be shown as written.

#### Scenario: A stored label wins

- **GIVEN** a `DataTable` column `{ field: "mrr_usd", label: "Monthly revenue" }`
- **WHEN** its header and the missing-values note name it
- **THEN** both read "Monthly revenue"
