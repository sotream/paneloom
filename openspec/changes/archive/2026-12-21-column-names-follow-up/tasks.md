Spec first. The owner approves this change before any code. One commit, one pull request, squash merged.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run. Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- Do not touch `describeQuery`, `queryDetails` or "Copy for AI" output.

## 1. Suffixes (catalog)

- [x] 1.1 `packages/catalog/src/describe-query.ts` line 244: `CURRENCY_SIGNS` becomes `{ usd: "$", eur: "€", gbp: "£", uah: "UAH", pln: "PLN", chf: "CHF", cad: "CAD", aud: "AUD", jpy: "JPY" }`. Nothing else in `humanColumn` changes. Update the doc comment of `humanColumn` (line 246) to list the nine codes.
- [x] 1.2 Values to hold: `amount_pln` "Amount, PLN", `fee_chf` "Fee, CHF", `tax_cad` "Tax, CAD", `sales_aud` "Sales, AUD", `price_jpy` "Price, JPY", `mrr_PLN` "MRR, PLN", `priceJpy` "Price, JPY"; still plain: `pln` "Pln", `jpy_rate` "Jpy rate", `amount_try` "Amount try", `total_all` "Total all"; `humanField("amount_pln")` "Amount pln".

## 2. KPI in Query details (catalog, frontend)

- [x] 2.1 `packages/catalog/src/reading.ts` `measureLabel` (line 61): a `KpiCard` returns `undefined`; only the `DataTable` column `label` is a stored measure label. Update the doc comment of `measureLabel` (it names the KPI `title` today).
- [x] 2.2 `packages/frontend/src/canvas/data-notes.ts` line 15: the KPI special case is now redundant; the label is `labelOfField(widget, field) ?? humanColumn(field)` for every widget. Output is unchanged ("9 of 3,436 rows have no Amount").
- [x] 2.3 Do not touch `packages/frontend/src/canvas/alerts-tab.tsx` (it reads the KPI `title` itself) or `titleOf`.
- [x] 2.4 Table widget headers (`packages/frontend/src/canvas/data-widgets.ts` line 218) already pass the stored `label`: no code change. Do not add a rewrite of a stored label.

## 3. Checks

- [x] 3.1 `pnpm -r typecheck`
- [x] 3.2 `pnpm lint`
- [x] 3.3 `pnpm --filter @paneloom/catalog test`, `pnpm --filter @paneloom/frontend test`, and the other packages' tests that pin names (`grep -rn "Amount pln\|Sum of Leads\|rows have no Leads" packages/*/src packages/*/test`).
- [x] 3.4 Storybook layout check for `KpiCard` and the Query tab stories that show "Sum of …" (a KPI story with a title that differs from the column). Covered by the browser suite (T.5) instead of a Storybook pass; text-only change.

## 4. Optional: the model's table labels (only on the owner's go)

- [ ] 4.1 `packages/model/src/prompt.ts` line 171: one added sentence telling the model to write the label of a currency-suffixed column in the format ("MRR, $", not "MRR usd"). A prompt text change needs a full Haiku + Sonnet run (about 6 USD) and the owner's go; leave unchecked until then. Deferred: owner said not now (21 Dec 2026).

## Black-box tester tasks

Write from the specs only; do not read the implementation. Older tester tests that pin the old texts change to the new values of this change: grep `packages/*/test/tester-*` (and `packages/*/test/readable-names.test.ts`) for `Amount pln` and `Sum of Leads`. Known: `packages/catalog/test/tester-data-note-stacking.test.ts` lines 32–36 (`amount_pln` in the "not a suffix" list, for `humanColumn`; the `humanField` line may keep `amount_pln` "Amount pln"), line 60–62 ("a KPI titled 'Leads' over amount still reads 'Sum of Leads'" becomes "Sum of Amount"); `packages/backend/test/tester-data-note-stacking-ui.integration.test.ts` lines 254–256 (the same, in the browser); `packages/catalog/test/readable-names.test.ts` line 120 (the "not a suffix" table).

- [x] T.1 `humanColumn`: the five scenarios of `readable-names` "A currency suffix in a column name is the format" (nine codes, the codes as capitals, camel case, the not-a-suffix keys, `humanField` unchanged).
- [x] T.2 Query details: a `KpiCard` titled "Leads" over `amount` reads "Sum of Amount"; titled "Monthly revenue" over `mrr_pln` reads "Sum of MRR, PLN"; a `DataTable` column labelled "Amount, $" reads "Sum of Amount, $"; `queryDetails` and `describeQuery` output unchanged.
- [x] T.3 The KPI missing-values note still reads "9 of 3,436 rows have no Amount" (regression).
- [x] T.4 A `DataTable` header shows the stored label as written ("MRR, $"; "Monthly revenue"); a `LineChart` over `mrr_pln` shows "MRR, PLN" in the legend and the table view; View data keeps "MRR usd"-style raw names.
- [x] T.5 Browser, with `A11Y_BROWSER` set (these suites skip silently otherwise): Query details of a KPI titled "Leads" over `amount` reads "Sum of Amount".
