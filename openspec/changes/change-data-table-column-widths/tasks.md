## 1. Widths

- [ ] 1.1 `columnWidths` with tests (content width clamp and estimate, text share 2:1 and minimum 120, spare width, no text column, dropping by priority, cap of 8, priority 1 never dropped)
- [ ] 1.2 `DataTable` uses it: `<col>` widths, container measuring through `ResizeObserver`, fallback without it; tests

## 2. The muted cell

- [ ] 2.1 Remove `muted` from the column and cell types, the styles and the tests; the Storybook stories use `text`

## 3. Docs

- [ ] 3.1 `docs/design-system.md` (replace the open point on widths), `CHANGELOG.md`; `pnpm check` and `pnpm build` pass; `pnpm build-storybook` passes and the two table stories show no cut column and no cut note
