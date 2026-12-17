## Context

Source: the designer's issue #1106, item 3 (https://github.com/sotream/paneloom/issues/1106), copied:

> **3. Raw table and column names in human text.**
> - The missing-values note reads "9 of 3,436 ariel product metrics have no mrr usd" (`missingNote` in `messages.ts` takes the table name and the raw column name).
> - Query details reads "Aggregation: Sum of Mrr usd".
> Expected: the widget's label for the measure ("MRR, $"), and "rows" when the table has no human name for its records: "9 of 3,436 rows have no MRR, $".

Today `missingNote` gets `tableNoun(table)` and the raw field; `readableNaming.measure` writes `humanField(field)`. `aliasName` falls back to `humanField(alias)`, which is a derived name, not a label.

## Decisions

- **The noun is always "rows".** Nothing in the specs or the code gives a table a human name for its records: `readable-names` derives names from keys only and never stores them, and `tableNoun` is the key with spaces. So the condition "the table has a human name" is never true today. If a record name is added later, it plugs in at one place (the noun argument of `missingNote`).
- **The label is a stored one.** The only labels a widget stores for a measure are the `label` of a `DataTable` column (`aliasName` already reads it) and, for a `KpiCard`, its `title`. A `LineChart` or `BarChart` stores none for its measure. A new function `measureLabel(widget, measure)` returns the stored label or `undefined`.
- **No label: the human name of the field.** When there is no stored label (a `LineChart` or `BarChart`, the designer's own case), the missing-values note uses `humanField(field)`, never the raw name or underscores as spaces, and Query details keeps "Sum of Amount" style text from the field, so every existing scenario holds.
- **Missing entries are matched by field.** `missing` entries have the raw `field`, not an alias; the label is that of the first measure of the query with that field.
- **Only what the issue names.** The non-positive and repeats notes still use the table noun and the field; see the open questions in the pull request.

## Consistency with snapshot-measures

`snapshot-measures` writes "Sum per day, last day of each <bucket>" for `sum_last` and says "Labels follow #1106". This change does not touch that line: the label only replaces the field in "<agg> of <label>". Whichever lands first, the other needs no edit.

## Acronyms

Owner decision (asked on #1122): `humanField` also writes `mrr`, `arr`, `kpi` and `roi` in capitals, alongside `id`, `url`, `ip`, `sku`, `uuid` and `api`, so `mrr_usd` reads "MRR usd", as the designer asked on #1105. This applies to every screen that names a column, not only the notes; a test that pins a name like "Mrr ..." may change. The list stays short and fixed.
