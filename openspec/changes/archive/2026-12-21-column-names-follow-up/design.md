## Context

Source: the designer's comment on issue #1106 of 2026-12-21, https://github.com/sotream/paneloom/issues/1106#issuecomment-7916686724, copied:

**1. Currency suffixes**
- **Decision:** add `pln`, `chf`, `cad`, `aud`, `jpy` to the four. These five render as the code ("MRR, PLN"), like UAH; only `usd`, `eur`, `gbp` get a symbol.
- **Why:** as the last word of a column name they do not clash with ordinary words. A symbol for ¥ or C$/A$ would be ambiguous; a code is not.
- **Rejected:** short codes that are ordinary words (`try`, `all`); a per-workspace list (too heavy for the MVP).

**2. Query details on a KPI**
- **Decision:** name the column ("Sum of Amount"), as the missing-values note does. The KPI title stays in the widget heading. Charts and tables keep the widget's label.
- **Why:** Query details is where a number is traced to its query. A KPI title is free text: a KPI titled "Leads" that sums `amount` would read "Sum of Leads", which is wrong about the data. Same reason as the note.
- **Rejected:** the KPI title (contradicts the decision on the note).

**3. Where "MRR, $" applies**
- **Decision:** the default stands: everywhere a column is named. Please read "tables keep Sales usd" as source tables (View data), file names, joins and the SQL block only. Column headers of a table widget use the formatted name, like chart series.
- **Why:** one column, one name on a dashboard; raw names stay where the person is looking at the source itself.
- **Rejected:** formatting only in the note (the same column would have two names on one dashboard).

## Findings in the code

1. **Suffixes.** `CURRENCY_SIGNS` in `packages/catalog/src/describe-query.ts` is the one list; five entries are added. The old "Not a suffix" scenario of `readable-names` and its pins (`packages/catalog/test/readable-names.test.ts` line 120, `tester-data-note-stacking.test.ts` lines 32–36) list `amount_pln` as "Amount pln"; they move to a key that is still not a suffix (the spec uses `usd`, `pln`, `usd_rate`, `jpy_rate`, `amount_try`, `total_all`, `mrr_usd_2024`, `status`) and `amount_pln` joins the suffix scenario.
2. **KPI in Query details.** `measureLabel` (`packages/catalog/src/reading.ts`) returns a `KpiCard`'s `title` as the measure's label, and `readableQueryDetails` builds "Sum of <label>" from it. Real change: a `KpiCard` has no stored measure label. `labelOfField` then yields `undefined` for a KPI, so the KPI special case in `data-notes.ts` becomes redundant. `alerts-tab.tsx` reads the title itself and is not touched.
3. **Table widget headers.** `packages/frontend/src/canvas/data-widgets.ts` line 218 passes each column's stored `label` as the header; `label` is required (`data-table-contract`, 1 to 24 characters) and there is no fallback to a key. So **the rule is already true**: no `humanField` reaches a table widget header, and a stored label wins as written, as it does for chart series (`aliasName`: label, else `humanColumn`). What remains is what the model writes into `label`. `packages/model/src/prompt.ts` line 171 asks for "plain words", not for the currency format. The spec records the scenario only; it does not make the product rewrite a stored label.
4. **A stale sentence.** `readable-names` "Charts and their tables name columns" says "else `humanField(alias)`", but `aliasName` has used `humanColumn` since `data-note-stacking`. It is corrected here.

## Open question (not decided here)

Should the model be told to write the `label` of a currency-suffixed column as the format ("MRR, $", never "MRR usd")? That is one sentence in `prompt.ts`; a prompt text change needs the owner's go and a full Haiku + Sonnet run (about 6 USD). The tasks keep it as an optional group, to be done only on that go.
