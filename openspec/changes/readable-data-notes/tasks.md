Spec first. The owner approves this change before any code. One commit, one pull request, squash merged.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run. Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- Do not touch the `sum_last` line of `snapshot-measures` ("Sum per day, last day of each <bucket>"); if that change is already merged, keep its branch of `readableNaming.measure` as it is.

## 1. Catalog

- [ ] 1.1 `packages/catalog/src/reading.ts`: add and export `measureLabel(w: Pick<Widget, "component" | "props" | "query">, m: { field?: string; alias: string }): string | undefined`. For a `KpiCard` return `props.title`; for a `DataTable` return the `label` of the column whose `field` is `m.alias` (reuse `columnsOf`); else `undefined`. Add a second helper `labelOfField(w, field: string): string | undefined` that finds the first measure of `w.query.measures` with `field` and returns `measureLabel` of it. Export both in `packages/catalog/src/index.ts` (line 28).
- [ ] 1.2 `packages/catalog/src/describe-query.ts`, `readableNaming` (line 65): give it an optional third parameter `label?: (m: Measure) => string | undefined`. In `measure`, when `label?.(m)` is a string use `${verb} of ${label}` where `verb` is the existing word (`"Count"` for `count`, `READABLE_AGG[m.agg]` otherwise, and the existing "Count of rows" for a `count` with no field stays first); otherwise the current text. Do not change `queryDetails`, `describeQuery`, or the `sum_last` branch.
- [ ] 1.3 `reading.ts`, `readableQueryDetails` (line 68): pass `(m) => measureLabel(w, m)` as the third argument.

- [ ] 1.4 `packages/catalog/src/describe-query.ts` line 213: add `"mrr", "arr", "kpi", "roi"` to `ACRONYMS` (the list `humanField` reads) and update its doc comment. Add the scenario of the `readable-names` delta to the `humanField` test (`grep -l humanField packages/catalog/test/*`): `mrr_usd` gives "MRR usd", `arr` "ARR", `kpi_name` "KPI name", `roi_pct` "ROI pct". Run `grep -rn "Mrr\|Arr \|Kpi\|Roi" packages/*/test` and update any test that pins such a name: it changes on every screen that names a column.

## 2. Frontend

- [ ] 2.1 `packages/frontend/src/messages.ts` line 288: change `missingNote` to `(missing: number, total: number, field: string) => \`${grouped(missing)} of ${grouped(total)} rows have no ${field}\``. The caller now passes the finished label; the function no longer replaces underscores. Update the doc comment to `"9 of 3,436 rows have no MRR, $"`.
- [ ] 2.2 `packages/frontend/src/canvas/data-notes.ts`, `missingNotes`: pass `labelOfField(widget, m.field) ?? humanField(m.field)` as the field and drop `tableNoun(...)` for this note (`nonPositiveNotes` keeps it, so keep the import). Update the doc comment.

## 3. Tests

- [ ] 3.1 `packages/frontend/test/empty-and-notes.test.tsx`: update the existing missing-note expectations to the new text ("... rows have no ..."); add the three scenarios of `data-notes` (KPI titled "MRR, $" on `ariel_product_metrics` gives exactly "9 of 3,436 rows have no MRR, $"; `DataTable` column label; no stored label gives "1,100 of 1,500 rows have no Amount"; a LineChart on `mrr_usd` gives "9 of 3,436 rows have no MRR usd"). Check the non-positive note text is unchanged.
- [ ] 3.2 `packages/catalog/test` (the file that tests `readableQueryDetails`; find it with `grep -l readableQueryDetails packages/catalog/test/*`): add the two `query-details` scenarios (KPI title "MRR, $" gives "Sum of MRR, $"; a `BarChart` without a label gives "Sum of Amount"; a `LineChart` on `mrr_usd` gives "Sum of MRR usd"), a `DataTable` column label case, and assert `queryDetails` and `describeQuery` output is unchanged for the same widgets.
- [ ] 3.3 Run the existing Query tab tests in `packages/frontend/test` that name "Sum of" and fix any that built a `KpiCard` with a title and expected the field text.

## 4. Checks

- [ ] 4.1 `pnpm -r typecheck`
- [ ] 4.2 `pnpm lint`
- [ ] 4.3 `pnpm --filter @paneloom/catalog test` and `pnpm --filter @paneloom/frontend test`
