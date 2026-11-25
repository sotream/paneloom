## Why

Issue #526, from build review items 12 and 13 and decision F of 17 November: a person reads data keys (`ordered_at`, "count of rows as row_count", "by month of date as month") where a name would help. The designer's comment of 24 November on #526 settles it: a human name everywhere the person reads; the key only in SQL blocks and as a small hint under a field whose name was made from a key.

This is the UI half. It ships alone: no prompt, no model call, no eval. The model's wording (chat answers and widget text that the model writes) is the second slice, `readable-names-model`.

## What Changes

- **One rule** (`readable-names`, new): `humanField` of `@paneloom/catalog` (exists today, used by the choice rows) becomes the one rule: separators to spaces, camel case split, six acronyms in capitals (`id`, `url`, `ip`, `sku`, `uuid`, `api`), first letter capital, a name that is already a name left as it is. `nameFromFile` (Upload CSV) and `aliasName` call it instead of their own copies. `inSentence` for a name inside a sentence. Derived when shown, never stored.
- **Query details** (`query-details`, ADDED): `readableQueryDetails(widget)` gives the Query tab "Count of rows", "Month of Date", "Lead source is not Partner", "Total, highest first", "Region (Customers)": no alias, no key. The inspector's meta line takes the same period text. `queryDetails`, `describeQuery` and Copy for AI keep the keys, byte for byte.
- **Charts** (`frontend-components`, MODIFIED two requirements): the line chart's series and the table view headers of line and bar charts are readable names (the stored column label when there is one).
- **Empty title** (`widget-states`, MODIFIED): "No leads where lead source is Web", a joined field "region (customers)", never `customers.region`.
- **Upload CSV** (`source-screens`, MODIFIED): the default Name comes from the one rule; `OrderLines.csv` is "Order Lines", `api_logs.csv` "API logs". The "Key: ..." hint under Name stays.
- **Stored names stay as written**: a source name, titles, column and filter labels, assumptions and chat texts are never passed through the rule; a source the person cannot see shows `humanField(<key>)` in the Source row.

Not in this change: the View data page (Data overview) column labels, which wait for #528 (the designer checks that page against Figma first); the model's wording (`readable-names-model`); the CSV/Excel export headers, the "(No <label>)" text of `category-labels`, the data notes and the "Looked at N of M tables" line, which keep their specified wording (a follow-up change, design "Decided by the owner").

## Impact

- Specs: `readable-names` (new), `query-details`, `frontend-components`, `widget-states`, `source-screens`.
- Code: `packages/catalog/src/describe-query.ts` (`humanField`, `inSentence`, the empty title's conditions, one more naming of the parts), `packages/catalog/src/reading.ts` (`aliasName`, `readableQueryDetails`), `packages/catalog/src/index.ts`; `packages/frontend/src/source-name.ts`, `canvas/query-tab.tsx`, `canvas/period.ts`, `canvas/inspector.tsx`, `canvas/line-model.ts`, `canvas/data-widgets.ts`.
- Unchanged: the backend (`copy.ts` reads `queryDetails`), the model package, prompts and ids, the dashboard contract, the store.
