## 1. The label

- [ ] 1.1 `EMPTY_CATEGORY` in `messages.ts`; `categoryText` in `charts/format.ts`; unit tests of decision 8
- [ ] 1.2 `barChartModel`, `allRowsModel` and `dataTableModel` use it (text columns only in tables); tests that the category, tooltip and accessible name read `(empty)`, that "Show all" and the table cells show it, that number cells keep the dash and the sort order does not change
- [ ] 1.3 Line chart x labels and table view, the `Filter` option label (the matching value unchanged); tests; the series legend still lists the aliases

## 2. Closing

- [ ] 2.1 `CHANGELOG.md`; `pnpm check` and `pnpm build` pass; a browser check of "Leads by owner" with a `NULL` owner
