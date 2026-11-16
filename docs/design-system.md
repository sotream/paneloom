# Design system

Reference for `@paneloom/design-system` (`packages/design-system`): the React components the renderer and the app use. The designer owns the look; the components are a translation of her Figma file, and every colour, size, radius, space, text style and ring comes from the token variables (see [Tokens and themes](catalog.md#tokens-and-themes)). No value is written twice.

## Using it

```ts
import { Button, IconButton, ShowQuery, WidgetShell } from "@paneloom/design-system";
import "@paneloom/design-system/styles.css"; // after the token CSS, which defines the variables
```

The stylesheet needs the token CSS loaded first. The light theme is `:root`, the dark theme follows `data-theme="dark"` or the visitor's system setting; no component has a dark rule of its own.

## Components

| Component | What it is |
| --- | --- |
| `Button` | Text action. `variant`: `primary` (the one main action of a group), `secondary` (everything else with a frame), `ghost` (quiet, neutral), `danger` (only the confirm button of a destructive dialog: `status-error` fill, `status-error-hover` on hover, `text-on-accent` text, disabled like the primary's disabled; never an inline control, which is a menu item or a plain button; its text contrast is at least 4.5:1 in both themes, tested). `size`: `m` 32 px (widget body, popovers) or `s` 28 px (widget header, filter bar, chart footers). Optional leading `icon`. Label: sentence case, verb first, three words at most. |
| `IconButton` | Icon-only action, 28 x 28. `aria-label` is required and is shown in a `Tooltip`; `tooltip` replaces the tooltip text when it should say more than the name (a pin toggle keeps the name "Pin Title" and says "Pinned: AI won't change this"). `pressed` renders `aria-pressed` for toggles such as Edit and Pin. |
| `PinIcon`, `PinFilledIcon`, `UndoIcon`, `SortDescIcon`, `SortAscIcon`, `MoonIcon`, `SunIcon`, `TrashIcon`, `LinkIcon` | Icons for `IconButton` and `MenuItem`, from Lucide (`pin`, `pin` with a fill, `undo-2`, `moon`, `sun`, `trash-2`, `link`; the theme toggle shows the moon in the light theme and the sun in the dark one), decorative (`aria-hidden`), 16 px. The filled pin differs from the outline in shape, not only in colour. |
| `SegmentedControl` | A `radiogroup` of 2 to 4 short options, one selected. `label` is the visible label and the group's name; `options` are `{ value, label }`. One tab stop (the selected segment), arrows move and select, Home and End go to the ends. Used for a choice that is always visible, such as "Which change is good". |
| `FilterTrigger`, `FilterSelect`, `FilterMultiSelect`, `FilterOption`, `FilterBar` | The dashboard filter. `FilterTrigger` is the 32 px field (the label stays inside the field: "<label>  <value>", chevron; default, hover, focus, open, disabled). `FilterSelect` (a single choice) opens a menu of items with "All" first and a check on the current one: a click, Enter or Space chooses and closes, no footer; select-only combobox (`role="combobox"` on the trigger, `listbox` and `option`, `aria-activedescendant`, focus stays on the trigger), pointer and arrows share one highlight, 8 rows then scroll. `FilterMultiSelect` opens a 280 px non-modal dialog with "Select all" (mixed when partial), a row per value, "Clear" and "Apply"; changes are a draft, Esc, a click outside or Tab out discard it; rows are one tab stop. `FilterSelect` and `FilterMultiSelect` take a `note`: a non-interactive row at the end of the menu (above the footer in the popover), under a divider, in the caption style and subtle text ("Showing first 50 values, A–Z"), that is not an option and describes the list. `FilterOption` draws a count only with `showCount`. `FilterBar` is the 56 px row with the note and "Reset" on the right. `sortValues` orders values alphabetically, numbers by size. |
| `CalendarDay`, `Calendar`, `DateFilterPopover`, `DateRangeFilter`, `dates` | The date filter. `CalendarDay` (40 x 32; kinds `default`, `today`, `outsideData`, `inRange`, `rangeStart`, `rangeEnd`, `rangeSingle`, `blank`). `Calendar`: a month, Monday first, always six rows, `role="grid"` with one tab stop (arrows a day or a week, Home and End the ends of the week, PageUp and PageDown a month, Enter or Space choose); it opens on the month of the chosen range, else of the data's last day, else today's. `DateFilterPopover`: the presets as a listbox (a click applies and closes, a check on the applied one), the calendar, "Data covers ..." and a footer with the summary ("2 – 22 Mar 2026 · 21 days", "Pick an end date"), "Cancel" and "Apply" (disabled until both ends are picked). `DateRangeFilter`: the trigger ("Per widget", a preset's name or the range) and the popover, a non-modal dialog closed by Esc, a click outside and Tab out. `dates`: the pure functions (`presetRange`, `monthGrid`, `rangeText`, `addMonths`, ...); "today" is always a parameter. |
| `ChoiceSource` | A small badge that says who made a choice: `who` is `ai` (the text "AI") or `you` (a filled pin and "You"); `label` replaces the text ("Set by Ana"; the caller builds it). The badge has no role and no `aria-label`: its text is its accessible text and the pin is decorative. A long label is cut with an ellipsis and keeps its full text in `title`. |
| `Menu`, `MenuItem`, `MenuDivider` | A menu button (WAI-ARIA menu button pattern). `Menu` takes `label` (the accessible name, for example "Dashboard actions"), `trigger` (`icon`: a 28 px icon button with "⋯" and a tooltip; `text`: a ghost button with `text` and a chevron, named by its text), `align` (`end` or `start`), an optional `header` (a name, a role: content that is not an action, kept outside the `menu` role) and `tooltip` for a text trigger. The button opens with Enter, Space or ArrowDown (focus on the first item) and ArrowUp (the last); in the menu the arrow keys move and wrap, Home and End go to the ends, a letter goes to the next item that starts with it, Escape closes and returns focus to the button, Tab and a click outside close. Items have `tabindex="-1"` (the menu moves focus), and `MenuItem` is a `button` with `role="menuitem"`, or an `a` when it has `href`. `tone="danger"`: the label and the icon use `status-error` (Delete, with `TrashIcon`). `keepOpen` leaves the menu open after the choice (an item that says "Copied"); `icon` is a leading 16 px icon. `MenuDivider` is a 1 px `border-default` line with `space-1` above and below (`role="separator"`; put it before the danger item, which is always last). The popover has the shadow of `shadow-popover`, 200 to 320 px wide, enters and exits as the filter menus do (`usePresence`, [Motion](#motion)). `defaultOpen` is for stories and tests. |
| `LayoutThumbnail` | The layout of a dashboard as a drawing: an inline SVG, `aria-hidden`, a rounded rectangle per widget at its place on the 12-column grid (`widgets`: `{ x, y, w, h, type }`, as `GET /api/v1/dashboards` returns) with the icon of its component (`KpiCard` Hash, `LineChart` ChartLine, `BarChart` ChartBar, `DataTable` Table2, `Filter` ListFilter; none for an unknown one), `border-strong` on `surface-sunken`, no tint per type, no text and no data. A column is 10 units wide and a row 9; the height follows the last row, between 36 and 81 units. |
| `Tooltip` | A short text above its one child: after 500 ms of hover, at once on keyboard focus, closed on leave, blur and Esc. `role="tooltip"`, `aria-describedby` on the child, no arrow, 24 px high, at most 240 px wide. Empty text renders nothing. |
| `ShowQuery` | Opens the widget's query and source. `label` true: ghost Button with text; false: IconButton for narrow widgets (4 columns or fewer). |
| `KpiCard` | The body of a widget: one value, then the change against the previous period (`Delta`) or a `ThresholdMeter`, and in the default form a `Sparkline`. It fills the shell body and never formats or fetches. `valueTitle` is the exact value of a `value` that was shortened: when it differs from `value` it is the tooltip of the value, which then takes the keyboard focus (shown at once on focus, closed with Esc); otherwise nothing changes. |
| `LineChart`, `LegendItem`, `ChartTooltip` | The body of a widget for a trend: 1 to 4 series over time, a legend or end labels, a partial first or last period, a hover tooltip, an optional threshold. |
| `BarChart`, `BarRow` | The body of a widget: one series as horizontal bars, one `BarRow` per category, largest first, `Other` last. |
| `DataTable`, `TableHeaderCell`, `TableCell` | The body of a widget: a header row and body rows, sortable headers, columns by priority, a note that is always shown. |
| `DataNote` | The line under a chart or table: what was done with the data (folded, cut, sorted) and at most one action. |
| `WidgetShell` | The frame around every widget: header, body, and in some states a footer. It sets `--ring-offset` for the controls inside it. The header icons are in two groups: those that change the view in place (`tableToggle`, "Show as table"; a sort icon will join it) first, then a 1 px `border-default` divider (`role="separator"`, shown only when both groups are present), then Show query and Edit. |

Not a catalog entry: the model never emits these, so they are not part of the dashboard description.

### Interaction

Hover and focus are CSS (`:hover`, `:focus-visible`), not props, so no ring appears after a click. Disabled is the native `disabled` attribute, changes colour only, never opacity, and does not react to hover. Application state is a prop (`pressed`, `selected`); a Figma variant that only describes interaction is CSS.

The focus ring is one shape: a 2 px gap in the colour of the surface behind the control, then a 4 px accent ring. The gap colour is the variable `--ring-offset`, which defaults to the canvas colour. A surface that is not the canvas sets it to its own fill: `WidgetShell` does (`--color-surface-default`), and a popover must set `--color-surface-popover`: `.pl-filter-popover` does (a test keeps it; the Storybook story `Filter / Popover focus` shows the ring of Clear and Apply). Figma has two ring styles only because it cannot read the parent's fill.

### KpiCard

| Prop | Meaning |
| --- | --- |
| `value` | The number as text, formatted by the caller (`format`, `unit`, `decimals`). Never coloured, one line, truncates. |
| `variant` | `default`: big value (`kpi-xl`) and a sparkline. `compact`: smaller value (`kpi-m`), no sparkline. |
| `current`, `previous`, `polarity` | For the change. `polarity` is `higher_is_better`, `lower_is_better` or `neutral` (default): churn going down is favourable. |
| `comparison` | Text for the previous period, for example "vs Sep". |
| `threshold` | `{ limit, max?, unit?, limitText? }`: shows a `ThresholdMeter` instead of the change; needs `current`. The track runs from 0 to `max`: default 100 for the unit `%`; for any other `unit`, `max` is required. A value over `max` stops at 100 % and stays above. |
| `series`, `note` | The sparkline's values (`null` is a missing value: the line breaks) and a note beside the change, for example "no data Aug". |

The component computes everything it shows from these numbers. The change is `(current - previous) / |previous|`, one decimal, signed. No previous period shows "No comparison". A previous of 0 has no percentage, so the signed absolute change is shown with `unit` (for example "+12 vs Sep"). A change under 0.5 % is flat: grey, a right arrow, still signed. Otherwise the colour says good or bad by `polarity` and the arrow says the direction; with polarity `neutral` the colour is grey and the arrow is up or down. The meter is above the limit only when `current` is greater than `limit`; the threshold colour appears only then, and the words say the same. `Delta`, `Sparkline` and `ThresholdMeter` are exported for other components (a table cell uses `Delta` with `showComparison={false}`).

Sizes: the height gives the variant (2 rows `compact`, 3 rows `default`), the width is 3 or 4 columns and 4 is the same card, wider. There is no 2x2.

The pure rules are exported as `computeDelta`, `computeMeter` and `sparklineGeometry`.

### LineChart

A body only: title, period, Show query, Edit and every state come from `WidgetShell`. It draws at explicit `width` and `height` in px (legend, plot and note together; the caller measures its body, text is never scaled) and takes plain data: `series` are `{ name, values, texts }` (a `null` value is missing and breaks the line; `texts` are the values already formatted), `xLabels` are the dates written as "12 Jan", `titles` are the tooltip headers ("Week of 23 Mar"), `formatY` writes a Y tick. At most 4 series are drawn, `data-series-1` to `data-series-4` in order (`size="4x3"` draws one).

The plot starts at x 40 (a 32 px Y tick column and 8 px). At 6x4 (568 × 252) it has a baseline in `border-strong`, four or five gridlines in `data-chart-grid` (the top one at y 8) and five or six Y ticks (`niceScale`: the top is the nearest of 1, 2, 2.5, 5 times a power of ten not below the largest value, so the scale never cuts the data; split in four equal steps when the step is itself round, else five: 47 gives 0, 10 … 50, 80 gives 0, 25 … 100); at 4x3 (360 × 164) two ticks per axis, the top gridline and the baseline. Ticks are `axis` text in `text-subtle`; the first X label is left-aligned at the plot's left edge, the last right-aligned at its right edge and the others centred, thinned to the smallest step at which no two label boxes overlap (`xAxisPlan`; a box is the label's estimated text width plus 8 px, at least 64 px). `xLabels` have no year; `xYears` (one per point, only when the points cross a year) makes the axis write the year on the first shown label and on each shown label whose year differs from the previous one ("29 Dec 2025", "5 Jan 2026"), and the box of such a label is wider. `WidgetShell` `tableToggle` `{ pressed, onClick, label }` is the "Show as table" icon button between Show query and Edit (`Table2`, provisional glyph until the designer draws it). A line is 2 px with round join and cap and no points; a missing value breaks it.

`partial` says which ends are partial: the segment into it is dashed 4 / 3 with no caps, the point is hollow (8 px, a 2 px stroke in the series colour, `surface-default` fill) and is the only point on the line, for every series; `firstNote` and `lastNote` are the tooltip notes ("Partial week · data until 25 Mar"). `labels` is `legend` (a row of `LegendItem`, 20 px high, 8 px above the plot), `end` (the plot 84 px narrower, a 6 × 2 px tick and the name in a 68 px box at each line end, pushed apart to 16 px by `endLabelYs`) or `none`; one series has neither. `threshold` `{ value, label, bad }` (one to four series) draws the wash and hatch on the bad side, a 1 px dashed 3 / 2 line with its label, and a 9 px dot with a 2 px `surface-default` ring on every point of any series strictly beyond it; the lines keep their series colours. A chart with a threshold skips colour slot 2 (ochre, the threshold's family): lines, legend swatches, end ticks and tooltip swatches use `data-series-1`, `-3`, `-4`, `-5` (`seriesSlot`); in the tooltip the values of the series beyond the threshold are in `data-semantic-threshold` (`ChartTooltip` row `breach`) and one note lists their names ("Team B, Team C above target 24 h"; "below" when `bad` is `below`; one series: "Above target 24 h"). `data-semantic-threshold` on the tooltip surface is 5.3:1 light and 6.97:1 dark. `note` is a `DataNote` pinned below the plot.

On hover (or with the keyboard) a 1 px `text-subtle` crosshair marks the nearest point, with no dot on the line, and a `ChartTooltip` card (the Tooltip's surface, border, radius and shadow; names with a swatch left, values right, min 200 px, a header and notes) is placed 8 px from the crosshair by `placeTooltip`: on the side with room, never over the hovered points, inside the plot, covering the least of the lines. The plot is one tab stop: `ArrowLeft`, `ArrowRight`, `Home`, `End` move the crosshair (focus starts at the first point), `Escape` and blur hide it; the tooltip's text is in a polite live region and a visually hidden table holds every value. `initialActive` shows a point first (stories). Colours are token variables only; The series tokens are the designer's export: `data-series-4` is Iris (`#927EEC` light, `#7C54BE` dark) and `data-series-5` is Moss (`#3D8B3A`, `#4E9E49`). Notes from the designer's file, which our converted export does not carry: Moss is used on a LineChart only as the fourth line when a threshold removes slot 2, because it pairs badly with series 2 when lines cross (protan ΔE 3.5); `data-series-6` (Lagoon) is not used on a LineChart, because with series 3 it is nearly identical for deutan viewers when lines cross (ΔE 2.5); `data-semantic-threshold` means "over the threshold".

### BarChart

Plain data in, like `KpiCard`: `rows` are `{ category, value, amount, kind? }`, already sorted largest first with the `other` row last. `value` is the text the caller formatted; `amount` is the number the bar is drawn from. `note` (a `DataNote` props object) is optional and sits 8 px below the rows, pinned to the bottom of the body.

A row is 24 px: the label (112 px, right-aligned, one line, cut with an ellipsis and the full text in a `Tooltip`), a 1 px `border-strong` axis, the bar (`data-series-1`, rounded on the right only) and the value after the bar end (`data` text style, tabular figures; the label has none). An `other` row uses `data-series-context` and a `text-subtle` label. The bar is `aria-hidden`; each row is a list item with the text "category, value".

The bar length is `value / max` of the shown values (`barRatios`; 0 for a value that is not finite or not above 0), set as the custom property `--pl-bar-ratio` on the row and drawn as that ratio times (track - 4 px gap - 64 px for the value). The scale starts at 0, with no ticks or gridlines. A chart whose values are all 0 or less draws no bars and keeps the labels.

`foldOther(items, { top, summable })` sorts largest first and keeps the top N. For a summable measure the rest becomes one `other` row, "Other · M categories", last whatever its value; for any other measure nothing is folded and the caller offers "Show all" in the note. N or fewer categories fold nothing. The input is not changed.

### DataTable

`columns` are `{ field, label, type, priority, polarity? }`: `label` is the header text with the unit after a comma ("MRR, $"), `type` is `text`, `number`, `currency`, `percent`, `date` or `delta`, `priority` is 1 to 3. `rows` are objects by field, already sorted, cut to the rows that fit and formatted: a string, `null` (shows "—"), `{ text, threshold: true }` (a number over its limit: `TriangleAlert` and `data-semantic-threshold`, no fill) or, in a `delta` column, `{ current, previous }` (the `Delta` without the comparison; no previous is the `none` delta). `sort` is the sort the data is in and `onSortChange` receives the next sort: the table never sorts by itself. `summary` and `action` make the `DataNote`, which is always shown, 8 px below the last row and pinned to the bottom; the number of hidden columns is appended ("3 of 3,412 · 4 columns hidden").

Headers are `<th scope="col">` with a button inside; the sorted one has `aria-sort` and an arrow (`ArrowDown` for descending) after the label, and the label colour does not change. Hover and focus colour the whole header cell (`surface-sunken`, `text-default`). Header and body cells are 32 px with `space-2` padding, one line, cut with an ellipsis. Body cells show the full value in a `Tooltip` on hover. A 1 px `border-strong` line is under the header and a 1 px `border-default` line under each row; there is no row hover and no zebra. Number, currency, percent, date and delta columns are right-aligned with tabular figures; the unit lives in the header.

Pure helpers: `visibleRowCount(bodyHeight)` is floor((height - 32 - 8 - 28) / 32), never below 0. `columnWidths(columns, rows, width)` returns the shown columns, a width in px for each and the hidden count. Number, currency, percent, date and delta columns take the width of their content: 7 px per character of the longer of the header label (plus 20 px for the sort arrow) and the formatted values of the rows shown (a delta counts 6 characters), plus 16 px of padding, clamped to 72 to 120 px. Text columns share the rest, the first weighing 2 and the others 1, each at least 120 px. It keeps at most 8 columns and hides columns until the content columns plus 120 px for each text column fit: priority 3, then 2, the rightmost first, never priority 1 for width (only the cap of 8 drops the rightmost priority 1). Spare width goes to the text columns by the same weights, or to the first column when there is no text column, so the table fills its width. `DataTable` uses the `width` it is given; without one it measures its container with `ResizeObserver` and lays out again when the container changes, and where `ResizeObserver` is missing it shows every column at its minimum width. `nextSort(current, field)` is `desc` for a new column and the opposite direction for the sorted one. `sortRows(rows, sort, get)` sorts a copy with missing values last in both directions.

### DataNote

One line of `summary` in `text-subtle`, truncated, and at most one `action`, a `ghost` `Button` of size `s`, right-aligned and always visible. 28 px high, no top border. It is plain text, not a live region.

### WidgetShell

`filterNote` `{ text, reasons }` adds "· <text>" after the period (the note alone without one), in the period's style, as one tab stop with a tooltip of the reasons, one per line, on hover and keyboard focus; the reasons are also its accessible description and the widget is not dimmed. The `Tooltip` takes a "\n" in its text as a new line.

`state` comes from the query lifecycle and is taken as given; the model only ever sets `low_confidence`. `selected` is a boolean that combines with any state.

| State | Body | Footer |
| --- | --- | --- |
| `ready` | the one catalog component given as `body` | none |
| `loading` | progress bar, "Running query" with `elapsed` | none |
| `assembling` | skeleton block; the header shows a skeleton period and no actions | progress: `progress.status`, `progress.current`, `progress.step` |
| `error` | "Query failed", `errorCode` and `errorMessage` as given | Retry |
| `slow` | progress bar, "Still running" with `elapsed` | Cancel query |
| `empty` | `emptyTitle` (default "No rows for this period") and `emptyDetail`; `emptyCentred` centres them in the body | `emptyAction` (default "Widen to last 90 days", `onWiden`) |
| `low_confidence` | the body, in a dashed frame | the `hint`: the assumption the model made |

The shell prints the error strings it is given and never builds them from an error. Size comes from the container; `columns` only chooses the Show query form. Show query is always in the header, never in the footer.

Accessible parts: the title is a heading, level 2 by default and 2 to 4 through `titleLevel`, with the same look. `showQueryLabel` and `editLabel` set the accessible names of the two header buttons (defaults "Show query" and "Edit"), so several widgets on a page can be told apart; `queryOpen` sets `aria-expanded` on Show query (no attribute when not given); `queryDisabled` shows Show query disabled instead of leaving it out (`hasQuery` false still leaves it out). The error state's message block has `role="alert"`; no other state does. `ShowQuery` takes `ariaLabel`, `expanded` and `disabled` in both forms.

Motion of the progress bar and the skeleton: the progress bar slides left to right (1.2 s) and the skeleton shimmer moves left to right (1.5 s, in step across the screen); both are ambient loops and have no motion token. With `prefers-reduced-motion` the shimmer stops and the progress bar stays full width and pulses in opacity over 2 s (a static 30% bar looked like stuck progress). The rest of the motion is in [Motion](#motion).

## Motion

The animations of the `widget-animations` change. Every duration and curve is a motion token (`--motion-duration-fast|base|slow|chart`, `--motion-stagger`, `--motion-ease-standard|enter|exit`); a test (`test/motion.test.ts`) fails on a literal `ms`, `s` or `cubic-bezier(` in a design-system stylesheet, and names the file. The only number without a token is the 1200 ms hold of the highlight, which is `HIGHLIGHT_HOLD_MS` in the canvas code (`packages/frontend/src/canvas/motion.ts`), not in a stylesheet; a looping ambient animation (shimmer, progress bar) is not a transition and is exempt. The keyframes and their classes are in `styles/motion.css`. Nothing delays content: an animation only decorates the appearance of what is already there, and the stagger only offsets the start of widgets that became ready together.

| What | How | Duration, curve |
| --- | --- | --- |
| A widget's content when it is ready (`WidgetShell` `appear="rise"`, `staggerIndex`) | fade and a 4 px rise; widgets ready in the same render start `--motion-stagger` apart in layout order, at most four steps (0, 1, 2, 3, then 3) | base, enter |
| New data after a filter or a refine (`appear="fade"`) | the loading state as before, then a fade, no redraw, no stagger | base, standard |
| Skeleton to content | the skeleton of an assembling widget stays out of the flow and fades out as the content fades in (`.pl-leave`) | base, exit |
| Chart first draw (`LineChart` and `BarChart` `draw`) | the line with its dashed segment is revealed left to right (`clip-path` on the series group); bars grow from the axis (`transform: scaleX`, the bars are horizontal); a table and a KPI only fade in; a KPI value never counts up | chart, standard |
| Sort without a new query | each bar moves to its place (`BarChart`: the inverse shift is set, then removed, so `transform` transitions); no bar changes length | slow, standard |
| Chart and table | cross-fade (`ViewSwap` in the canvas): the old view fades out out of the flow while the new fades in | base |
| Menus and popovers (`FilterSelect`, `FilterMultiSelect`, `DateRangeFilter`, `Menu`) | fade in and move 4 px from the trigger to their place (they open below it, so the shift is upwards-to-place from the trigger side, `--pl-enter-y`); out is opacity only | in: base, enter; out: fast, exit |
| Page change in the app (`RouteView`) | the old content fades out, the new content fades in with a 4 px rise (the same keyframes); the top bar does not animate | out: fast, exit; in: base, enter |
| Theme switch | a cross-fade of the whole page with `document.startViewTransition` (none with reduced motion, or where it does not exist) | base |
| Tooltip | fade in and out, no shift | in: base, enter; out: fast, exit |
| Inspector | slides in from the right; the canvas padding shrinks in step (the one layout animation); leaves with a fade | in: slow, standard; out: fast, exit |
| Dialog and sheet | scale 0.98 to 1 and fade in; the scrim fades in over the same time | slow, enter |
| Highlight of a widget changed through the chat (`WidgetShell` `highlight`) | an `accent-wash` fill over the body: in, held 1200 ms, out; not the selected state (separate attribute, both can be on) | in: base; out: slow |
| Hover, press, focus, checkbox, tab underline | background, border, colour and ring | fast, standard |

Exits keep the element mounted: `usePresence(open)` returns `mounted`, `state` (`open` or `closed`, put on the element as `data-state`), a `ref` and `onAnimationEnd`; the stylesheet starts the exit on `closed` and the hook unmounts the element when its own animation ends (a child's is ignored). Where no animation is attached (a unit test, `animation: none`) it unmounts at once. While a closing inspector is `inert` it neither pulls focus back nor answers Esc, so focus returns to the trigger at once.

The first-draw flag is the canvas's view state of a widget (`useDrawOnce`, a ref, not stored): the first chart mount that has data draws; a new query, a filter, a refine, a sort, a chart to table switch and back, or a resize never draws again. The stagger index is computed, not stored (`staggerSteps`): widgets that have data and no step yet in one render take 0, 1, 2, 3, 3, 3 in layout order; a widget that becomes ready later starts at 0.

**Reduced motion** (`prefers-reduced-motion: reduce`, the designer's point 3): all movement is removed (shifts, scale, draw, growth, slide, bar move, stagger, shimmer) and a state change is an opacity change over `--motion-duration-fast`, not an instant one. Every keyframe animation has its own reduced variant in `motion.css` (a test checks that each has one, and that a variant uses only the opacity keyframes). A sort is a cross-fade: the rows fade out, are placed, fade in. The width of the canvas changes at once and the inspector's content fades in. `styles/reduced-motion.css` forces every transition to `transition-property: opacity` over fast; **so under reduced motion colour, border and ring changes on hover and focus are instant** (the global rule outranks the component's own transition; the owner accepted this). The layout check and the accessibility check run with reduced motion forced on, so animations cannot change a measurement or a contrast.

Stories (`Motion`) are at rest when they open and play on a button.

## Storybook

`pnpm storybook` starts the dev server on `http://127.0.0.1:6006` (loopback only, no browser opened); `pnpm build-storybook` writes a static site to `packages/storybook/storybook-static/` (git-ignored, not published). Both come from the development-only package `@paneloom/storybook`, which nothing depends on and the image does not contain; `pnpm build` skips it and CI does not run it.

- Stories live in `packages/storybook/stories/`, one file per exported component, showing each state. A test fails when a component of `packages/design-system/src/index.ts` has no story file. `computeDelta`, `computeMeter` and `sparklineGeometry` have no story of their own.
- Themes: the toolbar switches light, dark and side by side through the `data-theme` attribute; the first view follows `prefers-color-scheme`. The token CSS is built from `packages/catalog/tokens/export` in `packages/storybook/.storybook/main.ts`, and `styles.css` and the fonts come from the source of the design system. Stories use token variables only (a test rejects colour literals, `font-family` and URLs).
- Each story has a `parameters.design.figma` field with the Figma frame name, shown as a caption. Frame links are not committed yet.
- Offline and private: telemetry, crash reports and update notices are off in `.storybook/main.ts` and in both scripts (`STORYBOOK_DISABLE_TELEMETRY=1`, `--disable-telemetry`); no addon is installed; after `pnpm install` neither command needs the network.

## Open points for the designer

Questions from the spec that her file does not settle. The code takes the simplest reading that matches her 8x5 example; none blocks the work, and each is one line to change.

- A delta cell with no previous period: shows the `Delta`'s own `none` text, "No comparison" (the 8x5 example, row 5), not "new".
- Column widths: the estimate is 7 px per character (Geist 12 px, tabular figures); if the designer's columns look too tight or too loose, the constant `CHAR_WIDTH` in `table.ts` changes. When a table has no text column the first column takes the spare width, so the table fills the widget; she may prefer a narrower table.
- A third click on the sorted column toggles `asc` and `desc` again; it does not return to the order the data came in.
- A value of 0 draws a bar of length 0, with no 1 px stub.
- Body cells and bar labels show their Tooltip on hover only: the text is not a tab stop, to keep 40 cells out of the tab order. Header cells are buttons, so they show it on focus as well.
- The spec says 8 rows fit "when the body height is 340 - 28 - 8 = 304 px", but its formula floor((height - 32 - 8 - 28) / 32) gives 7 for 304 and 8 from 324. The code follows the formula; if 304 should give 8, the height passed is the table area without the note.
- More than 8 priority-1 columns: the cap of 8 wins and the rightmost are dropped.

## Accessibility check

`pnpm --filter @paneloom/storybook a11y` builds Storybook and runs axe-core (WCAG 2.2 A and AA rule sets) over every story in the light and in the dark theme, in a headless Chromium driven by `playwright-core`; CI job `a11y` runs it in the Playwright image of the same version, pinned by digest. Set `A11Y_BROWSER` to a Chromium path to run it locally. It is offline after install: the static build is served from `127.0.0.1`, no browser is downloaded and a request to another origin fails the run. It fails on a violation with no entry in `packages/storybook/a11y/allowlist.json` (story, theme, rule, reason) and on an entry with no violation. A colour or token finding is not fixed in code: it is listed under "Open points for the designer" and allowlisted with a reason that points there (the list is empty now). Any other finding is a code defect and is fixed.

axe-core and `@axe-core/playwright` are MPL-2.0 (file-level copyleft; used unmodified as development dependencies that are not shipped); `playwright-core` is Apache-2.0. All three are pinned to exact versions. What it does not cover: the states a story does not render (a hover tooltip, an open menu), screen-reader and keyboard review by a person, and the frontend app's own pages. axe finds only what a tool can decide, so this is a floor, not a conformance claim.

## Tests

`pnpm --filter @paneloom/design-system test` runs the component tests and the drift test. The drift test fails, naming the variable, when a stylesheet uses a variable that the token CSS does not define; it checks a neutral fixture of the designer's token shape, and the newest export in the local, git-ignored `design-exports/` folder when it is there.

## Fonts

`styles.css` imports `fonts.css`, which declares Geist and Geist Mono (variable `woff2`, weights 100 to 900, `font-display: swap`) from the package's own `src/fonts/` folder; nothing is loaded from the network. The files come unchanged from the npm package `geist` 1.9.0 (SIL OFL 1.1); the licence text, the source and the SHA-256 of each file are in `packages/design-system/src/fonts/`. A test keeps the declared families equal to the family names in the typography tokens and the files equal to the recorded checksums.
