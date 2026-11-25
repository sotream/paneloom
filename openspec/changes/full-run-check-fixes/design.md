## Context

Root causes are from `--debug-raw` of the full run of 25 November. The recorded answers are kept only in the orchestrator's scratch directory, so the tests rebuild them as fixtures. The fixtures are the exact JSON in the scenarios of this change.

## Decisions

1. **The narrowest exemption.** A self-join is the only place where the joined table holds the key column that leads to it. So the alias `<join name>_id` on that join's `id` names exactly the value the base's key holds. The rule skips this case only when `table` names a join (its `as`, else its table) and `field` is `id` (lowercased), and the alias is the join name plus `_id`. `orders.id` as `customer_id` (the original bug, no `table`) still fails. So does `manager.id` as `department_id`, or `manager.name` as `manager_id`.
2. **The props message names the place, not the rule.** "Move … out of "props": it is a key of the widget" tells the repair exactly where to put it. Only the key `assumptions` directly under a widget's `props` gets it; every other `unknown_key` keeps `Unknown key "<k>".`. The prompt is not touched. Whether the readable-names line causes the habit is a question for the next prompt change.
3. **`extraColumns` only with `anyColumnOrder`.** Extra cells are only safe when the expected cells are matched as a multiset; by position an extra column would shift them. A check with `extraColumns` and without `anyColumnOrder` fails the case lint, so a case cannot pass by accident. Row count and row matching are unchanged: an extra measure that changes the rows (a different grouping) still fails.
4. **`uses_table` judges the data widgets.** A Filter has no measure and its query only lists the values of a column. "Every widget except a Filter" is already the rule of the prompt for assumptions. A dashboard of Filters only fails as before ("at least one widget" becomes "at least one widget that is not a Filter").
5. **Selection guides a chat answer** (owner decision, 2026-11-25). An answer is judged by what it shows, not by which tables the model named in step one. `ent-chat-add-tickets-by-priority` alternative 1 keeps only `added_groups_by` `priority` of `sup_tickets`. Alternative 2 (the view) stays as it is. The selection checks of other cases are untouched.

## Verification

- Offline: unit tests in `packages/catalog` and `packages/evals` with the fixtures of the scenarios, and the sweep of committed scripted answers. The three `.wrong.json` answers of `alias-shadow-guard` must still fail.
- No billed run. The next full run checks the effect.

## Risks

- `extraColumns` could let an answer pass that adds a misleading column. Only the two cases get it, and their expected cells stay exact.
- A Filter on an unrelated column no longer fails `uses_table`. `has_filter_widget_on` and `no_filter_widget_on` still judge Filters where a case cares.
