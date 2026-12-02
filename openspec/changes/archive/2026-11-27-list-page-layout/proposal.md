## Why

The designer drew one layout for the list pages in issue #744. Today each list page has a visible page title with its action beside it, the Alerts page shows "New report" twice when there is no report, and the section is called "Alerts" although it holds alerts and reports. Her layout drops the visible titles, puts the tabs right under the top bar, and gives the action one place: the toolbar row when the list has items, the empty state when it has none.

## What Changes

- Dashboards, Sources and Monitoring show no visible page title, empty or not. Each keeps a visually hidden `h1` that takes focus after a navigation.
- Monitoring gets a tab bar (Alerts | Reports) directly under the top bar. Its bottom line runs the full window width, and its tabs line up with the 1200 px page content.
- A toolbar row is the first row of the content, shown only when the list has items and the row has something to hold: "Add source" (admin) on Sources and "New report" on Reports, at the right. Dashboards and the Alerts tab have no toolbar row.
- With an empty list there is no toolbar row, and the action is in the empty state only, so the empty Reports tab shows "New report" once.
- Spacing: 32 px (`space-7`) from the top bar or tab bar to the first row on a page with a list, 48 px (`space-8`) on an empty state, 16 px (`space-4`) from the toolbar row to the list.
- The top-bar item "Alerts" becomes "Monitoring". The addresses `#/alerts` and `#/alerts/reports` stay.
- Settings is not changed. The designer has not yet decided how Settings is named without a title (open question 1), so it keeps its visible title "Settings" and its tabs where they are today.
- The dashboard page and View data keep their header.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-navigation`: added "List page layout"; modified "Dashboards page", "Page header", "Empty pages", "The Alerts item and tabs count what needs attention", "The Alerts section".
- `app-shell`: modified "Page frame and grid".
- `alerts-screens`: modified "The Alerts page", "The Reports page".
- `source-screens`: modified "Sources list and first run", "Add source".

## Archive order

`empty-state-illustrations` modifies `app-navigation` "Empty pages" and `alerts-screens` "The Alerts page" again, starting from this change's text. `run-history-panel` and `settings-activity-log` extend requirements of this change without restating them. Archive this change first.

## Impact

- `packages/frontend`: `ui/index.tsx` (`Screen`, `PageHeader` use, a visually hidden `h1`, a toolbar row), `screens/Dashboards.tsx`, `screens/Sources.tsx`, `screens/Alerts.tsx`, the top bar (`AppNav` label), the narrow menu, CSS of the page frame.
- `packages/design-system`: `Tabs` used as a full-width tab bar (the stylesheet only, if its line is not already full width), `AppNav` label.
- `docs/ui.md` (page layout), `CHANGELOG.md`.
- No API change, no migration.

## Open questions

1. **Settings without a title (designer).** Settings is not in the top bar, so with no title nothing on the page says "Settings". She suggested a "Settings" label at the start of the tab bar but has not decided. Until she answers, Settings keeps its visible title and its tabs as they are today, and its tabs do not move under the top bar.
2. **Narrow menu label (designer, to confirm).** Below 640 px the menu item is renamed "Monitoring" too, the same as the top bar. We assume that is what she wants.
