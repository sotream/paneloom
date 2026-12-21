## ADDED Requirements

### Requirement: A currency suffix in a column name is the format

`humanColumn(key)` of `@paneloom/catalog` SHALL name a column: it is `humanField(key)` (the rule above is unchanged and stays the only rule for every other key) with one more step. When the key has at least two words (after step 2 and the camel case split of `humanField`) and its last word is, in any case, `usd`, `eur`, `gbp` or `uah`, that word SHALL be left out of the name and written after a comma and a space as the currency's sign: `usd` "$", `eur` "€", `gbp` "£", `uah` "UAH" (the sign `formatValue` writes for it). Only the last word counts; a key that is only the code, or whose other words are empty, SHALL be named by `humanField`. Everywhere a column of a source is named for a person SHALL use `humanColumn` and not `humanField`: the fallback of `aliasName`, the field names of Query details and of the empty title (`sentenceField`), the label of the missing-values note, and the suggestions made from a column name. A table, a join, a source, a file name and a bucket SHALL keep `humanField`: `nameFromFile("sales_usd.csv")` is "Sales usd". A stored label (`label`, `title`) SHALL still win and SHALL be shown as written.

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

#### Scenario: A stored label wins

- **GIVEN** a `DataTable` column `{ field: "mrr_usd", label: "Monthly revenue" }`
- **WHEN** its header and the missing-values note name it
- **THEN** both read "Monthly revenue"
