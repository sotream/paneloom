## Context

Issue: https://github.com/sotream/paneloom/issues/1267. Changes #522 (where hover and the menu live) and builds on #847 (glyphs fit, empty rows close). Figma was not readable for this change; see Open Questions.

## Goals / Non-Goals

Goals: the designer's card and the large-dashboard thumbnail. Non-goals: the dashboard header (keeps "Updated"), the grid, `SourceCard`, the API.

## Decisions

### Designer: the card (#1267)

**Decision.** Frame: `surface-default`, 1 px `border-default`, `radius-widget`, `space-3` padding; the thumbnail (16:10, own border) inside, `space-3` above the text; grid unchanged. Always two lines, `space-1` between. Line 1: name (`title`, one line, end ellipsis), then the lock if restricted (12 px, `text-subtle`); right: update time (`label`, `text-subtle`). Line 2: source (`label`, `text-muted`), cut in the middle with `MiddleText`, full name in the tooltip; right: widget count (`label`, `text-subtle`) or the warning. Time: `relativeTime` without "Updated", never cut; tooltip "Updated 27 Dec 2026, 17:27"; a screen reader hears "Updated 2 h ago"; the dashboard header keeps "Updated". Restricted: only the lock; tooltip and accessible name "Restricted". Warning in place of the count: `triangle-alert` 12 px and "2 of 4 need editing" in `status-warning`; "1 of 31 needs editing"; one widget: "1 widget needs editing". No widgets: nothing at the right of line 2. Search match: a third line, only while a search matched inside widgets, text unchanged; cards of a row take the tallest height. Rename: the input takes line 1 (time and lock hidden), height unchanged, as `SourceCard`. "⋯": top right of the thumbnail, `space-2` from its edges, 28 px, `surface-default`, 1 px `border-default`, on hover and focus, always on touch, outside the tilting layer. Hover and focus: `border-strong`, `shadow-popover`, `focus-ring-canvas` on the card as on `SourceCard`; tilt and rim stay on the thumbnail; frame and text never move; touch and reduced motion as today.

**Why.** The time and the end of the source name are always visible (source names often differ only by a date at their end). Every card has the same height and the times stand in one column, which is how a list sorted by time is read. "Updated" repeats on every card and the default sort already says "Last updated". The frame makes a dashboard and a source one family.

**Rejected.** Three or four lines under the thumbnail: too heavy, empty space in neighbouring cards. Restricted and the warning as labels on the thumbnail: they cover what people recognise. An outline round broken widgets in the thumbnail: on a large dashboard they can be outside the visible part. A clock or history icon instead of "Updated": reads as Version history. "2 weeks ago", "37 days ago": a date is shorter and exact.

### Designer: the thumbnail of a large dashboard (#1267)

**Decision.** Up to 12 rows (after empty rows close): as today, scaled to fit. More: rows at their 12-row-layout height (14.3 px at 384 x 240), from the top, the frame cuts the rest. The drawing runs to the bottom edge with no inset there, so it shows the dashboard goes on. A crossed cell is cut, not shortened; cells wholly below are not drawn. No fade, no "+9": the count is on the card. In code: `rows = clamp(covered.size, 3, 12)` for the scale only, in `thumbnailCells`.

**Why.** With 12 rows a KPI cell is 33 px and keeps label and value, a four-row chart is 69 px; lower, glyphs start to disappear. A usual dashboard (KPI 2, charts 4, table 5 = 11 rows) fits whole. People recognise a dashboard by its top.

**Rejected.** Squeezing everything in (today). A limit by widget count: 12 KPI cards take 6 rows, 12 charts can take 48; height decides.

### Engineering

- The issue has no "Question to Engineer" section.
- 33 and 69 px are drawing units of the 382 x 238 viewBox. Inside the new padding the thumbnail is about 353 x 220 on a 379 px card, so on screen they are about 30 and 64 px. Glyph thresholds work in units, so behaviour is as she described.
- Filter cells with `y < FRAME.h` after layout; the `<svg>` already clips. `placeholderCells` (6 rows) is unaffected.
- `DashboardCard` props do not change. The app passes `updated` as `<time dateTime title="Updated ...">` with an `sr-only` "Updated " inside. `dashboardMeta` has no other user and is deleted.
- Tooltips are native `title`: the codebase uses it for cut names and "Relative time" already keeps the date there. No new tab stops.
- The stretched link covers the card, so the time, lock and source wrappers sit above it (`position: relative; z-index: 1`) to get hover. Their click is passed to the link (`linkRef.click()`); Ctrl, Cmd and middle click use `window.open(href, "_blank", "noopener")`. Rejected: extra `<a>` wrappers, which add links a screen reader reads. Lost: the browser's context menu on those three spots.
- The source uses `MiddleText oneLine overlay` (whole name stays in the DOM for search, tests and screen readers), with `--pl-cut-color: var(--color-text-muted)`.
- `status-warning` text on `surface-default` measures 4.9:1 light and 7.7:1 dark, so it passes text contrast.
- Tilt maths: the thumbnail's offsets are from the card's padding edge, so add `card.clientLeft` / `clientTop` for the new border.

## Risks / Trade-offs

- [Tester-owned tests assert the old card] -> the tester updates `tester-*` files from the delta; the implementation PR does not.
- [`Dashboards page` and `Layout thumbnail` bodies are split to stay short] -> scenario names are all kept.

## Open Questions (Figma not read; defaults above apply)

- Gaps inside line 1 and line 2. Default: `space-1` name to lock, `space-2` before the right column.
- Tooltip style for time, lock and source. Default: the browser's `title`, not the design-system `Tooltip`; keyboard users cannot open it (as today).
- The "⋯" at rest and on its own hover. Default: fully invisible (box and icon) until card hover or focus; the icon goes `icon-muted` to `icon-default`.
- The source tooltip always or only when cut. Default: always.
- `LayoutThumbnail content=large`, "DashboardCard states", dark theme. Default: the text above; the designer checks the built app.
