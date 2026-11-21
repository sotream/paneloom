## 1. Design system

- [ ] 1.1 Rebase `design/dashboard-card-tilt` on a fresh `main` (its commit `02ab371` is the starting point; resolve the cards.css transition tokens, `main` now uses `--motion-duration-hover` for the border and shadow)
- [ ] 1.2 `DashboardCard.tsx` and `cards.css`: the tilt (7°, 2 % growth) from a mouse pointer only, the metallic rim, no lift; the rim and the tilt only with a mouse (the rim not for a pen or touch on a device that also has hover) and without a reduced-motion preference
- [ ] 1.3 `cards.css`: `SourceCard` takes `border-strong` and `shadow-popover` on hover and `focus-ring-canvas` on keyboard focus, with no transform; one shared rule or one comment for the hover language of both cards
- [ ] 1.4 `app-shell.css`: `.pl-card-grid--dashboards` with `space-7` between columns and `space-8` between rows; the Sources grid is unchanged
- [ ] 1.5 Stories: `DashboardCard` hover with the tilt and the rim (forced states), `SourceCard` hover and focus, in both themes; the accessibility check passes
- [ ] 1.6 `cards.css` and `DashboardCard.tsx` (`TILT_MAX`): the literals with no token (7° maximum, 800 px perspective, 2 % growth, 1.5 px rim, gradient stops and mix percentages) become named custom properties, each written once with a comment that no token carries it, like the 1200 px and 320 px; no export tokens, no Figma tokens

## 2. Frontend

- [ ] 2.1 `Dashboards.tsx`: the grid has `pl-card-grid--dashboards`
- [ ] 2.2 `ui.css`: `.screen--page` has `space-8` at its sides and `max-width` of the page plus `2 * space-8`; `space-4` under 640 px stays

## 3. Tests and docs

- [ ] 3.1 Tests: the `cards.css` rules of "One hover language for cards" and "Dashboard card tilt" (including no `translateY(-2px)`), the tilt values from a mouse pointer and none from touch or pen, the `SourceCard` hover with no transform, the literals written once as named properties with the comment, the grid gaps and the page margins (design-system `shell-components`, `helpers.ts` fixture with `space-8`; frontend `dashboards`, `page-transition`, `review-css`)
- [ ] 3.2 Browser checks (with `A11Y_BROWSER`): at 1440 px Dashboards has three columns with 32 px and 48 px gaps and 48 px at its sides, Sources has 24 px gaps and 48 px at its sides; at 639 px `space-4` at the sides; the tilt reaches 7° at a corner and none under reduced motion
- [ ] 3.3 `docs/design-system.md` (`DashboardCard`, `SourceCard` rows), `docs/ui.md` (Dashboards and Sources pages), `CHANGELOG.md`
- [ ] 3.4 `pnpm check`
