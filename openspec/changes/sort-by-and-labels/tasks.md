## 1. Sort by

- [ ] 1.1 `settings-model.ts` and the catalog's `currentSortText`: options, the table of decision 3, the read rules of decision 4, the pin paths of decision 5, the texts of decision 6; tests for a bar chart (measure desc and asc, category, natural, a stored `value_desc` with and without `orderBy`), a table (first entry, later entries kept, `props.sort` in step) and the pins
- [ ] 1.2 The Sort by select and the direction toggle (icons, tooltip, hidden for Natural order) in `settings.tsx`; `SortDescIcon` and `SortAscIcon` in the design system with a story; tests (one save per change, the change record, the toggle flips only the direction)

## 2. Labels and text

- [ ] 2.1 `noCategory(label?)` and the label rule (decision 8) replace `EMPTY_CATEGORY` in the bar chart, table cells, "Show all", the line chart, the filter option; `BarChartRow.empty` and `CellValue` `muted` with the `text-subtle` class in the design system (stories, tests, the bar stays series-1); tests for "(No owner)", "(No lead source)", "(No SKU)... as written", "(No value)"
- [ ] 2.2 `Refined: "<request>"` in the history; tests

## 3. Focus ring

- [ ] 3.1 `data-focus-ring` set by the code that focuses a Settings control and removed on blur; the design system CSS for segments, buttons, icon buttons and the Edit tab fields; tests (the attribute after "Change", removed on blur, the CSS rule equals the ring shape)

## 4. Closing

- [ ] 4.1 `docs/ui.md`, `CHANGELOG.md`; `pnpm check` and `pnpm build` pass; the work may be split into reviewable pull requests (design system, frontend)
