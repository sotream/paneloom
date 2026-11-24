## 1. Where the check sits

`schemaAware` in `packages/catalog/src/validate.ts`. By the time it runs, joins are resolved and `byName` maps each reference name (base, join `as` or join `table`) to that table's visible columns. For each measure with a `field` and each dimension, take the table the reference reads (`of(ref)`) and the alias, lowercased. If the alias is not the lowercased field and some visible column's lowercased name equals it, add `alias_shadows_column` at `/query/<measures|dimensions>/<k>/alias` with `received` the alias. Only when `env.requireReason` is on. It is one loop next to the column checks, with no new option.

Case: aliases are lowercase by pattern (`ALIAS`). Column lookup in the validator is exact, so an exact compare would never fire on a mixed-case schema (MySQL `CustomerID` against the alias `customerid`). Both sides are lowercased for this rule only.

Message (cut at 300 like every message): `The alias "<alias>" is the name of another column of <table>, but this reads <table>.<field>. If you meant <alias>, use it as the field (with "table" for a joined table); else pick an alias that is no column of <table>, and use it in orderBy and the columns too.`

## 2. What it does not reject, and why

- **The alias equals its own field** (`amount` as `amount`): the honest name.
- **The alias equals a column of another table of the query** (`regions.market` as `region` when the base has a `region`): it can mislead, but the readable alias of a joined name often matches a key or a column on the other side (`customers.name` as `customer` next to `orders.customer_id` is not even equal). There is no committed answer of this kind, and the RCA case is the same-table kind. Left out to keep false refusals at zero (question 2).
- **Count of rows** (no `field`): it reads no column, so it has nothing to contradict.
- **Measures with a field are included**. `count(orders.id)` as `customer_id`, or `max(created_at)` as `updated_at`, names a number after a column it is not. The sweep found no committed measure that hits.
- **Hidden columns** are not in `schema`, so an alias equal to one passes, and the message never names one.
- **Stored documents, hand edits and the HTTP validation**: `requireReason` is off there. A dashboard that is already saved keeps loading, and a user may name a column as they like.
- **Filters and `orderBy`**: a filter's `field` names a column, not an alias, so it is not checked. `orderBy.by` and the DataTable `columns`, `sort` and `threshold` name aliases. The message says to rename them together, and if the repair forgets one, `unknown_alias` catches it on the next validation.
- **Charts**: the chart axis and legend labels come from the alias (`aliasName`), so a shadowing alias puts the wrong column name on the screen. That is why the rule applies to every component, `Filter` included.

## 3. Existing eval answers

A sweep was run while writing this change with the rule above (same table, case-insensitive, measures with a field and dimensions) over every query in `packages/evals/cases/*.json` and `packages/evals/scripted/*.json` (answers, `.alternatives.json`, `.wrong.json`), against `seedSchemas`. It found three hits, all in `.wrong.json` files:

| file | reference | alias | column it shadows |
| --- | --- | --- | --- |
| `erp-spend-by-supplier-country.wrong.json` | `suppliers.name` | `country` | `suppliers.country` |
| `infra-readings-per-cluster.wrong.json` | `metrics.host` | `cluster` | `metrics.cluster` |
| `shop-orders-by-city-ambiguous.wrong.json` | `addresses.country` | `city` | `addresses.city` |

No case answer or alternative is rejected. The three wrong answers must keep failing (`checkKnownAnswers`), and they do: now at validation, and after the repair turn, once the scripted responses run out. The "other table" variant (question 2) also hit nothing.

## 4. Replay

The raw answers of the run are not in the repository (`--debug-raw` output is not committed, README "Runs"). The replay is a scripted case built from the RCA. Its first response is the run-3 dashboard (`orders`, join `customers`, dimension `{"field":"id","alias":"customer_id"}`). Its second response is the `customers.id` answer. Expect attempt 1 to carry `alias_shadows_column`, the repair to validate and the case checks to pass. If the orchestrator still holds the run's `debug-raw.jsonl` locally, task 3.3 also replays it.

## 5. Open questions for the owner

1. Model output only (reuse `requireReason`) or everywhere? Recommendation: model output only, so stored dashboards and hand edits are not affected.
2. Also reject an alias that equals a column of another table of the query? Recommendation: no for now. Nothing hit it, and the false-refusal risk is higher. Add it if a measured answer shows it.
3. Include measures with a field, or only dimensions (the RCA case)? Recommendation: include them. Same harm, no hits in the sweep.
