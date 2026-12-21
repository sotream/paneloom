Spec first, then the code in its own commit. No AI attribution. Run `pnpm -r typecheck` (vitest does not typecheck). The tester group is black-box and written from the spec only; do not edit `tester-*` files.

## 1. Spec

- [x] 1.1 This change: proposal, design and the deltas of `canvas`, `kpi-card`, `data-notes`, `line-chart`, `bar-chart`, `data-table`

## 2. Implementer tasks

Implement after the stacked-note change of #1106 has merged (the notes block geometry: 28 px, then 20 px each). Order: 2.1, then 2.2 to 2.4 (any order), then 2.5.

- [x] 2.1 `packages/frontend/src/canvas/canvas.css`: `.widget > .pl-shell` takes the box's height (`flex: 1; min-height: 0; height: 100%`), not `height: auto`. Keep `overflow: clip` on the shell and body for the corners; every part below is sized so it cuts nothing. A pure helper (in `@paneloom/design-system`, next to `visibleBarCount`) computes the notes block height of `n` notes and says whether they collapse for a given body height and minimum; the three widgets and the tests use it.
- [x] 2.2 `LineChart` in the canvas: the chart's `height` is the body height less the notes block; collapse to one `DataNote` below 96 px with the joined text and a tooltip (focusable, `aria-describedby`; reuse `Tooltip`, do not write a second one). `noted--fill` / `.data-notes` carry the notes outside the chart's box.
- [x] 2.3 `BarChart`: `BAR_NOTE_HEIGHT` becomes a function of the number of notes; `visibleBarCount` takes the notes block; collapse when fewer than 2 rows are left. Update `bars.ts` tests.
- [x] 2.4 `DataTable`: every row in one `ScrollArea` with a sticky header (no "Show all", no "Show fewer"); its height is the body less the notes block (the table's own "N rows" note is one of the notes); the notes stay outside the `ScrollArea`; collapse under 64 px.
- [x] 2.5 `KpiCard`: props `notes` (the old `note` stays as `[note]`) and `lowConfidence`; one line in the change row (badge first, notes after, " · ", ellipsis), `Tooltip` as in the spec, a tab stop when it has a badge or is cut. `canvas/index.tsx` passes every note, not `notes[0]`, and `lowConfidence` for a low-confidence widget; the shell draws no footer hint for a `low_confidence` KPI. Styles use token variables only (the drift test covers them).
- [x] 2.6 Implementer tests (unit): the helper (0, 1, 2, 3 notes; collapse points 96 px, 64 px, 2 rows), `KpiCard` line (badge first, join, tab stop rule, tooltip text), `canvas.test.tsx` (the shell's height equals the box's with and without notes).
- [x] 2.7 Storybook (`packages/storybook/stories`, `frame.tsx`): stories `Frame` for a `LineChart` 4 × 3 and 6 × 4 with two notes, a `DataTable` 6 × 4 with two notes, a `KpiCard` 3 × 2 with a badge and two notes, and the narrow KPI (207 px), in light and dark.
- [x] 2.8 `packages/storybook/layout/run.ts`: the layout check, for every story above, asserts that the shell is exactly the frame's height; that no descendant box (notes, plot, rows, badge line) goes outside the shell's box or past its bottom padding; that a `.pl-shell__body` has `scrollHeight` at most `clientHeight`; that the notes' boxes are fully inside the body and not overlapped by the chart or the table; and that the collapse appears exactly under the minimums of the spec.
- [x] 2.9 `pnpm -r typecheck`, `pnpm check` and the Storybook layout and a11y suites are green.

## 3. Black-box tester tasks

From the spec only; no source reading.

- [ ] 3.1 Browser, a dashboard with a 6 × 4 `LineChart` with two notes, a 12 × 5 `DataTable` with 40 rows and two notes, and a 3 × 2 `KpiCard` in `low_confidence` with two notes, at canvas widths 1040, 880 (inspector open) and 400: for every widget, its box height equals `h × 72 + (h − 1) × 16`.
- [ ] 3.2 Same dashboard: for every pair of neighbouring lines, the bottom of each widget's box is at least 16 px above the top of the next line's boxes (`getBoundingClientRect`), so no widget box overlaps the next row, and the page's order of boxes is the reading order.
- [ ] 3.3 Same dashboard (the body is box − 86: 74, 162, 250, 338 px for 2, 3, 4, 5 rows, less 44 px more in `low_confidence` with a one-line footer hint): every note is fully visible, with its box inside the widget's body box and at least 20 px above the widget's bottom edge, not covered by the chart or the table (`elementFromPoint` at the four corners of each note returns the note or its child), and no body has `scrollHeight` above `clientHeight` except the table's scroll area.
- [ ] 3.4 Chart: with two notes the 6 × 4 plot is 194 px (214 px with one note, 250 px with none) and shorter than with none or one, and the widget keeps its height; with a filter that changes the notes from two to none, the boxes of all widgets stay the same.
- [ ] 3.5 Table: the 12 × 5 table with 40 rows and two notes (its own "40 rows" and a data note) has a 282 px scroll area with every row in it and a sticky header, and no "Show all" or "Show fewer" exists; scroll the body to the last row; both notes stay in place and whole.
- [ ] 3.6 KPI: the badge and the notes are one line (a single line box, text height of one line), the card is 160 px high, no footer hint exists; the line shows an ellipsis at 207 px; Tab reaches the line, the tooltip lists the hint and each note on its own line, Esc closes it, and a screen reader name check (accessibility tree) finds "Low confidence" and every note whole.
- [ ] 3.7 Collapse: a 4 × 3 chart in `low_confidence` with two notes and a one-line footer hint shows one 28 px note line with a tooltip and an 82 px plot; with a hint that wraps to two lines the plot takes what is left (66 px); drag it to 4 × 4 and the notes separate again, the chart grows to 150 px (106 px at 4 × 3 without `low_confidence`).
- [ ] 3.9 Bar chart: a 6 × 4 `BarChart` with 12 categories and two data notes shows 5 rows (floor((194 − 36) / 28)) and the fold note "Top 5 of 12 categories" under them, then the two data notes whole.
- [ ] 3.8 Browser tester suites with `A11Y_BROWSER`, and the Storybook layout and a11y suites, pass; no orphan `cli.js serve` is left.

## 4. Checks

- [ ] 4.1 `pnpm check` is green (through `heavy.sh`).
- [ ] 4.2 Storybook layout suite passes (`layout/run.ts`) with the new stories.
