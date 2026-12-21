## Why

The designer answered the three questions left open on issue #1106 (https://github.com/sotream/paneloom/issues/1106#issuecomment-7916686724), the last of the thread, after `data-note-stacking` shipped with defaults:

1. Currency suffixes: five more codes, `pln`, `chf`, `cad`, `aud`, `jpy`, written as the code.
2. Query details on a KPI names the column ("Sum of Amount"), not the KPI title.
3. "MRR, $" applies everywhere a column is named on a dashboard, including the column headers of a table widget.

## What Changes

- `humanColumn` suffixes become `usd` "$", `eur` "€", `gbp` "£", `uah` "UAH", `pln` "PLN", `chf` "CHF", `cad` "CAD", `aud` "AUD", `jpy` "JPY". `amount_pln` is "Amount, PLN". The old "Not a suffix" scenario no longer lists `amount_pln`.
- A `KpiCard` stores no label for its measure: `measureLabel` ignores its `title`, so Query details reads "Sum of Amount" for a KPI titled "Leads" over `amount`. **This changes what #1122 and `data-note-stacking` left for Query details.** The `DataTable` column `label` still wins; a chart has none and already uses `humanColumn`.
- Decision 3 needed no new rule for the code that names columns, and one wording fix: the table widget's header is its column's stored `label` (a `DataTable` column must have one, 1 to 24 characters), so no key reaches a header and `humanColumn` has nothing to format there. This change adds the scenario, and corrects the old text "else `humanField(alias)`" of "Charts and their tables name columns" (code already uses `humanColumn`). The only way a table header can read "MRR usd" is a label the model wrote that way; see the open question in `design.md`.

## Not in this change

`humanField`, `nameFromFile`, source tables (View data), file names, joins and the SQL block keep their raw names, as decided. `describeQuery`, `queryDetails` and "Copy for AI" do not change. The missing-values note already names a KPI's column (`data-notes`); no change there.

## Impact

- Specs: `readable-names` (three requirements modified), `query-details` (one requirement modified).
- Code: `packages/catalog` (`describe-query.ts` `CURRENCY_SIGNS`, `reading.ts` `measureLabel`), `packages/frontend/src/canvas/data-notes.ts` (drop the KPI special case); tests in `catalog`, `frontend`, `backend`.
