## MODIFIED Requirements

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

