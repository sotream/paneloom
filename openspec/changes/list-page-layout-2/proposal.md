## Why

The list pages use four width systems that do not line up (issue #1081, https://github.com/sotream/paneloom/issues/1081, by the designer). On Monitoring and Settings the line under the tabs ends where the current table ends, so it moves on every tab, and the tab's action sits at the end of that line, at a different x on every tab. On Sources, "Add source" hangs over an empty column when there are one or two cards. The designer checked three layouts on the real build at 1440 and 2560 px, light and dark, and chose this one.

## What Changes

- The line under the tabs runs from the left inset to the right inset on every tab; the first tab has no left padding.
- `Tabs` holds the tabs only: the `action` slot and the narrow icon-only action are removed.
- Every list page has at most one toolbar row, from the inset line, in the order action, search and filters, count, Sort; nothing is aligned right; counts and actions per page are listed. No toolbar row while the list is empty, loading or failed.
- Spacing: tab bar to first row 32 (48 to an empty state); intro text to toolbar row 24; toolbar row to table 12; to card grid 24.
- One table look for Alerts, Reports, Webhooks, Activity, Access tokens and View data: 1 px frame, `radius-widget`, header band on `surface-sunken`, no divider under the last row; width 560 to 960.
- The `SettingsRow` lists of General and Data & privacy are framed too (at most 720 px); no `-12px` bleed anywhere.
- The empty state is centred between the insets of the page.
- Widths: tables and settings forms at most 960, intro text and settings lists at most 720; Dashboards, Sources and the source page keep 1200.
- Not in this change: the dashboard canvas, the run history panel (stays 440 px with `shadow-popover`), the top bar, the values of `layout-page-inset`.

## Impact

- Specs: `app-navigation` (modified: List page layout, Settings tabs, Page inset, Empty pages, All text sits on one line, The empty state is centred in its block, Toolbar rows that stay; removed: The tab bar, A tabbed page is one block, When the tab bar has no action, The tab bar action and narrow screens, The line under the tabs starts where the table does, A header fill only on a bordered table; added: One table look, One table look on every page table, Table width, Framed settings lists, The toolbar row of a list page, Actions and counts per page, Counts and narrow toolbar rows, Spacing of a list page, Page widths), `dashboards-toolbar`, `alerts-screens`, `settings-screen`, `api-tokens`, `activity-log`, `settings-components`, `source-screens`, `page-table-widths`, `app-shell`.
- Restated under accurate scenario names (REMOVED, then ADDED in short parts with the same words): The tab bar (now "The tab bar holds the tabs only"), The Activity tab, Create token is the action of the Access tokens tab, SettingsRow layout, The Webhooks tab. Citations in `api-tokens` and `alerts-screens` follow the new titles.
- Code: `packages/design-system` (`Tabs`, table and `SettingsRow` styles, `EmptyState`), `packages/frontend/src/ui/ui.css` and the screens of Monitoring, Settings, Sources, Dashboards and View data, Storybook stories.
- Tests that pin the old layout change on purpose (listed in `tasks.md`).
- Order with `rename-source` (#1080): both touch `source-screens` but different requirements; whichever archives second needs no rebase of text.
