## Why

The RCA of the full billed run of 25 November (`main` d80d42f4) found misses that are not model errors:

- **A validator false positive** (Sonnet `shop-headcount-per-manager`, 3/5). Every answer self-joined `employees` as `manager` and grouped by `{ "table": "manager", "field": "id", "alias": "manager_id" }` and the manager's name. That is right: the manager's id is the value of `employees.manager_id`. `alias_shadows_column` fires because the joined table also has a column `manager_id`. Its message even points the wrong way: "If you meant manager_id, use it as the field" would group by the manager's manager. Two runs failed because the issue only showed up on the repair. The first attempt had a structural issue (below), and no attempt was left.
- **A message that does not say where the key goes.** Sonnet now often writes `assumptions` inside `props`: in the first generate attempts, 30 of 390 (simple), 10 of 35 (erp and enterprise) and 33 of 50 (AdventureWorks); Haiku and Opus none. The validator says only `Unknown key "assumptions".`, and each such answer spends a repair.
- **Checks that are too strict** (Opus 4/5 and 3/5, Sonnet 4/5):
  - `aw-top-vendors-by-spend` and `shop-customer-order-totals`: right answers plus an unrequested `order_count` column fail `result_values`, which requires the exact number of cells.
  - `shop-segment-category-matrix`: a right DataTable plus a Filter widget on `customers.segment` fails `uses_table`, which demands every widget, the Filter too.
  - `shop-orders-by-city-ambiguous`: a good question with the option "Both, side by side" fails `options_among`.
  - `ent-chat-add-tickets-by-priority`: a right chart on `sup_tickets` fails because the model's own selection named only the view `rpt_ticket_priority`. `sup_tickets` was in the step-2 schema as a neighbour.

The owner approved all of these on 2026-11-25 and decided that the table selection guides a chat answer and does not restrict it.

## What Changes

- **`alias_shadows_column` exemption** (`dashboard-validation`, MODIFIED "An alias does not name another column of its table"): the `id` of a join, aliased `<join name>_id`, does not trigger it (`manager.id` as `manager_id`). Everything else is unchanged.
- **The message for `assumptions` in `props`** (`dashboard-validation`, ADDED): `Move "assumptions" out of "props": it is a key of the widget, beside "query" and "layout".` Code, path and order are unchanged. No spec pinned the old message; the table only pins code and path.
- **`result_values` `extraColumns`** (`eval-harness`, ADDED): with `anyColumnOrder`, a row may hold cells beyond the expected ones. It is set on `aw-top-vendors-by-spend` and `shop-customer-order-totals`.
- **`uses_table` leaves Filter widgets out** (`eval-harness`, ADDED).
- **Cases** (`eval-harness`, ADDED): `shop-orders-by-city-ambiguous` `options_among` gains `both`, and `ent-chat-add-tickets-by-priority` alternative 1 loses `selection_includes` and `selection_chosen_includes`.
- **Verification**: offline only, with the recorded answers rebuilt as fixtures in tests. No billed run.

## Impact

- Specs: `dashboard-validation`, `eval-harness`.
- Code: `packages/catalog/src/validate.ts` (exemption), `packages/catalog/src/issues.ts` (message), `packages/evals/src/checks.ts` (`extraColumns`, `uses_table`), four case files in `packages/evals/cases`; tests; `docs/catalog.md` (the message), `CHANGELOG.md`.
- Unchanged: prompt texts and ids, `QuerySpec`, the compiler, stored dashboards, the HTTP API, the issue codes.
- Order: archive after `alias-shadow-guard` and then `alias-shadow-relation-key`, because the MODIFIED requirement is the newest text, the one of `alias-shadow-relation-key`.
