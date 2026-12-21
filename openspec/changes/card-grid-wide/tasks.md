## 1. Implementer tasks

Do not edit `tester-*` files. Run `pnpm -r typecheck` (vitest does not typecheck). Update every test that pins an old value (three columns at 1440, the 1200 px frame of the two pages) and report `tester-*` files you cannot edit.

- [x] 1.1 `packages/design-system/src/styles/app-shell.css`: the grid rule of design decision 2 (`--pl-card-gap`, `--pl-card-columns-max: 5` with a comment that no token carries it, the column minimum from `--pl-card-min`); `.pl-card-grid--dashboards` sets `--pl-card-gap: var(--space-7)` and keeps `row-gap: var(--space-8)`; Sources keeps `space-6`. Check by hand that five columns appear at 1920 and that 1440 gives 3 and 4.
- [ ] 1.2 `packages/frontend/src/ui/index.tsx` and `ui.css`: `Screen` gets `width="wide"` (padding of `page`, `max-width: none`, `margin-inline: 0`); update the doc comment. `Dashboards.tsx` and `Sources.tsx` use `wide`; Settings, Monitoring, the source page and not-found keep `page`. `1200px` still appears once.
- [ ] 1.3 Storybook layout check, `packages/storybook/layout/components.ts`: keep `GRID_WIDTHS` for the 1200 px stories (their `InTheGrid` stories stay `layout-max-page` wide), and add a story `WideGrid` for each card (`width: 100%`) with checks at the story widths 1024, 1280, 1440, 1920 and 2560 (the story has 20 px padding at each side: give the story widths the same room as the page, or measure the grid's own width and compute the expected count from it with the formula of design.md). Expect the counts and card widths of the table in design.md, and no horizontal scroll at 320 px.
- [x] 1.4 Update the comments that say "three of 384 in the 1200 page" (`app-shell.css`, `DashboardCard.stories.tsx`, `components.ts`) to say what is now true.
- [x] 1.5 `docs/` and `CHANGELOG.md`: one line each if the docs describe the page width.
- [ ] 1.6 Run `pnpm -r typecheck`, the frontend and design-system tests of the touched files, and `pnpm layout`.

## 2. Black-box tester tasks

Written from the delta specs only, with a Chromium (`A11Y_BROWSER`); hide scrollbars or use overlay scrollbars so that the window is the layout width.

- [ ] 2.1 Dashboards with 10 dashboards: at windows of 1024, 1280, 1440, 1920 and 2560 px count the distinct left edges of the cards: 2, 3, 3, 5, 5. Card width at 1280: 378.67 px; at 2560: 470.4 px; column gap 32 px, row gap 48 px.
- [ ] 2.2 Sources with 10 sources at the same widths: 2, 3, 4, 5, 5. Card width at 1440: 322 px; at 1280: 384 px; gap 24 px both ways.
- [ ] 2.3 At each width: the left edge of the grid, the toolbar row and the first card is 40 px from the window's left edge; the right edge of the grid is 40 px from the right edge; no horizontal scroll.
- [ ] 2.4 At 800 px two columns and at 600 px one on both pages; at 320 px one column that fits the window with no horizontal scroll.
- [ ] 2.5 At 1920 px: the empty Dashboards page and the empty Sources page are centred between 40 px and 1880 px; "No dashboards found" (a search with no hit) is centred between the insets.
- [ ] 2.6 Unchanged: at 2560 px Settings General is at most 720 px wide, the Monitoring table at most 960 px, the source page content at most 1200 px, all from 40 px.
- [ ] 2.7 Search `1200px` in the design-system and frontend stylesheets: it appears once.
