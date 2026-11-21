Spec first; the code follows in its own pull requests, one commit per task. Archive after `alerts-review-448`. `review-fixes-3` task 8.1 waits for this change. No task touches the backend except 2.1 and 2.2, which are blocked.

## 1. Spec

- [x] 1.1 This change: proposal, design with the decisions, tasks, the `dialog-notice` delta (spec only)

## 2. Data the rows need (BLOCKED: the owner decides; its own OpenSpec change first)

- [x] 2.1 `GET /dashboards/:id/versions` carries the actor of a version (its label and whether it is the caller, as `choices` does), so "who" in the meta can be shown
- [x] 2.2 A revert records which version it restored, and the list returns it, so "Restored the version from <date>, HH:mm" can be shown

## 3. Design system

- [x] 3.1 `Dialog` type `list` (`Dialog.tsx`, `dialog.css`): 480 px, `role="dialog"`, `aria-modal`, no footer, Escape and scrim close it, initial focus on "Close", the `DialogBody` with `max-height` 372 px (a named custom property), no line at its end; widths, roles, focus and Escape tests of "The five types" and "Dialog shell" for six types
- [x] 3.2 `VersionRow` (`VersionRow.tsx`, `version-row.css`, `index.ts`): the parts, the divider rule, the 84 px right area (the same in every row, holding "Current", the Restore button or nothing), `ghost` `s` "Restore" with `undo-2`, `restoring`, `disabled`, one line with ellipsis, the tooltip only when the text is cut (hover and focus inside the row)
- [x] 3.3 Tests in `design-system/test`: every scenario of "The list dialog" and "Version row" that does not need the app (parts, divider, long name, states, no literals in `dialog.css` and `version-row.css` by the colour-literal test, contrast pairs of `text-subtle` and `text-muted` on `surface-sunken`)
- [x] 3.4 Storybook: stories for `VersionRow` (current, restorable, restoring, disabled, long name) and for the `list` dialog in the states A to D, each in the light and the dark theme through the toolbar; `storybook.test.ts` passes; the a11y job and the layout check (four widths, both themes) stay green
- [x] 3.5 `docs/design-system.md` (the `Dialog` row and a `VersionRow` row), `CHANGELOG.md`

## 4. Frontend

- [x] 4.1 Switch the body of `VersionHistory` in `packages/frontend/src/screens/dashboard-header.tsx` to `Dialog type="list"` and `VersionRow`: groups by day, meta, the current row, Restore through `api.revert` (no confirmation), "Restoring…", the failure `Notice`, the dashboard reloaded on success, no Restore below `edit` (`access.level`); `docs/ui.md` follows (the Version history item no longer says `confirm`)
- [x] 4.2 Frontend tests for the scenarios of states A to D, the access rule and the phone width
- [x] 4.3 Rows show the meta and the restored text of "Version row" once 2.1 and 2.2 are done; until then the time only and "Restored an earlier version"

## 5. Tester

- [x] 5.1 Black-box tests from the specs only: states A to D, a long name, a holder below `edit`, Escape and scrim while restoring, light and dark, a 375 px phone

## 6. Checks

- [x] 6.1 `pnpm check`, the a11y job and the layout check pass; `openspec validate version-history-list --strict` is valid
