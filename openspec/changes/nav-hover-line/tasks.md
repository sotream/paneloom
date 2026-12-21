## 1. Spec

- [x] 1.1 This change: proposal, design and the deltas of `app-navigation`, `widget-inspector` and `theme-tokens`

## 2. Implementer tasks

Spec first, code in its own commit. Tokens only (the drift test covers literals); no new token. Implement on top of #1205 if it has merged, otherwise on `main`: the rule does not depend on the first tab's geometry.

- [ ] 2.1 `packages/design-system/src/styles/app-nav.css`: in `.pl-nav-item` remove `border-radius: var(--radius-control)` and add `transition: color var(--motion-duration-hover) var(--motion-ease-standard), background-color var(--motion-duration-hover) var(--motion-ease-standard)`. Replace the hover rule with
  `.pl-nav-item:hover { background-color: var(--color-surface-hover); }` and keep `.pl-nav-item:hover, .pl-nav-item[aria-current="page"] { color: var(--color-text-default); }`. Add
  `.pl-nav-item::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: var(--border-width-emphasis); background-color: transparent; pointer-events: none; transition: background-color var(--motion-duration-hover) var(--motion-ease-standard); }`
  `.pl-nav-item:hover::after { background-color: var(--color-border-strong); }`.
  Give `.pl-nav-item__line` and `.pl-appnav__line` `z-index: 1` so the accent line covers the hover line. Update the comment above `.pl-nav-item`.
- [ ] 2.2 `packages/design-system/src/styles/inspector.css`: keep `.pl-tabs__tab:hover { background-color: var(--color-surface-hover); color: var(--color-text-default); }`; add `transition: color ..., background-color ...` (hover duration, standard ease) to `.pl-tabs__tab`; add
  `.pl-tabs__tab::after { content: ""; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background-color: transparent; pointer-events: none; transition: background-color var(--motion-duration-hover) var(--motion-ease-standard); }`
  `.pl-tabs__tab:hover::after { background-color: var(--color-border-strong); }`
  and in the `max-width: 639px` block `.pl-tabs__tab::after { bottom: 0; }`. The 2 px is written `2px`, as the indicator does. The indicator stays `z-index: 2`, so it covers the hover line on the selected tab.
- [ ] 2.3 Check the theme-tokens selector list test (`packages/frontend/test/theme.test.ts` / catalog tests that read the list of "surface-hover is the hover and focus fill"): add `.pl-nav-item:hover` to what they expect, without editing `tester-*` files; if a tester file fails, report it, do not edit it.
- [ ] 2.4 Storybook (`packages/storybook/stories/NavItem.stories.tsx`, `AppNav.stories.tsx`, `Tabs.stories.tsx`): forced-hover stories (`.force-hover .pl-nav-item`, `.force-hover .pl-tabs__tab` using the same rules as the real `:hover`) for: a hovered link and a hovered current link in `AppNav`; a hovered unselected tab and a hovered selected tab in `Tabs` (page variant, with the first tab at 12 px padding and -12 px list margin if #1205 has merged); each in light and dark.
- [ ] 2.5 Layout check (`packages/storybook/layout/run.ts`): for the stories of 2.4, assert that the hovered link's box has the same width as unhovered; the `::after` of a hovered link is 2 px high on the bar's bottom edge and as wide as the link; on a hovered tab the `::after` is 2 px high, ends 1 px below the tab's box (0 px below 640 px), and is as wide as the tab; the computed `background-color` of the fill is `color-surface-hover` and of the line `color-border-strong` in both themes; on the current link and the selected tab the accent line is above the hover line (`elementFromPoint` at the line's centre returns the accent element).
- [ ] 2.6 Implementer tests (unit/CSS): the rules above exist with token variables only; the line's transition names `motion-duration-hover`; no `transform`, `width` or `animation` in the line's rules.
- [ ] 2.7 `pnpm -r typecheck`, `pnpm check` and the Storybook layout and a11y suites are green.

## 3. Black-box tester tasks

From the spec only; no source reading. Real browser (set `A11Y_BROWSER`; the suites skip silently without it), at 1440 px, light and dark theme.

- [ ] 3.1 Top bar, an unselected link (Sources on `#/dashboards`): before hover it has no fill and a transparent bottom line; with the pointer over it the computed background is `#f0e7dc` (light) and `#2D2E32` (dark), its border radius is 0, its box is 56 px high, and the label colour is `text-default`; its width is the same before and during hover.
- [ ] 3.2 Same link: a 2 px line of `border-strong` (`#beb0a2` light, `#4A4B50` dark) at the bar's bottom edge, as wide as the link (sample pixels with `getComputedStyle(el, "::after")` and a screenshot: the bottom 2 rows of the link's box are `border-strong`, the row above is the fill).
- [ ] 3.3 The current link (Dashboards on `#/dashboards`): hover it; the bottom 2 px are `accent-fill` (`#d4401a`, `#FF6A3D`), no `border-strong` pixel shows on its bottom edge, the fill is `surface-hover`, `aria-current="page"` is still set; moving off restores the unhovered look.
- [ ] 3.4 Page tabs (Reports under Monitoring, `#/alerts/reports`): hover an unselected tab; fill `surface-hover` over the tab's full 48 px height, radius 0, a 2 px `border-strong` line on its bottom edge over the row's 1 px line (the row's line is not visible under the hovered tab), the label `text-default`; the other tabs show only the 1 px `border-default` line.
- [ ] 3.5 Selected tab: hover it; the 2 px `accent-fill` indicator covers the hover line, the fill shows, and no `border-strong` pixel is on the bottom edge under it. Hover the first tab: the fill starts at the tab's box left edge (12 px left of its text if #1205 has merged) and the label does not move.
- [ ] 3.6 Reduced motion (`prefers-reduced-motion: reduce`, emulated): on a link and on a tab, hover in and out; the line's box never changes position or size between frames (sample `getBoundingClientRect` of the host and the pseudo's computed `transform`, `width` and `height`), it is `border-strong` once the transition ends, and the moving accent line still fades as before when the current link changes.
- [ ] 3.7 Timing: with motion allowed, the line's and the fill's colour change over the hover duration (the computed `transition-duration` of the line equals that of the link's `color`).
- [ ] 3.8 Keyboard: Tab to a link and to a tab; the focus ring is unchanged (2 px `text-default` inset on the link, the `focus-ring-surface` ring on the tab) and no hover line shows without the pointer; below 640 px the tab list scrolls and the hover line is on the tab's bottom edge inside the scroll box.
