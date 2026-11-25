## 1. A relation key

`Relation` is `{ name, from, to }`: it names tables, not key columns. So a shadowed column is a relation key by this rule, in `schemaAware` next to the existing message:

- its lowercased name ends with `_id` and has a stem (`customer_id` gives `customer`), and
- the schema has a relation from the real table the reference reads (`realName`) to a table U whose lowercased name starts with the last word of the stem, minus a final `y` (`customers` for `customer`, `addresses` for `billing_address`, `categories` for `category`).

When several relations match (`billing_address_id`), U is the first by relation name; the wording does not depend on which. A column such as `CustomerID` (no `_id`), or one with no matching relation, is not a relation key and gets today's message. That is a known limit of the schema, not a decision.

## 2. Message

For a relation key: `This groups by <T>.<field>. For the <stem> use "field": "<column>", or "table": "<U>", "field": "id".` For a measure, "This reads" replaces "This groups by". `<column>` is the real name of the shadowed column, `<stem>` the stem with `_` as a space. The second branch is left out when U has no `id` column (compared lowercased). The whole message stays under `MAX_MESSAGE` (300); the existing cut applies. There is no singular helper in the repository, so the noun is the stem, not a derived singular of U.

Other messages are unchanged.

## 3. The three known-wrong answers

| file | shadowed column | relation key | message |
| --- | --- | --- | --- |
| `erp-spend-by-supplier-country.wrong.json` | `suppliers.country` | no | old |
| `infra-readings-per-cluster.wrong.json` | `metrics.cluster` | no | old |
| `shop-orders-by-city-ambiguous.wrong.json` | `addresses.city` | no | old |

The replay answer (`orders.id` as `customer_id`, relation `orders_customer_fk` to `customers`) gets the new message.

## 4. Replay

The qwen run is `shop-customer-order-totals`, run 1: attempt 1 was a DataTable on `orders` joined to `customers`, dimensions `{"field":"id","alias":"customer_id"}` and `customers.name` as `name`, measure `sum(amount)` as `total_orders`, `orderBy`, `columns` and `sort` on the aliases. The repair changed only the alias to `cust_id`. The test fixture rebuilds attempt 1 inline and a corrected second answer (`{"table":"customers","field":"id","alias":"customer_id"}`); it does not read the scratch file.

## 5. Decided by the owner (2026-11-25)

1. A relation key is found by the heuristic of design 1. Key columns on `Relation` are a later change, only if the heuristic misses in practice.
2. The noun of the message is the stem of the column, not a singular of the related table.
3. The `"table": U, "field": "id"` branch is offered only when U has an `id` column.
