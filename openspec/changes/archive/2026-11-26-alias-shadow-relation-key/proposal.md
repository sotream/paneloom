## Why

`alias-shadow-guard` rejects an alias that names another column of the table it reads. In the qwen3.8-27b run (case `shop-customer-order-totals`, run 1) the model answered `{"field":"id","alias":"customer_id"}` on `orders`. The rule fired, but its message ends with "else pick an alias that is no column of orders". The repair took that branch: it kept `field: "id"` and renamed the alias to `cust_id`. That passes the rule and is still wrong (one row per order, `any_of` failed again).

When the shadowed column is a foreign key, the message knows the right fix and should say only that.

## What Changes

- **MODIFIED** "An alias does not name another column of its table" (`dashboard-validation`). When the shadowed column is a relation key, the message is `This groups by orders.id. For the customer use "field": "customer_id", or "table": "customers", "field": "id".` and has no "else rename" branch. Otherwise the message is unchanged.
- No new issue code, no new option. Detection, location and `received` are unchanged.
- Tests, plus a scripted replay of the qwen answer rebuilt in a fixture. No billed run.

## Impact

- Specs: `dashboard-validation` (one MODIFIED requirement; archive after `alias-shadow-guard`).
- Code: `packages/catalog/src/validate.ts` (message only), its unit tests, `packages/model/test`, `packages/evals/test`. `docs/catalog.md` if it quotes the message. `CHANGELOG.md`.
- Unchanged: prompt texts and ids, `QuerySpec`, the compiler, stored dashboards, the HTTP API.
- The three `.wrong.json` answers all keep the old message (design 2).
