## 1. Thumbnail

- [x] 1.1 `packages/design-system/src/layout-thumbnail.ts`, `thumbnailCells`: `rows = Math.min(12, Math.max(MIN_ROWS, covered.size))`; after mapping drop cells with `y >= FRAME.h`. Update the doc comment ("a tall one is scaled down").
- [x] 1.2 `packages/design-system/test/layout-thumbnail-cells.test.ts`: fix the 24-row case; add 12 rows (all whole) and 13+ rows (12-row height, a cell crossing `FRAME.h`, none starting below).

## 2. Card

- [x] 2.1 `packages/design-system/src/DashboardCard.tsx`: line 1 = name link or `renaming`, lock (`role="img"`, `aria-label` and `title` "Restricted"), `updated`; lock and time hidden while renaming. Line 2 = source (`MiddleText oneLine overlay`, `title` = full name) and count or warning (texts in the delta; nothing with no widgets). Then `match`. Menu outside `.pl-dcard__thumb`, after the text row in DOM order (link first in tab order).
- [x] 2.2 Same file: time, lock and source wrappers pass click and middle click to the link (see design.md); add `card.clientLeft`/`clientTop` to the tilt box. Delete `dashboardMeta` and its export in `src/index.ts`; rewrite the doc comment.
- [x] 2.3 `packages/design-system/src/styles/cards.css`: card frame; hover and focus ring on `.pl-dcard` (not `.pl-thumb`); `height: 100%` so a grid row is equal; two-line layout with `space-1`; menu absolute at `calc(var(--space-3) + var(--space-2))` top and right, 28 px box, transparent box and icon at rest where `hover: hover`; rename input does not change the height (the `.pl-scard__text > input` trick); warning in `status-warning`. Leave tilt and rim on the thumbnail.
- [x] 2.4 `packages/frontend/src/screens/Dashboards.tsx`, `updated`: `<time dateTime title={"Updated " + fullTime(...)}><span className="sr-only">Updated </span>{relativeTime(...)}</time>`.

## 3. Tests, stories, docs

- [x] 3.1 Update `packages/design-system/test/shell-components.test.tsx` and `packages/frontend/test/dashboards.test.tsx` (and any other non-`tester-` test that fails); cover the warning texts, the lock's name and a click on the time.
- [x] 3.2 `packages/storybook/stories/DashboardCard.stories.tsx` (comments; a "restricted, widgets to fix" story at 320 px with long names) and `LayoutThumbnail.stories.tsx` (a large layout).
- [x] 3.3 `packages/storybook/layout/components.ts`: the thumbnail is no longer 384 x 240; measure card width minus padding and borders, 16:10. Update the message at the end.
- [x] 3.4 `docs/ui.md` (the Dashboards page card, the card marker; while there, leaving the rename field saves, not cancels) and `docs/design-system.md` (`DashboardCard`, `LayoutThumbnail` rows; drop `dashboardMeta`).

## 4. Check

- [x] 4.1 Run the `verify` skill checks including `pnpm -r typecheck` and the storybook layout and a11y checks. Look at the page in light and dark at 320 px: long names, restricted with 2 of 4 to fix, 21 widgets, keyboard focus, touch, reduced motion.
