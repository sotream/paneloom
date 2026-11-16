## ADDED Requirements

### Requirement: An id-like column rule that never touches hidden columns

`@paneloom/data` SHALL provide a pure `idLikeColumns` that, given a table and the hidden column names, returns the id-like columns in schema order: a column of type `text` or `number` whose lower-cased name is `id` or `uuid`, ends with `_id`, `_uuid`, `_no`, `_num` or `_number`, or is `ticket_`, `order_` or `invoice_` followed by `ref`, `code`, `no` or `id`. The bare names `order`, `ticket` and `invoice` SHALL NOT match. It SHALL never return a column that is listed as hidden (as `column`, `table.column` or `*.column`), that the default redaction pattern matches, or that the category-values denylist matches.

#### Scenario: Names

- **WHEN** the columns are `id`, `ticket_no`, `order_number`, `customer_id`, `identity`, `valid`, `created_at`, `invoice_code`, `order`, `ticket` and `invoice`
- **THEN** the result is `id`, `ticket_no`, `order_number`, `customer_id` and `invoice_code` (the last only if its type is text or number), and `identity`, `valid`, `created_at`, `order`, `ticket` and `invoice` are not in it

#### Scenario: Hidden

- **WHEN** `ticket_no` is hidden, or a column such as `token_id` matches the default redaction pattern
- **THEN** it is not returned
