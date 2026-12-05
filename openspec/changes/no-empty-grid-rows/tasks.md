Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change and no billed run.

## 1. Spec

- [ ] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation

- [x] 2.1 `packages/backend`: one helper that applies `closeEmptyRows` to a dashboard's `widgets`; used by `generate.ts` (generate, point edit) and `chat.ts` (outcome `changes`) before the version is stored; the response `dashboard` is the closed one; unit tests per path (gap in the model answer, gap in an untouched widget, no gap returns equal layouts, result passes `validateDashboard`, chat turns without `changes` store nothing)
- [x] 2.2 `packages/frontend` `canvas/index.tsx`: replace the `covered`/`closed`/`shift` draw-time pass with `closeEmptyRows` over the widgets other than `Filter`; stored layouts unchanged; unit tests (the existing canvas scenarios, an old gap closes on screen); no export or share change (they render no layout rows, design.md)
- [x] 2.3 `docs/` where the stored layout is described, `CHANGELOG.md`
- [ ] 2.4 `pnpm check`; look for orphaned `cli.js serve` processes after the run

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 Black-box tests: a generation, a chat change and a point edit whose model answer leaves an empty row store a version with no empty row (stored `row` values) and the response `dashboard` equals the stored one; an old stored gap closes at the next such save and Undo restores it; a manual `PUT` with a gap is stored as sent; the canvas draws an old stored gap closed without changing the stored `row`, and the `LayoutThumbnail` of the same dashboard has no band either; the #820 removal steps still pass
