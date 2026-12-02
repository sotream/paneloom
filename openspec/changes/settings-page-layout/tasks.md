Spec first. The code follows in one pull request, one commit per task, with no AI attribution. Archive before `settings-activity-log`.

## 1. Spec

- [ ] 1.1 This change: proposal, design, tasks, delta (spec only)

## 2. Implementation

- [ ] 2.1 `screens/Settings.tsx`: `Screen` in list mode with the hidden `h1` "Settings" and the tabs in the `tabs` slot (as `screens/Alerts.tsx` does); no `PageHeader`; the first tab labelled "General settings" (id `general` unchanged); the tab content as before, 32 px under the tab bar
- [ ] 2.2 Update the frontend tests that look up the visible title "Settings" or the tab "General"; `docs/ui.md` (Settings layout); `CHANGELOG.md`
- [ ] 2.3 `pnpm check`, then the tester browser suites with `A11Y_BROWSER`; look for orphaned `cli.js serve` processes after the run

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 Black-box tests for the changed scenarios of `app-navigation` "Settings tabs", "Page header" and "List page layout"
- [ ] 3.2 Browser at 1920 px: the tab line is as wide as the window, "General settings" starts at the left edge of the 1200 px content, and the tab content is 32 px under the tab bar; no title "Settings" is drawn
- [ ] 3.3 A bug found is an `it.fails("BUG: ...")` test, reported back; no implementation code is changed by the tester
