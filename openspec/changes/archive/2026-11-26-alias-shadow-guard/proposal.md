## Why

In the `join-depth-and-names` measurement (`docs/eval-runs/join-depth-and-names/README.md`), Haiku answered `shop-top-customers-table` once with the dimension `{"field":"id","alias":"customer_id"}` on the base table `orders`, joined to `customers`. The query grouped by `orders.id`, while the alias read like `orders.customer_id`. Every other check passed and the result looked plausible. Only `any_of` on the values caught it. The prompt was amended (#657: a joined table's id carries `"table"`), and run2 is 5/5, but nothing in the validator stops the same answer coming back on another prompt, model or case.

The committed known-wrong answers already show the same pattern three times: `erp-spend-by-supplier-country.wrong.json` (`suppliers.name` as `country`), `infra-readings-per-cluster.wrong.json` (`metrics.host` as `cluster`) and `shop-orders-by-city-ambiguous.wrong.json` (`addresses.country` as `city`). In each one, the alias is the name of another column of the table that the reference reads.

## What Changes

- **A new issue code, `alias_shadows_column`** (`dashboard-validation`, ADDED "An alias does not name another column of its table"). It applies to model output only, with `schema` and `requireReason` on, the same switch as `missing_assumptions`. A measure with a `field`, or a dimension, fails when its alias, compared case-insensitively, differs from its own field and equals another visible column of the table the reference reads (the base table, or the real table of its join). The issue sits at the alias. `received` is the alias. The message names the column that was read and the column the alias suggests, and says how to fix it. The existing repair turn (and `GENERATE_ATTEMPTS`) passes the message to the model unchanged.
- Narrow on purpose. An alias that equals its own field is fine. So is an alias that equals a column of a *different* table of the query, a count of rows (no field), a hidden column, a stored dashboard, a hand edit and the HTTP validation of a saved document (design 2).
- **Tests and replay**: unit tests in `packages/catalog`. A scripted replay of the run-3 answer, rebuilt from the RCA because the raw answers (`debug-raw.jsonl`) were not committed. A sweep that checks every committed scripted answer and alternative still validates, and that the three `.wrong.json` answers above now fail with `alias_shadows_column`. No billed run.

## Impact

- Specs: `dashboard-validation` (one ADDED requirement).
- Code: `packages/catalog/src/issues.ts` (`issueCodes`), `packages/catalog/src/validate.ts` (`schemaAware`, behind `requireReason`). The tests that pin the list of issue codes. `docs/catalog.md` (the issue codes). `CHANGELOG.md`.
- Unchanged: the prompt texts and their ids (no hash moves), `QuerySpec`, the compiler, the eval cases and their checks, stored dashboards, the HTTP API.
- Existing eval answers: the sweep found no committed case, scripted answer or alternative that the rule rejects. Only the three `.wrong.json` answers above are hit, and they must fail anyway (design 3).
