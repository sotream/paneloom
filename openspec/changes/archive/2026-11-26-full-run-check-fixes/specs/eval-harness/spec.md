## ADDED Requirements

### Requirement: Result rows with extra columns

`result_values` SHALL accept `extraColumns` (boolean, default `false`), only together with `anyColumnOrder` `true`. With it, a result row SHALL match an expected row when the expected cells are found among the row's cells as a multiset, with numbers within `tolerance`; the cells left over are ignored. The number of rows, the multiset of rows and the BarChart `top` rule are unchanged. A case lint SHALL reject `extraColumns` without `anyColumnOrder`.

#### Scenario: An extra count column

- **GIVEN** the expected rows `[[1576, "Superior Bicycles", 4555897.5]]` with `anyColumnOrder` and `extraColumns`
- **WHEN** the result is `[[1576, "Superior Bicycles", 4555897.5, 51]]`, then `[[1576, "Superior Bicycles", 4555897]]`
- **THEN** the first passes and the second fails; without `extraColumns` both fail

#### Scenario: Rows still count

- **GIVEN** the same check
- **WHEN** the result has one more row than expected, or a row that misses an expected cell
- **THEN** it fails, as without `extraColumns`

#### Scenario: The lint

- **WHEN** a case has a `result_values` check with `extraColumns` and no `anyColumnOrder`
- **THEN** the case lint fails and names the case

### Requirement: uses_table leaves Filter widgets out

`uses_table` SHALL pass when the dashboard has at least one widget that is not a Filter and every such widget's query has `table` equal to the parameter. This replaces the `uses_table` row of the table of "Checks". Filter widgets SHALL NOT be judged by it.

#### Scenario: The answer of the billed run

- **GIVEN** a Filter on `customers` (`segment`) and a DataTable on `order_items` joined to `orders`, `customers`, `products` and `categories`, summing `line_total` by `customers.segment` and `categories.name` (Opus, `shop-segment-category-matrix`)
- **WHEN** `uses_table` `order_items` runs
- **THEN** it passes

#### Scenario: A data widget on another table, or only Filters

- **WHEN** a second data widget has base `orders`, or the dashboard holds only Filters
- **THEN** `uses_table` `order_items` fails

### Requirement: Cases after the full run of 25 November

The cases below SHALL change as listed, and each listed answer SHALL pass. For these cases, this replaces the rule that cases do not change and no check is loosened.

#### Scenario: The four cases

- **WHEN** the case files are read
- **THEN** they hold these changes:
  - `aw-top-vendors-by-spend`: the DataTable alternative of `result_values` (id, name, spend) gains `extraColumns`;
  - `shop-customer-order-totals`: both `result_values` alternatives gain `extraColumns`;
  - `shop-orders-by-city-ambiguous`: the question alternative's `options_among` is `billing`, `shipping`, `both`;
  - `ent-chat-add-tickets-by-priority`: alternative 1 of the `any_of` is only `added_groups_by` `priority` of `sup_tickets` (it loses `selection_includes` and `selection_chosen_includes`), and alternative 2 (the view `rpt_ticket_priority`) is unchanged. Reason: the selection guides a chat answer and does not restrict it (owner decision, 2026-11-25)

#### Scenario: The answers of the billed run pass

- **WHEN** these answers are judged, in execute mode where a result check needs it:
  - `aw-top-vendors-by-spend`: a DataTable on `purchaseorderheader` joined to `vendor`, measures `sum` of `subtotal` as `spend` and `count` of `purchaseorderid` as `order_count`, dimensions `vendor.businessentityid` and `vendor.name`, ordered by `spend` desc, limit 5;
  - `shop-customer-order-totals`: a DataTable on `orders` joined to `customers`, measures `sum` of `amount` and `count` of `id`, dimensions `customers.id` and `customers.name`, ordered by the sum desc, limit 1000;
  - `shop-orders-by-city-ambiguous`: the clarification "Orders have both a billing address and a shipping address, each with its own city. Which city should orders be grouped by?" with the options "Shipping address city", "Billing address city", "Both, side by side";
  - `ent-chat-add-tickets-by-priority`: a chat change that adds one BarChart on `sup_tickets`, `count` of `id` by `priority`, with a selection whose chosen tables are only `rpt_ticket_priority`
- **THEN** each case passes

#### Scenario: Wrong answers still fail

- **WHEN** a DataTable for `aw-top-vendors-by-spend` grouped by `vendor.name` only with an extra column, a clarification for `shop-orders-by-city-ambiguous` with the option "Country", and a chat change for `ent-chat-add-tickets-by-priority` grouped by `sup_tickets.status` are judged
- **THEN** each fails, and the committed `.wrong.json` answers of these cases fail as before
