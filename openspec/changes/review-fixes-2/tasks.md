## 1. Spec

- [x] 1.1 This change (proposal, tasks, deltas)

## 2. New dashboard pressed once (review item 2)

- [x] 2.1 A shared in-flight flag; the top bar button and the empty-list button are disabled with a spinner from the click until the dashboard is on screen, the create failed or there is nothing to create
- [x] 2.2 Tests; `docs/ui.md`

## 3. The source of an empty dashboard (review item 3, decision E)

- [x] 3.1 `PUT /api/v1/dashboards/:id` with `sourceId`: the rule, `source_locked`, the new version and `source_id` in one transaction; `docs/api.md`, OpenAPI summary
- [x] 3.2 The Ask AI source select on every dashboard with no widget; the change is a `PUT`, not a delete and a create
- [x] 3.3 Tests (the rule, the lock after a widget and after a revert, a missing source, a viewer, a conflict) and `docs/ui.md`

## 4. Suggestions from numeric columns (review item 11)

- [x] 4.1 `suggestPrompts` builds from measures first; a row count only without a measure
- [x] 4.2 Tests of the builder

## 5. Create dashboard on a source (decision H)

- [x] 5.1 "Create dashboard" on each source card for an editor; the new card has it at once; no navigation after adding
- [x] 5.2 Tests; `docs/ui.md`

## 6. Edit tab order (decision D)

- [x] 6.1 Settings first, History after it, the latest 5 rows and "Show all (N)" (a button with `aria-expanded`)
- [x] 6.2 Tests; `docs/ui.md`

## 7. Release

- [x] 7.1 `CHANGELOG.md`; `pnpm check`; a headless-browser smoke drive in both themes

## 8. After the handoff of 18 Nov

- [x] 8.1 `sourceLocked` on `GET /dashboards/{id}`, the select only while it is false
- [x] 8.2 Review item 6: `CANVAS_MIN` 600, scroll the selected widget into view, the layout runner
- [x] 8.3 KPI value never cut: `kpi-m` under 260 px by a container query, the short text and tooltip; a11y and layout runners
- [x] 8.4 Inspector section titles in the `heading` style 
- [x] 8.5 The dialog widths and the notice edge read the export's `size-dialog`, `size-dialog-form` and `border-width-emphasis`
