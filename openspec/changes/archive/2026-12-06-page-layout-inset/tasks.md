Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change and no billed run.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation

- [x] 2.1 Token: `--layout-page-inset` in `packages/design-system/src/styles/pending-tokens.css` (`:root` 16px via `--space-4`, 24px from 640, 40px from 1024) with the interim comment; test next to `surface-hover.test.ts` that fails and names the file when `dimension.json` has the token; the drift tests know it. Do not edit the export.
- [x] 2.2 `AppNav`: side padding `var(--layout-page-inset)` (`app-nav.css`); "+ New dashboard" (primary, plus icon) right after the links, `space-7` (32 px) from the last `NavItem`; theme toggle and account stay at the right (`AppNav.tsx`, `topbar.tsx`, narrow icon-only behaviour kept); the canvas screen keeps `space-6`.
- [x] 2.3 Page frame: `.screen--page` and `.screen--tabbed` (`packages/frontend/src/ui/ui.css`) start at the inset, `max-width: var(--layout-max-page)`, no centring; the grids of Dashboards and Sources keep their columns; the source page (View data) is on the same inset, left-aligned, at most 1200 px.
- [x] 2.4 Text line: `-12px` inline margin on the borderless rows and tabs (Alerts, Reports, Webhooks, Activity rows, `SettingsRow`, `Tabs`); borders on the line for the View data table, the Access tokens table, `Select` and `Notice`; no horizontal scroll at 640 px.
- [x] 2.5 `Tabs`: 48 px bar (16 px vertical tab padding), the optional `action` after the `tablist`, outside it; the tabbed block (`fit-content`, min `--layout-max-readable`, max `--layout-max-page`, the line under the tabs spans the block); Activity 1200.
- [x] 2.6 The actions: Reports "New report", Webhooks "Add webhook" (admin, webhooks on), Access tokens "Create token" (opens the form in a `Dialog`), moved from the toolbar row and the intro row into the tab bar; none on General, Data & privacy, Activity, Alerts (no "New alert"), an empty list, webhooks off; the toolbar row of the action removed; intro texts stay above the table. "Create token" opens the existing form in a `Dialog`; the inline form goes.
- [x] 2.6a "Add source" (right edge of the card grid) and the Activity filters (left, above the table) stay toolbar rows.
- [x] 2.6b `EmptyState` centred in its block: under the tabs (min 720, max 1200) on tabbed pages; on Dashboards and Sources the content area from the inset line, max 1200.
- [x] 2.7 Narrow screens: below 640 px the tabs scroll sideways and the action is an icon button with the label as `Tooltip` and `aria-label`.
- [x] 2.8 Stories (`Tabs` with and without an action, narrow), `docs/design-system.md`, `CHANGELOG.md`; `pnpm check`; look for orphaned `cli.js serve` processes after the run.

## 3. Tests (tester agent, from the specs only)

- [x] 3.1 Layout: the left edge of the brand, the first tab, the intro text and the first column are at 40, 24 and 16 px at 1440, 1023 and 639 px; the borderless rows bleed 12 px, bordered tables sit on the line; the canvas keeps `space-6` and the bar does not move between Dashboards and the canvas.
- [x] 3.2 Tab bar: 48 px; the line under the tabs is the block's width (720 min, 1200 max, Activity 1200); the action per tab, none in the five cases (Alerts included); the toolbar row is gone; the arrow keys skip the action; "New dashboard" is right after the links, 32 px from the last `NavItem` and the theme toggle and account are at the right.
- [x] 3.3 Narrow: 400 px, tabs scroll, the action is an icon button named "New report" with a tooltip, no horizontal scroll; run the browser suites with A11Y_BROWSER set.
- [x] 3.4 Empty states centred in the block (Reports at 1440, Dashboards at 1920); "Add source" at the grid's right edge; Activity filters at the left above the table; "Create token" opens a dialog and the tab has no inline form.
