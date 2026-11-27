Spec first. The code follows in one pull request, one commit per task, with no AI attribution. Archive before `empty-state-illustrations`, `run-history-panel` and `settings-activity-log`.

## 1. Spec

- [ ] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation

- [x] 2.1 `frontend/src/ui/index.tsx` `Screen`: a list-page mode with a visually hidden `h1` (class `pl-sr`) and no drawn `PageHeader`; an optional `tabs` slot (the tab bar) and an optional `toolbar` slot (left and right parts). The `h1` keeps `tabIndex=-1` and the focus after a navigation. Unit test: in list mode the `h1` is in the tree, has the `pl-sr` class, takes focus after a navigation, and no `page-title` text is drawn
- [x] 2.2 Page frame CSS: the full-width tab bar (its bottom line across the window, tabs in the 1200 px container), the toolbar row, and the spacing of "List page layout" (`space-7` above a list or a toolbar row, `space-8` above an empty state, `space-4` from the toolbar row to the list), with token variables only
- [x] 2.3 `screens/Dashboards.tsx`: list mode, no toolbar row
- [x] 2.4 `screens/Sources.tsx`: list mode; "Add source" (admin, at least one source) in the toolbar row's right part; no toolbar row when empty or for a non-admin
- [x] 2.5 `screens/Alerts.tsx`: list mode with the hidden `h1` "Monitoring", the tabs in the tab bar; "New report" in the toolbar row only while there is at least one report; no toolbar row on the Alerts tab
- [x] 2.6 Top bar and narrow menu: the label "Monitoring" (the `countLabel` name becomes "Monitoring, <n> need attention"); `#/alerts` unchanged
- [x] 2.7 Settings: no change (open question 1). Check that `#/settings/*` renders as before
- [x] 2.8 Update the existing frontend and design-system tests that look up the visible titles or "Alerts" as the item name; `docs/ui.md` (page layout); `CHANGELOG.md`
- [x] 2.9 `pnpm check`, then the tester browser suites with `A11Y_BROWSER` (they skip silently without it); look for orphaned `cli.js serve` processes after the run

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 Black-box tests for every scenario of `app-navigation` "List page layout", and the changed scenarios of "Page header", "The Alerts section" and "The Alerts item and tabs count what needs attention"
- [ ] 3.2 `alerts-screens` "The Reports page": "New report" exactly once, empty and with a report; `source-screens` "Sources list and first run" and "Add source": the action in the toolbar row
- [ ] 3.3 Browser measurements at 1440 and 1920 px: 32, 48 and 16 px gaps, the full-width tab line, the tab aligned with the content edge, no horizontal scroll at 320 px
- [ ] 3.4 A bug found is an `it.fails("BUG: ...")` test, reported back; no implementation code is changed by the tester
