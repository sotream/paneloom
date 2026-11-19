## 1. Design system

- [ ] 1.1 `inspector.css`, the `.pl-tabs*` block only: `.pl-tabs__list` without `gap`, with the 1 px `border-default` bottom line; `.pl-tabs__tab` with `padding: var(--space-3)`, `height: 40px`, `position: relative`, no negative margin, no border, radius 0 (all four corners `radius-control` only on `:focus-visible`, with the ring and `z-index: 1`); label `text-muted`, `text-default` when selected or hovered; hover `surface-sunken`; the selected indicator as `::after` (2 px, `accent-fill`, full width, `bottom: -1px`, transition of colour only)
- [ ] 1.2 `motion.css`: add `.pl-tabs__tab::after` to the fast-transition selector group (no other change); the reduced-motion rules must cover it (it moves nothing, so the existing rule holds)
- [ ] 1.3 `Tabs.tsx` unchanged (check the diff is empty)

## 2. Tests

- [ ] 2.1 New `test/tabs-css.test.ts`, reading the `.pl-tabs*` rules of `inspector.css` as text: the list has no `gap` and has `border-bottom: 1px solid var(--color-border-default)`; the tab has `padding: var(--space-3)`, `height: 40px`; the selected `::after` is `height: 2px`, `var(--color-accent-fill)`, `left: 0` and `right: 0`; the hover rule uses `var(--color-surface-sunken)` and the tab has no negative margin (the line is not under the fill); the label is `var(--color-text-muted)` and `var(--color-text-default)` when selected or hovered; the tab has no radius except in `:focus-visible` (`var(--radius-control)`); `.pl-tabs__tab::after` is in the motion transition group and the `::after` transitions no moving property; the block has no literal colour and no `opacity`
- [ ] 2.2 `drift.test.ts` and `motion.test.ts` pass unchanged (`motion.test.ts` now also sees the `::after`) (every variable exists in both token sets; no literal colour or opacity outside keyframes; the reduced-motion rules still hold)
- [ ] 2.3 `inspector.test.tsx` passes unchanged: it is the guard that focus, keyboard and ARIA behaviour did not change
- [ ] 2.4 Accessibility CI (axe, both themes) passes for the Tabs stories

## 3. Stories, docs, closing

- [ ] 3.1 `Tabs` story: add a third tab so the row, the hover and the indicator can be seen (both themes)
- [ ] 3.2 `CHANGELOG.md`
- [ ] 3.3 `pnpm check`
