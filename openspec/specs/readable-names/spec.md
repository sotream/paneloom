# readable-names Specification

## Purpose
TBD - created by archiving change readable-names-ui. Update Purpose after archive.

## Requirements

### Requirement: One rule turns a key into a readable name

`humanField(key)` of `@paneloom/catalog` SHALL be the one rule that turns a key (a column, an alias, a table, a join name, a file name without its extension) into a name a person reads. In order: (1) a key with a space and none of `_`, `-`, `.` is returned as it is; (2) runs of `_`, `-`, `.` and white space become one space, ends trimmed, and an empty result returns the key; (3) camel case boundaries become spaces; (4) ten words are capitals; (5) the first character is upper-cased.

#### Scenario: Snake case and separators

- **WHEN** `humanField` is given `ordered_at`, `shop-orders`, `ariel_product_metrics`, `lead_source`, `row_count`, `orders.v2`, `data`
- **THEN** it returns "Ordered at", "Shop orders", "Ariel product metrics", "Lead source", "Row count", "Orders v2", "Data"

#### Scenario: Camel case

- **WHEN** it is given `OrderDate`, `SalesOrderID` and `HTTPStatus`
- **THEN** it returns "Order Date", "Sales Order ID" and "HTTP Status": a space goes between a lower-case letter and a capital, and before the last capital of a run of capitals that a lower-case letter follows; no other letter changes its case

#### Scenario: Acronyms

- **WHEN** it is given `customer_id`, `video_url`, `id`, `user_ids`
- **THEN** it returns "Customer ID", "Video URL", "ID", "User ids": only a whole word that is, in any case, one of `id`, `url`, `ip`, `sku`, `uuid`, `api`, `mrr`, `arr`, `kpi`, `roi` is written in capitals

#### Scenario: Business acronyms

- **WHEN** it is given `mrr_usd`, `arr`, `kpi_name` and `roi_pct`
- **THEN** it returns "MRR usd", "ARR", "KPI name" and "ROI pct"

#### Scenario: Digits

- **WHEN** it is given `q3_2024` and `address2`
- **THEN** it returns "Q3 2024" and "Address2": a digit is never split from a letter

#### Scenario: Names and edge cases

- **WHEN** it is given "Order date", "order date", "Q3-Sales Report", `__`, `продажі_2024` and ""
- **THEN** it returns "Order date", "order date", "Q3 Sales Report", `__`, "Продажі 2024" and ""

### Requirement: Readable names are derived, never stored

A readable name SHALL be made when it is shown, by `humanField`, with no model, no database and no list of names beyond the six words. Nothing SHALL be stored for it: no migration, no new field in a dashboard, a source, a run result or the catalog. `nameFromFile` and `aliasName` SHALL call `humanField` and have no rule of their own.

#### Scenario: No stored label

- **WHEN** a dashboard is saved and read back after this change
- **THEN** its document and its version are the same as before, with no new field

#### Scenario: One rule

- **WHEN** `nameFromFile("OrderLines.csv")` and `aliasName` of a `LineChart` for `lead_count` are made
- **THEN** they are `humanField("OrderLines")` ("Order Lines") and `humanField("lead_count")` ("Lead count")

### Requirement: A readable name inside a sentence

`inSentence(name)` of `@paneloom/catalog` SHALL write a readable name inside a sentence: a name whose first character is its only capital SHALL get a lower-case first letter; any other name SHALL stay as it is.

#### Scenario: In a sentence

- **WHEN** `inSentence(humanField(k))` is made for `lead_source`, `stage`, `customer_id` and `SalesOrderID`
- **THEN** it is "lead source", "stage", "Customer ID" and "Sales Order ID"

### Requirement: Where the key stays

A key SHALL be shown only in SQL (the SQL block of the Query tab, Copy SQL, the SQL in Copy for AI), in the rest of the Copy for AI text, which is for another AI tool and SHALL stay byte for byte as it is, and as the "Key: <key>" hint under Name in the Upload CSV and Connect forms. `describeQuery` and `queryDetails` SHALL keep their exact output. The View data page is not changed here: its column labels wait for issue #528.

#### Scenario: Copy for AI keeps the keys

- **WHEN** a widget with `count` as `row_count` by `created_at` with the bucket `month` as `month` is copied with "Copy for AI"
- **THEN** its lines read "- Aggregation: count of rows as row_count" and "- Grouping: by month of created_at as month", as before

#### Scenario: Copy SQL keeps the keys

- **WHEN** "Copy SQL" is pressed for the same widget
- **THEN** the text is the SQL as before, with `created_at` and the aliases

#### Scenario: The hint under Name

- **WHEN** the user picks `ariel_product_metrics.csv` in Upload CSV
- **THEN** Name is "Ariel product metrics" and the hint under it ends with "Key: ariel_product_metrics", as before

### Requirement: A name a person or the model wrote is shown as written

A name stored as text SHALL be shown as written and SHALL NOT pass through `humanField`: a source's `name` (prefilled, typed or renamed), a dashboard or widget title, a `DataTable` column or `Filter` `label`, assumptions, chat texts and history rows. A stored label for an alias SHALL win over the derived name, as in `aliasName` today.

#### Scenario: A source named with underscores

- **GIVEN** a source an admin named "shop_orders"
- **WHEN** its card, the Query tab's Source row and the chat panel show it
- **THEN** each shows "shop_orders"

#### Scenario: A table label wins

- **GIVEN** a `DataTable` with the column `{ field: "ordered_at", label: "Order date" }`
- **WHEN** the widget's sort by `ordered_at` descending is shown in Query details
- **THEN** it reads "Order date, descending", not "Ordered at, descending"

### Requirement: A source known only by its key

Where only a source's key is known (a widget whose `query.source` is not in the source list the person can see), the Query tab's Source row SHALL show `humanField(<key>)` instead of the key.

#### Scenario: A source the person cannot see

- **GIVEN** a widget whose `query.source` is `shop_orders` and a source list without it
- **WHEN** the Query tab is open
- **THEN** the Source row reads "Shop orders"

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

### Requirement: Hidden columns are not touched

Readable names SHALL be made only from keys a screen already shows. A hidden (redacted) column, a PERSONAL column and a column hidden by the default sensitive pattern SHALL stay out of every screen, text and prompt exactly as before.

#### Scenario: A hidden column

- **GIVEN** a source whose column `email` is hidden
- **WHEN** its widgets, Query details and charts are shown
- **THEN** neither `email` nor "Email" appears in them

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
