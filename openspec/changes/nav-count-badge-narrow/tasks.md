## 1. Design system

- [ ] 1.1 A dot style for a button's corner (8 px, `accent-fill`, 2 px `surface-default` ring, centred on the top-right corner, `aria-hidden`), from `.pl-chat__unread`, with tokens only
- [ ] 1.2 Story: the Menu button with and without the dot, both themes; `drift.test.ts` and `contrast.test.ts` pass

## 2. Frontend

- [ ] 2.1 `topbar.tsx`: New dashboard icon-only (`plus`, `aria-label` and Tooltip "New dashboard") from 640 to 719 px, with text from 720 px (CSS container or media query, not a second button in the DOM)
- [ ] 2.2 `topbar.tsx`: the Menu button below 640 px shows the dot and the name "Menu, <countLabel>" when the Alerts sum is above 0; plain "Menu" and no dot at 0 or without a job role; the Alerts item inside the open menu keeps its `CountBadge`
- [ ] 2.3 The 640 px breakpoint is unchanged
- [ ] 2.4 Unit tests: the scenarios of `app-navigation` and `app-shell` (names with count 3, count 1, count 0, a viewer)
- [ ] 2.5 Browser checks (with `A11Y_BROWSER`) with "99+" on Alerts: at 640, 680 and 719 px no horizontal page scroll and New dashboard icon-only with its name; at 720 px New dashboard has its text and no overflow; at 639 px the Menu button has the dot and the name "Menu, 99+ need attention", with count 3 "Menu, 3 need attention"; with count 0 no dot and the name "Menu"

## 3. Docs and closing

- [ ] 3.1 `docs/ui.md`, `CHANGELOG.md`
- [ ] 3.2 `pnpm check`
