## Context

What exists (grep on `main` at 408dc728):

- `nameFromFile` (`packages/frontend/src/source-name.ts`): the default Name of Upload CSV, separators to spaces and a capital first letter. The "Key: <key>" hint under Name exists (`nameHint`, `Sources.tsx:65`). So the CSV part of #526 is mostly done; this change routes it through the one rule.
- `humanField` (`packages/catalog/src/describe-query.ts:197`): `_` to spaces, capital first letter; used by the choice rows (`reading.ts`).
- `aliasName` (`packages/catalog/src/reading.ts:54`): the stored `DataTable` column label, else its own copy of `humanField`; used by Settings, the Alerts tab and the Alerts page.
- Keys a person still reads: the Query tab's Query details (`queryDetails`: "count of rows as row_count", "by month of date as month", "customers.region is EU"), the inspector's meta line (`periodText`), the line chart's series (`line-model.ts:103`, `name: m.alias`), the chart table headers (`chartColumnLabel`, the alias), the empty title's conditions (`emptyTitle`, `conditionLine`), the Source row when the source is not listed.
- Other `_`-to-space copies: `tableNoun`, `noCategory`, the data notes of `messages.ts`, `migrate.ts` `label` (writes stored labels when an old document is migrated), `suggestions.ts` (lower-case words for chat suggestions).
- A column has no label in the schema or the catalog. CSV upload keeps the header text as `label` in the analysis (`csv-loader`), but the dataset stores only `name` and `type`.

## Decisions

1. **Derive, do not store.** A readable name is made from the key when shown. No migration, no field in the store, no change to the catalog contract. A stored text (source name, title, column or filter label, assumption, chat text) is shown as written and never passed through the rule, so a name a person typed ("shop_orders") is never "corrected".
2. **Reuse `humanField` as the one rule**, not a new name: it is exported already and the choice rows use it. `aliasName` and `nameFromFile` call it. The rule adds what the existing copies lack and what real schemas need (AdventureWorks is PascalCase: `SalesOrderID`, `OrderDate`): a camel case split and six acronyms. No other case is changed, so "Q3 Sales Report" stays as typed, which `nameFromFile` already promises. Known ceiling: `eBay` becomes "E Bay"; a person can retitle.
3. **The acronym list is six words** (`id`, `url`, `ip`, `sku`, `uuid`, `api`): the ones that read wrong in lower case and are common column words. Not configurable.
4. **Copy for AI keeps the keys.** The designer puts Copy for AI with the SQL blocks. `queryDetails` and `describeQuery` stay byte for byte (their tests and `copy.ts` read them); the readable form is a second function, `readableQueryDetails`, over the same parts, so the two cannot list different things.
5. **Readable Query details wording.** The designer gave "Count of rows" and "Month of Date". The rest is the Engineer's proposal, checked by the designer in the built app after merge: `<Agg> of <field>` with "Count", "Distinct count", "Sum", "Average", "Smallest", "Largest"; a dimension `<Bucket> of <field>` or the field; a sort by `sortLabel` (already used by Settings); a joined field `<field> (<join>)`; operators and values as in `queryDetails`.
6. **The empty title** writes its fields with `inSentence(humanField(...))`: "where lead source is Web"; one-word keys read as today ("where stage is won"), so the existing scenarios hold.
7. **Left as specified**: `noCategory` ("(No <label>)", `category-labels`), the data notes (`data-notes`), `tableNoun`, `migrate.ts` (a migration's output must not change), `suggestions.ts`, the export headers and the "Looked at" line. Each has its own spec text; changing them is a separate decision (Open questions).
8. **Hidden columns**: nothing new is read. A name is made only from a key the screen already shows; a hidden column cannot be in a query (`hidden-columns-never-reach-the-model`), so it cannot reach Query details or a chart.

## Risks

- A test or tester file pins a key-form text on screen ("count of rows as", a chart header `lead_count`, `month`). The implementer lists each one changed in the pull request; the tester brings the black-box files.
- The canvas spec's old "Components" scenario names the table columns `month`, `lead_count`; that line chart is already replaced by `frontend-components` "Line chart is the design-system component" and its table by "One table mode for every chart", so the scenario is stale and not modified here.

## Open questions

1. Joined field wording: "Region (Customers)" in Query details and "region (customers)" in the empty title. Recommended: keep; the designer changes it after merge if she wants "Customers region".
2. Should the "Looked at 7 of 184 tables: orders, customers ..." line, the "(No <label>)" text, the data notes and the export headers use the rule too? Recommended: yes, as one small follow-up after the designer has seen this in the app (each has its own spec text and tests).
3. Keep the CSV header text as a stored column label (the analysis has it)? Recommended: no, not now; the rule gives "Order ID" from `order_id`, and a stored label is a contract change. Revisit with #528.
