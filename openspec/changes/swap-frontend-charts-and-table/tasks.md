## 1. Mapping

- [ ] 1.1 `src/canvas/data-widgets.ts`: the bar chart rows and note (`foldOther`, `categoryOrder`, `top`, `summable`, `yFormat`, show all); tests with plain data
- [ ] 1.2 Same module: table cells by column type, the delta from `previous`, the threshold, the sort with `sortRows`, the note text; tests with plain data

## 2. Widgets

- [ ] 2.1 The `BarChart` widget uses the design-system `BarChart` and `DataNote`; remove the SVG bar chart and its table toggle from `src/charts/Charts.tsx`; "Show all" state
- [ ] 2.2 The `DataTable` widget uses the design-system `DataTable`; measure the body for `visibleRowCount`; remove the pager and the old `Table` use; sort and "Show all" state, view-only
- [ ] 2.3 Component tests (roles and names, sort, show all, nothing sent or stored) and the changed old tests; `pnpm --filter @paneloom/frontend test` passes

## 3. Docs

- [ ] 3.1 `docs/ui.md`: the paragraph "Charts are plain SVG with a Show as table toggle" (now the line chart only), the bar chart and table mapping, the notes, the view-only sort
- [ ] 3.2 `CHANGELOG.md`: replace the line that says the app still draws its own bar chart and table

## 4. Manual check (owner and designer)

- [ ] 4.1 Compare each widget with its Storybook story, light and dark, at 4, 6 and 12 columns
- [ ] 4.2 Compare with the Figma frames; list the differences for the designer

## 5. Closing

- [ ] 5.1 `pnpm check` and `pnpm build` pass; the build test still finds no URL in the bundle
