Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change and no billed run.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation

- [x] 2.1 `packages/catalog`: `closeEmptyRows(widgets)` in `close-empty-rows.ts`, exported; unit tests (table removed, Filter only, Filter beside KPI, old gap closed, gap plus removal, no empty row leaves layouts equal, order and columns kept, result passes `validateDashboard`)
- [x] 2.2 `packages/frontend` `chat/model.ts`: `withoutWidgets` returns the dashboard with `closeEmptyRows` applied; the canvas Filter pass keeps its own draw-time rule; unit tests
- [x] 2.3 `docs/catalog.md`, `CHANGELOG.md`
- [x] 2.4 `pnpm check`; look for orphaned `cli.js serve` processes after the run

## 3. Tests (tester agent, from the specs only)

- [x] 3.1 Browser test: the #820 steps (table and only Filter removed, Apply): KPI cards at the top, stored `row` values closed in the new version, Undo restores the old layout; an earlier gap is closed too
