Spec first. The code follows in pull requests after approval, one commit per task, in the order of the groups (2 before 3 and 5; 4 before 5). Every implementation and tester brief includes the Node 26 PATH prefix (`export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`), `pnpm -r typecheck` (vitest does not typecheck) and a clean build before any browser run. No prompt text change and no billed run: `catalog[component].size`, `catalog.v2.json` and the catalog description stay byte for byte. No data-source access and no new write path to user data.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Catalog: the row rules (`packages/catalog`)

- [ ] 2.1 `rowRules` (frozen, exported, not in `catalog.v2.json`); a test that the catalog description of the prompt is unchanged
- [ ] 2.2 `layoutRows` and `toLayout` (Filter band, rows in order); default widths and heights; tests from "Rows of a layout" and "Default sizes", including `toLayout(layoutRows(x))` for every fixture passing the layout checks, and the round trip of a layout already in rows
- [ ] 2.3 `rowLines` (minimum widths, even splits, KPI-only lines at 2 rows, one column below 600 px); tests from "Lines at a narrow width"
- [ ] 2.4 `moveWidget` and `resizeWidget` (row of four refused, same-row moves keep sizes, default widths and at least default height, new row, width against the right neighbour, height bounds with the four rows of a multi-measure LineChart, a table above 8 only lower, "Default"); tests from "Moves and resizes"
- [ ] 2.5 `modelLayout` (KPI rows, the busy or long line chart alone, points known only from a bucket and a `between` filter on the same field) and `mergeLayout` (untouched widgets kept, placement of new widgets, sizes and places of replaced widgets through 2.4); tests from both requirements
- [ ] 2.6 Validator: "Sizes per component" with the row bounds (Filter unchanged, DataTable up to 12); update the existing layout tests; `docs/catalog.md` (Layout rules section, the size table says which sizes are the prompt's and which the validator's); `CHANGELOG.md`
- [ ] 2.7 `pnpm -r typecheck`, lint, `packages/catalog` unit tests

## 3. Backend (`packages/backend`)

- [ ] 3.1 Migration `0025_layout_revision.sql` (`dashboards.layout_revision integer NOT NULL DEFAULT 0`); `addVersion` sets it to 0 and takes an optional expected revision in its `WHERE`; the dashboard row and view carry `layoutRevision`
- [ ] 3.2 `PUT /dashboards/:id`: optional `layoutRevision`, the `409` body with `currentLayoutRevision`; the chat and edit routes pass the revision they read to `addVersion` (a miss is their existing `409`)
- [ ] 3.3 `PUT /dashboards/:id/layout`: checks in the spec's order, `edit` without `use`, the layout checks of the validator only, the transaction (revision `WHERE`, then the layouts of the current version's document), no query, no message, no version, no audit entry
- [ ] 3.4 Permission table row (`editor`) and the route-enumeration test; OpenAPI (`openapi.ts`) for the route, the body, `layoutRevision` and `currentLayoutRevision`
- [ ] 3.5 `generate.ts`, `chat.ts` and the edit route: `modelLayout` / `mergeLayout` in place of `closed()`; remove `close.ts` if nothing else uses it
- [ ] 3.6 Integration tests: the scenarios of "Save the layout into the current version" and "Save a new version" (concurrent layout saves, a save after a new version, a document save after a layout save, a layout saved during a chat turn with the scripted provider, revert with the last saved layout, viewer and restricted access); the model-answer scenarios of `generation-api`
- [ ] 3.7 `pnpm -r typecheck`, lint, backend unit and integration tests (scoped tier)

## 4. Design system (`packages/design-system`)

- [ ] 4.1 `GripVerticalIcon` (lucide `grip-vertical`) in `icons.tsx` and the icon catalogue, as its rules require
- [ ] 4.2 `WidgetShell`: `canMove`, `moveLabel`, `onMoveStart`, `canResize`, `onResizeStart`; the grip in the left padding (hover, focus, while dragged), the header as drag handle except its buttons, the corner square on hover with a 16 px hit area; nothing changes without the props
- [ ] 4.3 `WidgetDragChip`
- [ ] 4.4 `KpiCard` `inline` (container query at 240 px, Sparkline at the right of the value)
- [ ] 4.5 Stories (shell hover, focus and drag states; the chip; KPI `inline` at 220 and 280 px; KPI `default` at 4 rows) in light and dark; token drift and a11y checks; `CHANGELOG.md`
- [ ] 4.6 `pnpm -r typecheck`, lint, design-system unit tests, Storybook build

## 5. Frontend (`packages/frontend`)

- [ ] 5.1 Canvas rows: `layoutRows` + `rowLines` at the measured canvas width, one block per line, exact heights, DOM order; `gridColumns` becomes the 600 px threshold only; the Filter bar unchanged; the KPI variant from the drawn height (`compact` prop kept)
- [ ] 5.2 Move by pointer: 4 px threshold, the chip, the `surface-sunken` place, the 4 px drop lines (none inside another full row), Escape, drop outside does nothing; `moveWidget`
- [ ] 5.3 Resize by the corner and by the gutters (cursors, live rows, Escape, double click to default, height only for the last widget and for rows in several lines); `resizeWidget`; bodies redraw from the result they have, no query runs
- [ ] 5.4 Keyboard: the "Move <title>" grip and the arrows, the live-region sentence, the width and height separators with their ARIA values, Enter for the default, the 500 ms save
- [ ] 5.5 Saving: `api.saveLayout`, one save at a time with the latest revision, `layoutRevision` on every `saveDashboard`, the conflict reload and sentence, the failure sentence "The layout wasn’t saved. Try again." in `messages.ts`
- [ ] 5.6 `withoutWidgets` with the rows (default widths for a row that lost a widget, height kept when at least the default); the `LayoutThumbnail` from `layoutRows`
- [ ] 5.7 Component tests for 5.1-5.6 (the scenarios of `canvas`, `widget-inspector`, `chat-panel` and `kpi-card`); `pnpm -r typecheck`, lint, scoped frontend tests, and the tester browser suites with `A11Y_BROWSER` set

## 6. Tester (black-box, from the spec only)

- [ ] 6.1 Catalog: the pure functions through their exports (rows, defaults, lines, moves, resizes, model layout, merge), and the validator bounds
- [ ] 6.2 API: the layout route and the conflict cases (two editors, a save after a new version, a document save after a layout save, a layout during a chat turn, revert, viewer, restricted, ids and rules), `layoutRevision` in the views
- [ ] 6.3 Browser: rows at 1040, 908, 880, 760, 610 and 500 px; move by pointer and by keyboard; resize by corner, gutters and keyboard; Escape; viewer and touch; no new Version history row; the conflict and failure sentences; the thumbnail; light and dark; with `A11Y_BROWSER` set (the browser suites skip silently otherwise)
- [ ] 6.4 A clean build before the browser runs, ALL backend `tester-` files run; `pnpm -r typecheck`; stop any service started and check `ps` for an orphan `cli.js serve` of the worktree

## 7. Close

- [ ] 7.1 `pnpm -r typecheck`, `pnpm -r lint`, all unit tests, the Storybook build and the tester's black-box suite on `main` after the last pull request of the group
- [ ] 7.2 Owner: approve or refuse one sentence for `docs/spec.md` (the layout of the current version is saved in place; every other change is a new version)
- [ ] 7.3 After merge: remove the worktree and the branch of each pull request
