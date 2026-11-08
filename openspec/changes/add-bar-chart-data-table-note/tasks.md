## 1. DataNote

- [ ] 1.1 `DataNote` and its stylesheet; tests (summary truncates, action optional, action is a `ghost` size `s` Button)

## 2. BarChart

- [ ] 2.1 `barRatios`, `foldOther` and their tests (max, zero, empty, negative and non-finite values, summable rule, `Other` last)
- [ ] 2.2 `BarRow` and `BarChart` and the stylesheet; tests (order, kinds, bar length from the ratio, label truncation, accessible text, note only when given)

## 3. DataTable

- [ ] 3.1 `visibleColumns`, `visibleRowCount`, `nextSort` and their tests
- [ ] 3.2 `TableHeaderCell` and `TableCell` (types text, muted, number, threshold, missing, delta) and the stylesheet; tests
- [ ] 3.3 `DataTable`; tests (`aria-sort`, sort callback, always a note, priority drop, hidden columns in the summary)

## 4. Tokens and docs

- [ ] 4.1 Drift test and neutral fixture grow by the names these parts use; contrast check for `text-subtle` on the widget surface in both themes
- [ ] 4.2 `docs/design-system.md`, `CHANGELOG.md`; `pnpm check` and `pnpm build` pass
