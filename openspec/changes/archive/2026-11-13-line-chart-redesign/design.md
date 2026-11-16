## Context (verified in the repository and in Figma)

- Figma (read with the Figma tools): the component description of `LineChart` 314:2585, its variants 309:2299, 314:2491, 316:2710, 318:2724, 319:2824, `LegendItem` 313:2482, `ChartThreshold` 316:2609, and a render of the variants. The numbers below come from that description and the variant code.
- `packages/design-system` has no line chart; `BarChart`, `DataTable`, `DataNote`, `Tooltip`, `Sparkline` exist, with stylesheets in `src/styles/` and tokens only.
- `packages/frontend/src/charts/Charts.tsx` draws the line chart itself (600 × 300 viewBox, `data-series-1..5`, dash patterns, a legend when `showLegend` or several measures, a "Show as table" toggle, which stays). `categoryText` formats the x labels.
- The catalog allows 1 to 4 measures and exactly one time dimension with a bucket for a `LineChart`; `lineChartProps` is `title`, `yFormat`, `showLegend`, `variant` (`default`, `area`).
- `packages/model/src/catalog-description.ts` builds the prompt's component list from the props schema: every prop of `lineChartProps` appears in the prompt.
- Run result `partialBuckets` `{ first, last }` (`run-extras.ts`) comes from the data's first and last day (`n_min`, `n_max`) for a week, month, quarter or year bucket; hour and day buckets are false. The values are not in the result today.
- Tokens: `packages/catalog/tokens/export/data.{light,dark}.json` already hold `data-series-1…6`, `data-semantic-threshold`, `data-threshold-wash`, `data-threshold-hatch`, `data-chart-grid`; `color-surface-popover`, `effect-shadow-popover` and `dimension-radius-mark` exist. The export README says the files are the designer's, replaced as a whole, never edited by hand.

## Decisions

### 1. Tokens and the series 4 and 5 swap

1. Everything the design uses already has a token except the new values of series 4 and 5, so no token is added. The swap (4 violet, 5 green) arrives only with a new export of `data.light.json` and `data.dark.json`. **What is needed:** the designer re-exports the `data` collection (light and dark) from the Figma file; one pull request replaces the two files unchanged (`README.md` of the export, "To update, replace these files with a new export in one pull request") and `pnpm --filter @paneloom/catalog build:tokens` produces the CSS; the drift and contrast tests then run on the new values. The renderer refers to `var(--data-series-N)` only, so it needs no change. Until then series 4 is green and 5 violet; a line chart's 4th line changes colour when the export lands, which is the intended change.
2. A line chart draws at most 4 series, `data-series-1` to `data-series-4`, in series order, never by rank; a filter that hides a series does not repaint the others.

### 2. The 5th and later series: drop with a note, not "Other"

3. The catalog already limits a `LineChart` to 4 measures, so the cap only guards stored or migrated data. The renderer **draws the first 4 and the frontend adds a `DataNote`** "Showing 4 of 6 series". It does not fold the rest into "Other": the measures of a line chart may be averages, ratios or percentages, which cannot be summed (the rule `BarChart` keeps with `summable`), and an "Other" line would be a number nobody asked for. A separate chart is the person's choice (Refine).

### 3. The threshold: design system only, no contract prop

4. **Decision: keep the threshold in the design system only.** The design system's `LineChart` takes `threshold` `{ value, label, bad: "above" | "below" }`; the dashboard contract (`lineChartProps`) does not get one. Reason: the prompt's component list is generated from the props schema, so any new prop in the schema, even an optional one the validator accepts, appears in the prompt and would need an eval and a billed run, which this change must not need; hiding one prop from the generator would be a prompt-code change of its own. Nothing can set a threshold today (the model is not asked to, there is no Settings field), so a contract field would be dead surface. When a source exists (a person-set Settings field, or a dashboard value only a person edits) a later change adds `props.threshold` to the contract, the prompt exclusion if wanted, the migration and the frontend wiring, and the design system needs nothing new.
5. The threshold variant is for **one series** (the design shows one). With more than one series the design system does not draw a threshold (the dot of a breach would hide which line breached).

### 4. Labels: none, legend or end

6. The frontend measures the widget body and chooses: **one series: none** (the widget title names it); **two to four series: `end` when the body is at least 560 px wide, otherwise `legend`**; **4x3 (body shorter than 200 px): one series**, the first, with a `DataNote` "Showing 1 of N series" when there are more, because neither a legend nor end labels fit. `showLegend` stays in the contract (removing it changes the prompt and needs a migration) and no longer changes anything: the labels follow the series count and the width, and the description in `docs/catalog.md` says so. A name too long for the end label's 68 px box is cut with an ellipsis (the tooltip and the text alternative have the full name).

### 5. The component and its size

7. `LineChart` is a body only: title, period, Show query, Edit and every state come from `WidgetShell`. It takes explicit `width` and `height` in px (the frontend measures the body with a `ResizeObserver`; stories and tests pass the two design sizes). It does not use `viewBox` scaling, so text is never scaled.
8. **Plot geometry** (from the design): the Y tick column is 32 px right-aligned plus 8 px, so the plot starts at x = 40; the X tick row is 14 px high and sits 6 px below the baseline, the baseline is 19 px above the bottom; the plot's top gridline is at y = 8. At 6x4: the baseline at 0 and four gridlines (five Y ticks: 0 and four steps of a nice scale). At 4x3: two Y ticks (0 and max), the top gridline and the baseline only, two X ticks (the first and the last). A legend row is 20 px high with 8 px to the plot. End labels narrow the plot by 84 px.
9. **Ticks and dates.** Tick text uses the `axis` style (11 px) in `text-subtle`; a Y tick is centred on its gridline. X labels are dates as "12 Jan" (day, short month), never ISO: a `day`, `week` or `hour` bucket "12 Jan", a `month` "Jan", a `quarter` "Q1", a `year` "2026"; when the shown range crosses a calendar year the year is added ("12 Jan 2026", "Jan 2026"). The first label is left-aligned at the plot's left edge and the last right-aligned at its right edge; the others are centred on their point. Labels are thinned to every k-th point, the largest step with no two label boxes (64 px) overlapping, the last label always shown, the others dropped when they would touch it. A missing value breaks the line: no bridge and no marker.
10. **Line:** 2 px, round join and cap, no points; one `data-series-N` colour per series. Text never takes a series colour.

### 6. The partial bucket

11. The run result's `partialBuckets` says which end is cut (`first`, `last`) and now its dates `from` (the first day of the filtered data) and `until` (the last day), ISO days in UTC. For every series: the segment into the cut point is dashed 4 / 3 with no caps (3 / 2 reads as dots at 2 px), the point is hollow (8 px, a 2 px stroke in the series colour inside, `surface-default` fill) and it is the only point drawn on the line. If both ends are cut, both get this.
12. The tooltip on a partial point has the note "Partial <bucket> · data until <date>" for the last period and "Partial <bucket> · data from <date>" for the first one (the bucket word follows the bucket: week, month, quarter, year; the date as "25 Mar"). The `DataNote` keeps saying it in words, with the dates (see the `data-notes` delta).

### 7. The tooltip

13. **Crosshair:** a 1 px line in `text-subtle` over the plot height at the hovered point (the point nearest to the pointer by x); no hover dot on the line; a partial point stays hollow.
14. **Card:** the Tooltip container's tokens (`surface-popover`, `border-strong`, `radius-control`, `shadow-popover`); a header in `axis` / `text-subtle` ("Week of 23 Mar"), then rows in two columns: names left (an 8 px swatch in `radius-mark` and the series name in `label` / `text-muted`), values right (`label` / `text-default`, tabular numbers), one row per series in legend order; an optional note at the bottom (`axis` / `text-subtle`: the partial note, or "Above target 24 h"). Padding `space-3` / `space-2`, rows `space-1` apart, minimum width 200 px, otherwise the width of its content, never wider than the plot.
15. **Placement:** 8 px from the crosshair, on the side with room, never over a hovered point, inside the plot. Candidates are the right and the left side of the crosshair, each at heights stepped by 8 px from the plot's top to its bottom; a candidate is dropped when it leaves the plot or covers a hovered point (a 9 px box around it) and the one that covers the least of the lines (sampled along each polyline) wins, ties by right side, then by top. A pure function does this so it is tested without a DOM.
16. **Keyboard.** The plot is one tab stop (`tabindex="0"`, `role="group"` with a label naming the chart). `ArrowLeft` and `ArrowRight` move the crosshair between points, `Home` and `End` go to the first and last, `Escape` hides the tooltip, a blur hides it. The tooltip's text is exposed through a polite live region ("Week of 23 Feb: LinkedIn 15, Website 8, Referral 4. Partial week · data until 25 Mar"). A visually hidden table with the same values is the text alternative for the chart (rows are points, columns are series); it is separate from the visible "Show as table" toggle, which stays (decision 21).
17. The tooltip is pointer- and keyboard-driven only: it is not a `role="tooltip"` bound to one focusable element, because the plot is one widget. Focus rings follow the existing rule (`focus-visible`).

### 8. The threshold

18. One `ChartThreshold` under the series and over the grid, from the plot top down to the limit (the bad side above; flipped, from the limit down to the baseline, when lower is bad): `data-threshold-wash` fill with a 135° hatch of `data-threshold-hatch` (1 px every 5), a 1 px line in `data-semantic-threshold` dashed 3 / 2, and a label in `axis` / `data-semantic-threshold` at the plot's left + 6 and 16 above the line, saying what the line is ("Target 24 h").
19. A point strictly beyond the limit on the bad side is a **breach**: a 9 px dot in `data-semantic-threshold` with a 2 px ring in `surface-default`; the line keeps the series colour. The tooltip note says why: "Above target 24 h" (the bad side word, then the label with its first letter lower-cased).

### 9. End labels

20. At each line's last point, a 6 × 2 tick in the series colour at plot right + 6, and the series name (`axis` / `text-default`, a 68 px box, ellipsis) at plot right + 16, centred on the last point's y. Labels closer than 16 px are pushed apart: sorted by y, each at least 16 px below the one above, shifted back up as a block when the last would pass the plot's bottom. The tick stays on the line end.

### 10. Frontend

21. `LineChart` in `canvas/widgets.tsx` renders the design-system `LineChart` with the series from the run result (the measure columns, at most 4), the x labels from the time dimension and its bucket, `yFormat` and the currency for the Y ticks and the tooltip values (the existing `formatValue`), the partial facts and a `DataNote` (the partial note, the cap note). `Charts.tsx` loses its line chart, the series colours and dash patterns, and the legend; `BarChart` there was already replaced. The visible "Show as table" toggle **stays**: it is an existing feature that helps sighted keyboard and low-vision users and anyone who wants the numbers, and the designer drew the chart body, not the widget chrome, so she has not decided to remove it. It remains the frontend's own link-style button above the chart, unchanged (view-only, not saved); in table view the chart is replaced by the existing table of the result's columns. Its placement in the new design is an open question. The data notes of `data-quality-notes` stay as they are.
22. Light and dark: only token variables, nothing else is written twice; both themes are checked in Storybook (the six frames of the design, light and dark).

## Risks / Trade-offs

- A narrower legend/end rule by width (560 px) is a guess that a real dashboard may refine; the rule is one pure function.
- The toggle above the chart is not in the Figma frames (they show the body only), so its look may change when the designer places it.
- The dashed segment and the hollow point depend on `partialBuckets`; a chart with an hour or day bucket never shows them.
- Dropping a 5th series with a note hides data by design; the catalog's limit of 4 means it should never happen.

## Open questions

- Confirm with the designer: where "Show as table" goes in the new design (it stays as it is today until she decides); the year in the axis labels when the range crosses a year; the first-period wording "data from"; `variant: "area"` with no visual effect until she delivers one; the 4x3 behaviour for several series (first series and a note).
