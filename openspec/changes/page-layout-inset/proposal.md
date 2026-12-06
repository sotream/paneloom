## Why

Issue #855 (the designer's decision). The list pages centre a 1200 px page (`.screen--page`, `.screen--tabbed` in `packages/frontend/src/ui/ui.css`), while `AppNav` sits `space-6` from the window edge: the two line up at one window width only, and on a wide screen 24 px presses the content against the edge. Inside the page, intro text starts at the block edge while table rows, settings rows and tabs add their own 12 px, so the text does not sit on one line. On Monitoring and Settings a toolbar row with one button sits between the tabs and the table, and with tables that size to content (#854) that button lines up with nothing. "New dashboard" at the right of `AppNav` stacks over the tab's button as two buttons of the same weight.

Read on `main` (164b90e4): `app-shell` "Page frame and grid" centres the page with `space-8` sides; `app-navigation` "Top bar" has `space-6` sides and New dashboard at the right; "List page layout" puts the tab's action in a toolbar row; `settings-screen` "The Webhooks tab" has "Add webhook" on the intro's row; `Access.tsx` has the "Create token" form in the tab. `Tabs` has no action slot; there is no token `layout-page-inset`.

## What Changes

1. New token `layout-page-inset` (40 / 24 / 16 px), interim in `pending-tokens.css` like `surface-hover`. `AppNav` uses it on every screen, the canvas included; the canvas keeps `space-6`.
2. List pages (Dashboards, Sources, Monitoring, Settings, the source page) start at the inset from the left, at most 1200 px wide, not centred.
3. One text line: borderless rows and tabs take a -12 px margin; bordered things put the border on the line.
4. A tabbed page is one block: as wide as its content, 720 to 1200 px, the line under the tabs spans the block; Activity 1200.
5. The tab bar is 48 px and holds the tab's main action (secondary `m`, plus icon) at the right: Reports "New report", Webhooks "Add webhook", Access tokens "Create token" (opens a dialog). No "New alert".
6. No action on Alerts, General settings, Data & privacy, Activity, an empty list, webhooks off.
7. The toolbar row of the tab's action goes; intro texts stay above the table.
8. Narrow screens: tabs scroll, the action is an icon button with tooltip and accessible name.
9. `AppNav`: "+ New dashboard" (primary) right after the section links, 32 px (`space-7`) from the last one; the right side keeps the theme switch and the account.
10. "Add source" (Sources) and the Activity filters stay toolbar rows.
11. The empty state is centred in its block (the area under the tabs, or the content area from the inset line, at most 1200).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-navigation`: "Top bar", "Theme toggle", "Settings tabs", "List page layout" (MODIFIED, every scenario name kept; scenarios that named the toolbar row or the width of the line are reworded); "Page inset", "All text sits on one line", "A tabbed page is one block", "The tab bar", "When the tab bar has no action", "The tab bar action and narrow screens", "The top bar gap before New dashboard", "Toolbar rows that stay", "The empty state is centred in its block" (ADDED).
- `app-shell`: "Page frame and grid" (MODIFIED, not centred, the inset at the sides; one scenario added).
- `alerts-screens`: "The Reports page" (MODIFIED, "New report" in the tab bar).
- `settings-screen`: "The Webhooks tab" (MODIFIED, "Add webhook" in the tab bar, none when webhooks are off).
- `activity-log`: "The Activity tab" (MODIFIED, no action, 1200 px).
- `api-tokens`: "Create token is the action of the Access tokens tab" (ADDED).
- `theme-tokens`: "layout-page-inset is interim until the export has it" (ADDED).

## Impact

`packages/design-system/src/styles/pending-tokens.css`, `app-nav.css`, `AppNav.tsx` (order), `Tabs.tsx` (`action`, 48 px, narrow), `packages/frontend/src/ui/ui.css` (`.screen--page`, `.screen--tabbed`, row margins), `Alerts.tsx`, `Webhooks.tsx`, `Access.tsx`, `Activity.tsx`, `Settings.tsx`, `topbar.tsx`, the table and row styles (`alerts.css`, `activity.css`, `run-history.css`, `SettingsRow`), Storybook stories, `CHANGELOG.md`, `docs/design-system.md`. Related: #854 (tables size to content; written in a separate change, this one gives the block its bounds and does not set table widths) and #528 (Access tokens screen: its table and form are placed here, their content is not changed). No API change.
