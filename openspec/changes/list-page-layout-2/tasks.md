Spec first. The owner approves this change before any code. One commit, one pull request, squash merged.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run. Offline tests use a throwaway local PostgreSQL bound to 127.0.0.1.
- Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`; run `pnpm -r typecheck` before the pull request.
- Implementers do not edit `tester-*` files; group 5 lists them for the tester.

## 1. Design system

- [x] 1.1 `packages/design-system/src/Tabs.tsx`: remove the `action` prop, `TabAction` and the narrow icon-button branch (and `focusTabAction` in `packages/frontend/src/ui/index.tsx`, with its callers in `Access.tsx` and `Webhooks.tsx`); the bar holds the tablist only. Keep one tab stop and the arrow keys.
- [x] 1.2 `packages/design-system/src/styles/inspector.css` (the `.pl-tabs` rules): the bar's bottom line spans the container's full width; the first tab has no left padding (text and indicator on the container's left edge); drop the `pl-tabs__action*` rules and the 640 px action rules; remove the `page` prop only if nothing else uses it.
- [x] 1.3 Table frame and header band, one rule for all six tables: `packages/design-system/src/styles/alerts.css` (`.pl-jobs-wrap`, `.pl-jobs`: Alerts, Reports, Webhooks), `activity.css` (Activity), `data-table.css` (View data, Access tokens): a 1 px `border-default` frame with `radius-widget` (overflow clipped), the header row a compact `surface-sunken` band, no fill on body rows, no divider under the last row, hover and selected keep theirs. Remove the old borderless-row and bordered-table special cases (and the 12 px bleed) from these files.
- [x] 1.4 Same files: width 560 minimum and 960 maximum for the frame (`min-width`/`max-width` as local custom properties, no token; View data keeps its fill column and its page width); a table narrower than 560 gives the spare width to the column before ⋯ or before the last action column (Webhooks: Secret; Access tokens: the column before Revoke); a wider one scrolls inside the frame. Check the Revoke button of `TokenRow` sits inside the right border.
- [x] 1.5 `packages/design-system/src/styles/settings-rows.css` and `SettingsRows.tsx`: the list of `SettingsRow`s in one frame (1 px `border-default`, `radius-widget`, no header band, no divider under the last row, at most 720 px); remove the `-12px` inline margin and the 28 px start; rows keep 16/12 px paddings and the 88 px column.
- [x] 1.6 `packages/design-system/src/styles/empty-state.css` and `EmptyState.tsx`: no change of the 440 px state itself; make sure it fills the width it is given so the page can centre it between the insets.

## 2. Frontend screens

- [x] 2.1 `packages/frontend/src/ui/ui.css`: replace the `.screen--tabbed` rules (the `fit-content` 720 to 1200 block, the `.tokens-tab` margins, `.pl-jobs-wrap` and `.pl-activity-wrap` `calc(100% + ...)` widths, the `.settings-list` `-12px` margin, the 640 px bleed rules) by: the tab container full width between the insets; content at most 960 px (intro text and settings lists 720) as a local measure with a comment that no token carries it; one `.screen-toolbar` rule set from the inset line (`justify-content: flex-start`, no `margin: auto`); spacing 32/48 under the tab bar, 24 intro to toolbar, 12 toolbar to table, 24 toolbar to cards ("Spacing of a list page"); the empty state centred between the insets (`.pl-empty` inside `.screen--page` and `.screen--tabbed`); the replacement Notice rules (`.screen-toolbar:has(.replace-result)`) re-checked for the action on the left.
- [x] 2.2 `packages/frontend/src/ui/ui.css` Dashboards rules (`.screen-toolbar--dashboards` and its children): order search, Source, count, Sort from the left; no `margin-left: auto`; the 640 px wrap: search full width, Source and Sort side by side from the left, the count on its own line.
- [x] 2.3 Monitoring: `packages/frontend/src/screens/Alerts.tsx`: drop the `action` of `tabs`; on Alerts a toolbar row with the count ("5 alerts · 1 triggered · 1 failing"); on Reports a toolbar row with "New report" then "3 reports", only while the list has a report; none while empty, loading or failed. Counts in `packages/frontend/src/job-counts.ts` (singular, zero parts left out).
- [x] 2.4 Settings: `packages/frontend/src/screens/Settings.tsx`: remove `TabAction` and the tab `action`; General and Data & privacy: section heading above the framed list; `Webhooks.tsx`: intro text, then the toolbar row ("Add webhook" for an admin with webhooks on, then "2 destinations"), then the table; `Access.tsx`: toolbar row "Create token" then "5 tokens · 3 active"; `Activity.tsx`: filters row, table 12 px under it. Texts in `packages/frontend/src/messages.ts`.
- [x] 2.5 Sources: `packages/frontend/src/screens/Sources.tsx` (the `action=` at line ~262 and the row around it): "Add source" first, then "2 sources"; the row for every role with at least one source; `replace-result.tsx` after the button.
- [x] 2.6 Dashboards: `packages/frontend/src/screens/Dashboards.tsx`: the toolbar row order as 2.2. View data: `packages/frontend/src/screens/SourceOverview.tsx`: the table takes the look of 1.3 and keeps 1200 px.
- [x] 2.7 Tests next to the code (not `tester-*`): update `packages/design-system/test/tabs-action.test.tsx` (delete: the slot is gone, keep a test that `Tabs` has no action), `tabs-css.test.ts`, and the frontend tests of group 5 marked "unit"; add tests for the toolbar row order and the counts per page, and that no screen has a `-12px` margin.

## 3. Storybook

- [x] 3.1 `packages/storybook/stories/Tabs.stories.tsx`: remove the action stories and the narrow action story; add "Full width line".
- [x] 3.2 `packages/storybook/stories/DataTable.stories.tsx`, `SettingsRow.stories.tsx`, `EmptyState.stories.tsx`: add the framed table (header band, no last divider; narrow and wide), the framed settings list (720) and the empty state centred in a wide container; light and dark.

## 4. Checks before the pull request

- [x] 4.1 `pnpm -r typecheck`, then the unit tests of `packages/design-system`, `packages/frontend` and `packages/storybook`.
- [x] 4.2 Run the real build at 1440 and 2560, light and dark, on Alerts, Reports, Webhooks, Access tokens, Activity, General, Data & privacy, Sources, Dashboards, View data, and the Revoke button of Access tokens; compare with the Figma links in `design.md`. Report differences; do not tune by eye.
- [x] 4.3 Run the tester browser suites with `A11Y_BROWSER` set (they skip silently without it).

## 5. Tests that pin the old layout (for the tester)

Found by grep (tab bar action, `-12px` bleed, line under the tabs, 720/1200 widths, right-aligned toolbar, header fill, `screen--tabbed`) in the files below. A line is a candidate, not a proven pin: the tester reads each and updates those that assert the old layout. Files named `tester-*` belong to the tester; the others are updated by the implementer in 2.7.

- [x] `packages/backend/test/tester-activity-readable-ui.integration.test.ts`: lines 141,163,164,169,174,224,261,277,281,334,367,383,384,388,395,396,525
- [x] `packages/backend/test/tester-alerts-review-448-ui.integration.test.ts`: lines 183,191,206,219,244,385,453,513
- [x] `packages/backend/test/tester-alerts-screens-ui.integration.test.ts`: lines 814
- [x] `packages/backend/test/tester-app-shell-pages.integration.test.ts`: lines 208,222,231,236,453,459
- [x] `packages/backend/test/tester-dashboards-page-tools.integration.test.ts`: lines 228,233,245,482,488,503,625,722,787
- [x] `packages/backend/test/tester-empty-state-illustrations.integration.test.ts`: lines 96,180
- [x] `packages/backend/test/tester-list-page-layout.integration.test.ts`: lines 125,191,193,233,241,250,261,278,282,309,325,342,357,358,378,426,435,439,463
- [x] `packages/backend/test/tester-page-layout-inset.integration.test.ts`: lines 304,305,306,309,311,327,411,441,446,463,465,484,507,509,516,534,542,551,552,568,578,591,597,631,636,637,639,645,649,654,655,656,660,666,667,668,672,680,685,689,693,703,712,718,727,749,763,779,785,790,804,817,821,828,835,843,848,850,854,872,960,961,967,984,989,993,1004,1008,1011,1020,1026,1027,1053,1068,1074,1075,1086,1090,1101,1103,1104,1147,1166,1200,1211,1241,1257,1283,1342,1398,1399,1405,1416
- [x] `packages/backend/test/tester-settings-view-data-ui.integration.test.ts`: lines 240,252
- [x] `packages/backend/test/tester-table-column-widths-ui.integration.test.ts`: lines 376,381,384,389,390,564
- `packages/design-system/test/app-shell-css.test.ts`: lines 19,22
- `packages/design-system/test/tabs-action.test.tsx`: lines 5,12,18,42,43,44,45
- `packages/design-system/test/tabs-css.test.ts`: lines 20,22,27,28,30,31,35,38,39,42,46,54,59,61,66,74,78,79,80,86,87,94
- `packages/frontend/test/access.test.tsx`: lines 15,421,427,436,441,456,468,472,481
- `packages/frontend/test/alerts-ui.test.tsx`: lines 8,603,608
- `packages/frontend/test/app-shell.test.tsx`: lines 18,74
- `packages/frontend/test/dashboards-toolbar.test.tsx`: lines 70,106,112,118
- `packages/frontend/test/review-css.test.ts`: lines 43,49
- `packages/frontend/test/screen-list.test.tsx`: lines 20,22,23,24,25,26
- `packages/frontend/test/settings.test.tsx`: lines 337,341
- `packages/frontend/test/sources.test.tsx`: lines 114
- `packages/storybook/stories/EmptyState.stories.tsx`: lines 8
- `packages/storybook/stories/SettingsRow.stories.tsx`: lines 35,38,39
- `packages/storybook/stories/Tabs.stories.tsx`: lines 3,22,30,37
- `packages/storybook/test/empty-state-illustrations.test.ts`: lines 57,86,98

Count: 25 files, 234 candidate lines (an upper bound).
