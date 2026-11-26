## Why

The designer reviewed the merged alert components of #448 on 20 November, and the owner closed the 7 open questions of `alerts-ui-corrections` the same day. #448 is merged, so her fixes come as a delta. One owner decision, the line "Not sent: quiet time", needs a field the alert view does not have; the owner approved adding it. The other six decisions are records: four match the specs and the code already, and two (decisions 5 and 7) are small text changes.

## What Changes

From her review (the numbers are hers):

- **4. RecipientsField**: a live region says "Press Backspace again to remove <address>." after the first Backspace.
- **10. BarChart rows that fit**: the chart shows only the rows that fit the widget's body, as `DataTable` does with `visibleRowCount`, and folds the rest into Other, or cuts them with a "Top N of M" note. Until now it always cut at `DEFAULT_TOP` (7), and `overflow: clip` cut the chart at the frame, inside the widget's padding. The Storybook `Frame` gets the height of the grid, gaps included (6×4 is 336 px, not 288).
- **11–12. Bar row step**: 28 px (`size-control-s`), the bar 16, 12 between bars (was 24 with no gap). Free space under the last row stays empty.
- **13. Row hover** in `BarRow` and `DataTable`: the whole row `surface-sunken` with `radius-control`; a BarRow label turns `text-default`; no dimming; `motion-duration-hover`, `standard`; no hover on touch.
- **15–16. Select**: stays a native `<select>`; the browser arrow is off and a `chevron-down` 16 in `icon-subtle` is drawn; the open list is styled like Menu through `appearance: base-select` inside `@supports`, with the browser's own list elsewhere.
- **17. Long dialogs**, every type as `report`: header and footer stay, only the body scrolls, a 1 px `border-default` line above the footer while it scrolls, the box never scrolls as a whole.
- **19. Line chart tooltip motion**: fade in over `base`/`enter`; moves with the crosshair over `fast`/`standard`; numbers at once; leaves 100 ms after the pointer, fading over `fast`/`exit`; the side flip is instant; under reduced motion no travel. An 8 px point with a 2 px `surface-default` ring on each line.
- **21. Row menus**: an open `Menu` renders in the browser's top layer (Popover API), so a row's ⋯ menu is no longer covered by the ⋯ buttons of the rows below. No `z-index` bump.
- **22. Checks column**: "Every hour", "Every 6 hours", "Every day", "Every 15 min" (`checksText`).
- **23. JobState**: triggered is a `triangle-alert` 12 in `data-semantic-threshold`, error a `circle-alert` 12 in `status-error`; ok and paused keep their dots.

From the owner's decisions:

- **4 (new behaviour)**: the alert view gets the read-only boolean `heldByQuietTime`. The Alerts page shows "Not sent: quiet time" under Last value in `text-muted` while it is true. The field is computed from columns that exist, so there is no migration.
- **5**: the texts of `address_blocked` ("This address points to a private or blocked network.") and `body_too_large` ("The message is too large to send to this webhook.").
- **7**: a paused report's Next is "—" with the pause reason below in `text-muted`.
- **1, 2, 3, 6**: records only; the specs and the code already do this (design).

Out of scope: 8 (hover timing of DayToggle, RecipientsField and the controls, done by the designer's token export #489), 18 (ghost-button icons, which go with #362), 24 (`AlertBell` `bell-ring`, the designer's `design/icon-gestures-2`; this change does not touch `AlertBell`, `icons.tsx` or `icon-motion.css`). 14 is only a Storybook check after 13.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `bar-chart`: "BarRow" and "BarChart" (whole); added "Bars that fit".
- `frontend-components`: "Bar chart is the design-system component" (whole).
- `data-table`: "DataTable" (whole): row hover.
- `line-chart`: "Tooltip and crosshair" (whole).
- `form-components`: added "The native select".
- `dialog-notice`: "Dialog shell" (whole); added "An open menu is in the top layer".
- `alert-components` (added by `alerts-ui`, not yet archived): "JobState", "RecipientsField and RecipientChip" (from `alerts-ui`), "The list rows" (from `alerts-ui-corrections`).
- `alerts-screens` (added by `alerts-ui`, not yet archived): "The Alerts page", "The Reports page" (from `alerts-ui-corrections`).
- `settings-screen`: "The Webhooks tab" (from `alerts-ui-corrections`).
- `jobs-api`: added "The alert view says when the quiet time held a trigger back".

The MODIFIED requirements of `alert-components`, `alerts-screens` and `settings-screen` restate the text of `alerts-ui-corrections`, so this change is archived after `alerts-ui` and `alerts-ui-corrections`.

## Impact

- `packages/design-system`: `bars.ts`, `BarChart.tsx`, `bar-chart.css`, `data-table.css`, `LineChart.tsx`, `line-chart.css`, `Dialog.tsx`, `dialog.css`, `Menu.tsx`, `menu.css`, `JobState.tsx`, `JobRows.tsx`, `alerts.css` (the JobState and second-line rules only), `RecipientsField.tsx`, `form.css` (new rules at the end only), `index.ts`.
- `packages/frontend`: `canvas/data-widgets.ts`, `canvas/widgets.tsx`, `ui/index.tsx`, `canvas/alerts-tab.tsx` (the operator select), `job-texts.ts`, `screens/Alerts.tsx`, `api.ts`, and every screen with a `Dialog` (the body goes in `DialogBody`).
- `packages/backend`: `api/alerts.ts` (the view), `api/openapi.ts` (the summary). No migration, no new column, no write, nothing against a data source.
- `packages/storybook`: `stories/frame.tsx`, and the stories of the changed components.
- `docs/api.md`, `CHANGELOG.md`.
- Not touched: `AlertBell.tsx`, `Chat.tsx`, `CopyButton.tsx`, `ShowQuery.tsx`, `WidgetShell.tsx`, `icons.tsx`, `icon-motion.css`, `canvas/query-tab.tsx` (the designer's open branches), and `motion.css` (her token branch changes it).
