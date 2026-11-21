## Why

`alerts-ui` 6.8 (the count badge on the Alerts nav item) waits for the designer. The designer decided it on 20 Nov 2026. Today an alert that is triggered or can't be checked, or a report whose last scheduled run failed, is visible only on the Alerts page (and an alert in the bell of its widget): from Dashboards or Sources nothing says that something needs attention.

## What Changes

- **Design system:** a `CountBadge`: 16 px high, at least 16 px wide, `space-1` at its sides, fully rounded, `surface-inverse` fill, `text-inverse` digits in `caption` with tabular figures; "99+" from 100; nothing at 0; `aria-hidden`.
- `NavItem` takes `count` and `countLabel`; `TabItem` (of `Tabs`) takes `count` and `countLabel`. Each draws the badge `space-2` after its label; the accessible name is "<label>, <countLabel>" ("Alerts, 3 need attention"). Without a count above 0 the markup is as before.
- **Frontend:** the Alerts nav item counts the enabled alerts that are `triggered` or `error` plus the enabled reports in `error`, that the person can see. On the Alerts page, the Alerts tab carries the alerts' count and the Reports tab the reports' count, so the badge never leads to a tab that looks fine. Counts are read with the list filters (`enabled=true`, `state`) and `limit=100`, when the app opens, every 60 s while the tab is visible, and when it becomes visible again. A `viewer` has no Alerts item: no badge, no request.

## Capabilities

### Modified Capabilities

- `frontend-components`: `CountBadge`, `NavItem` `count`.
- `widget-inspector`: the `Tabs` requirement gets the tab count (keyboard, ARIA and visual rules unchanged).
- `app-navigation`: the Alerts item and the Alerts page tabs carry the counts (the "out of scope" sentence of `alerts-ui` is replaced).

## Impact

`packages/design-system` (`CountBadge.tsx`, `NavItem.tsx`, `Tabs.tsx`, `styles/app-nav.css`, `styles/inspector.css` or a new `count-badge.css`, tests), `packages/storybook` (`AppNav` and `Tabs` stories), `packages/frontend` (`topbar.tsx`, `screens/Alerts.tsx`, a hook for the counts, tests), `docs/design-system.md`, `docs/ui.md`, `CHANGELOG.md`. No API change: `GET /alerts` and `GET /reports` already filter by `state` and `enabled`.
