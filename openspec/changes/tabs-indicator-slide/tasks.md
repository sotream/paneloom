## 1. Design system

- [ ] 1.1 `Tabs.tsx`: one indicator element in the tab list, positioned and sized from the selected tab (offset and width), re-measured on selection, items and size change; no animation on first render; `aria-hidden`; roles, keys, activation and ids unchanged
- [ ] 1.2 `inspector.css` (`.pl-tabs*` block only): remove the per-tab selected `::after`; style the indicator (2 px, `accent-fill`, `bottom: -1px`); transition of position and width over `motion-duration-base` with `motion-ease-standard`
- [ ] 1.3 `motion.css`: the indicator's slide transition; under `prefers-reduced-motion: reduce` no position/width transition, the colour fade over `motion-duration-fast` stays; drop the now unused `.pl-tabs__tab::after` selector
- [ ] 1.4 `Tabs` story: three tabs of different widths to show the slide, both themes
- [ ] 1.5 `CHANGELOG.md`
- [ ] 1.6 `pnpm check`

## 2. Tests

- [ ] 2.1 Update `test/tabs-css.test.ts` for the single indicator (2 px, `accent-fill`, tokens only, no new token, the base duration and standard easing, no literal colour or `opacity`); `drift.test.ts` and `motion.test.ts` pass
- [ ] 2.2 `inspector.test.tsx` passes unchanged (focus, keyboard, ARIA)
- [ ] 2.3 Accessibility CI (axe, both themes) passes for the Tabs stories
- [ ] 2.4 Tester (black-box, from the spec): the scenarios of "Tabs" for slide, different widths, rapid arrows, first render and reduced motion
