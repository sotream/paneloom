Implementation starts only after the owner approves this change. Each part is one commit on its own branch, squash merged: the implementer (1, 2), the tester (3), the closing (4).

Rules for every part: no AI attribution in a commit or pull request; no real credential, test values only, never read `.env` files; prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`; services bound to 127.0.0.1 and stopped after the run, and `ps` checked for an orphan `cli.js serve` under your worktree before you report.

## 1. Read-only select (implementer, design system and `src/ui`)

- [x] 1.1 `packages/frontend/src/ui/index.tsx`: `SelectInput` (and `NativeSelect`) take `readOnly` and the shown text (`readOnlyText` or the chosen option's label); with it they render `input.pl-field-native.pl-field-native--readonly.pl-t-control` with `readOnly`, the FormField's `id` and `aria-describedby`, no `span.pl-select` and no chevron. Without it nothing changes.
- [x] 1.2 `packages/design-system/src/styles/form.css` (at the end of the file): `.pl-field-native--readonly`: `background: var(--color-surface-sunken)`, `border: 0` with the padding kept so the text sits where it does in the default state, no hover rule, the existing `:focus-visible` ring. Token variables only.
- [x] 1.3 Story: the read-only state in the existing story of the native select (or `FormField.stories.tsx` if that is where `SelectInput` is shown), beside default, focus and disabled, in both themes. `a11y` (axe, both themes) and the layout check stay green with no new allowlist entry; `packages/storybook/test/storybook.test.ts` passes.
- [x] 1.4 Contrast: `text-default` on `surface-sunken` checked at 4.5:1 or more in light and dark (the existing token contrast test, or one row added to it).

## 2. Report dialog (implementer, `packages/frontend`)

- [x] 2.1 `screens/report-dialog.tsx`: when opened with `dashboardId` and no `report` (the dashboard menu), and for an existing report (replacing `disabled={!!report}`), Dashboard is `SelectInput` read-only with the dashboard's title (from the `GET /dashboards` list the dialog already loads, or `report.dashboardTitle`; if the header passes the title, use it while the list loads, one optional prop in `dashboard-header.tsx`). Remove "the person can still choose another" from the file comment.
- [x] 2.2 Every new report (both entries): Name gets `placeholder="e.g. Weekly sales summary"`; "Create report" is `disabled` while `name.trim()` is empty. Cards already start at "All KPI cards". The existing tests of the dialog and `dashboard-header.test.tsx` pass, updated only where they pin the old editable or disabled Dashboard or the enabled Create report.
- [x] 2.3 Unit tests for each scenario of `alerts-screens` "The report dialog" that this change adds. `pnpm check` and `pnpm build`.
- [x] 2.4 `CHANGELOG.md` entry under `[Unreleased]`.

## 3. Tester (black-box, from the specs only)

- [x] 3.1 From `specs/` of this change only, without reading the implementation diff: the scenarios of "The report dialog" (From the dashboard menu, the hint while focused and typing, a name of spaces only, creating from the dashboard menu, New report from the Reports page, Edit report shows its dashboard read-only) through the UI against a test server, with no request to `/reports` before "Create report". (Ticked at archive: tester #677.)
- [x] 3.2 The scenarios of "The read-only select": the rendered element, keyboard (Tab, Space, Enter, Alt+Down, a letter), pointer, and the accessible name and read-only state; the browser suites run with `A11Y_BROWSER` set (they skip silently without it). (Ticked at archive: tester #677.)

## 4. Closing

- [x] 4.1 The orchestrator batches the designer's open question of `design.md` (the dialog title) on #524; a changed answer is a later delta. (Ticked at archive: asked on #524 on 25 November; a changed title is a later delta.)
- [x] 4.2 After merge: tick `alerts-ui` 6.9 and `alerts-ui-corrections` 4.2; archive after `alerts-ui`, `alerts-ui-corrections` and `alerts-review-448`; remove the worktrees and branches. (Ticked at archive: `alerts-ui` 6.9 and `alerts-ui-corrections` 4.2 ticked; archived in the chore(openspec) archive pull request.)
