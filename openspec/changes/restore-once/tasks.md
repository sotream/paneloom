## 1. Backend

- [x] 1.1 `POST /dashboards/:id/revert` (`packages/backend/src/api/dashboards.ts`): after validation and the access check, if the current version is a `revert` of `toVersion` and its document equals that version's document, answer `200` with the current view and write nothing
- [x] 1.2 Same route: if the current version is a `revert` whose document equals its restored version's and `toVersion` is another version, delete it and write the new revert with the next number in one transaction (the 500-version prune unchanged); a missing restored version or a changed document adds a version
- [x] 1.3 Two requests at once add one version (lock the dashboard row as `addVersion` does today)
- [x] 1.4 Versions list: `restoredUnchanged` on the newest entry; `openapi.ts` and the response types
- [x] 1.5 Check the revert of the chat's Undo with the new rules (current version is not a revert, so they add a version; a repeated request adds none)

## 2. Frontend and design system

- [x] 2.1 `VersionRow`: `restored` prop, the word "Restored" in the 84 px area (Figma 451-8336), tokens only
- [x] 2.2 `VersionHistory` (`packages/frontend/src/screens/dashboard-header.tsx`): read the list on open, `restored` on the row of `restoredFrom.version` of the newest entry when `restoredUnchanged`; keep the scroll position after a restore; focus to Close
- [x] 2.3 Handle `200` with an unchanged version number (no new row) in the dialog and the chat Undo (the only callers of `revert`; there is no "Undo last change" button in the frontend)
- [x] 2.4 Storybook: `VersionRow` restored, Version history state F, light and dark

## 3. Tests and checks

- [x] 3.1 Unit and integration tests for the scenarios of the five deltas
- [ ] 3.2 Tester: a black-box suite for the same scenarios, including the layout-change case and Undo of a turn, run with the tester's browser suites
- [x] 3.3 `pnpm -r typecheck`, lint, unit tests, Storybook build

## 4. After merge

- [ ] 4.1 Remove the worktree and the branch after merge
