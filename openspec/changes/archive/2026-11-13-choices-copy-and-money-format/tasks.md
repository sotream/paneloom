## 1. Choices text

- [ ] 1.1 `SET_MANUALLY` replaces `SET_BY_A_PERSON` in `messages.ts` and the badge (an unknown author and a failed request); `docs/ui.md`; tests
- [ ] 1.2 `choiceGroups(widget)` in `@paneloom/catalog/reading` with tests; `copy.ts` prints the two groups with the exact headings; `copy.test.ts` and `copy.integration.test.ts` updated; `docs/api.md`

## 2. Money

- [ ] 2.1 `formatValue` `fraction: "auto" | "full" | "none"` (decisions 5 to 7); the KPI card and the bar chart use `auto`, the table decides per column; tests of decision 11
- [ ] 2.2 The design-system `KpiCard` `valueTitle` with the `Tooltip` and the tab stop only when it differs; story and tests; the canvas passes the exact value for a currency KPI whose digits were cut
- [ ] 2.3 The Query tab's Result row: "1 row", and "1 row · €1,344,500.00" for a currency KPI; tests

## 3. Closing

- [ ] 3.1 `docs/ui.md`, `CHANGELOG.md`; `pnpm check` and `pnpm build` pass; `test:integration` of the backend passes (the copied text); the work may be split into reviewable pull requests (catalog, backend and badge; design system; frontend money)
