## 1. Design system (designer)

- [ ] 1.1 `CountBadge` (`count`; "99+" from 100; nothing at 0; `aria-hidden`), exported; its CSS (16 high, min 16 wide, `space-1` sides, radius half the height, `surface-inverse`, `text-inverse`, `pl-t-caption`, tabular figures; colours unchanged on hover, selection, focus)
- [ ] 1.2 `NavItem`: `count`, `countLabel`; the badge `space-2` after the label; the name "<label>, <countLabel>" (visually hidden text in the link); markup as before without a count
- [ ] 1.3 `Tabs`: `TabItem.count`, `countLabel`; the same badge and name rule; roles, keys and the indicator unchanged
- [ ] 1.4 Tests: the scenarios of `frontend-components` and `widget-inspector`; `inspector.test.tsx` and `tabs-css.test.ts` pass unchanged; `drift.test.ts` and `contrast.test.ts` pass (`text-inverse` on `surface-inverse` in the contrast pairs, if it is not there)
- [ ] 1.5 Stories: `AppNav` with Alerts at 3 and at 140; `Tabs` with a count on the second tab; both themes
- [ ] 1.6 `docs/design-system.md`, `CHANGELOG.md`

## 2. Frontend (developer)

- [ ] 2.1 A hook for the three counts (filters `enabled=true`, `state`, `limit=100`; on open, every 60 s while visible, on becoming visible, after a pause, resume, delete or run on the Alerts page; keep the last counts on a failed read; nothing for a viewer)
- [ ] 2.2 `SectionLinks`: the Alerts item's `count` (the sum) and `countLabel` ("1 needs attention" / "<n> need attention"), in the bar and in the narrow menu
- [ ] 2.3 `screens/Alerts.tsx`: the Alerts tab's and the Reports tab's `count` and `countLabel`
- [ ] 2.4 Tests: the scenarios of `app-navigation`
- [ ] 2.5 `docs/ui.md`; `alerts-ui` task 6.8 and `alerts-ui-corrections` 4.1 (the badge part) ticked

## 3. Closing

- [ ] 3.1 `pnpm check`
