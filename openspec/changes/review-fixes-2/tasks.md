## 1. Spec

- [x] 1.1 This change (proposal, tasks, deltas)

## 2. New dashboard pressed once (review item 2)

- [ ] 2.1 A shared in-flight flag; the top bar button and the empty-list button are disabled with a spinner from the click until the dashboard is on screen, the create failed or there is nothing to create
- [ ] 2.2 Tests; `docs/ui.md`

## 3. The source of an empty dashboard (review item 3, decision E)

- [ ] 3.1 `PUT /api/v1/dashboards/:id` with `sourceId`: the rule, `source_locked`, the new version and `source_id` in one transaction; `docs/api.md`, OpenAPI summary
- [ ] 3.2 The Ask AI source select on every dashboard with no widget; the change is a `PUT`, not a delete and a create
- [ ] 3.3 Tests (the rule, the lock after a widget and after a revert, a missing source, a viewer, a conflict) and `docs/ui.md`

## 4. Suggestions from numeric columns (review item 11)

- [ ] 4.1 `suggestPrompts` builds from measures first; a row count only without a measure
- [ ] 4.2 Tests of the builder

## 5. Create dashboard on a source (decision H)

- [ ] 5.1 "Create dashboard" on each source card for an editor; the new card has it at once; no navigation after adding
- [ ] 5.2 Tests; `docs/ui.md`

## 6. Edit tab order (decision D)

- [ ] 6.1 Settings first, History after it, the latest 5 rows and "Show all (N)" (a button with `aria-expanded`)
- [ ] 6.2 Tests; `docs/ui.md`

## 7. Release

- [ ] 7.1 `CHANGELOG.md`; `pnpm check`; a headless-browser smoke drive in both themes
