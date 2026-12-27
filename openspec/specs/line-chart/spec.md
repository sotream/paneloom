# line-chart Specification

## Purpose
TBD - created by archiving change line-chart-redesign. Update Purpose after archive.

## Requirements

### Requirement: LineChart plot, axes and lines

`LineChart` SHALL render the body of a widget from explicit `width` and `height` in px, with 1 to 4 series (a fifth and later SHALL NOT be drawn), without scaling text. At 6x4 (568 × 252) the plot SHALL start at x = `plotLeft` (40 px at least: a right-aligned Y tick column of 32 px plus 8 px, and further right when the widest Y tick label does not fit, see "Compact Y ticks and the currency caption"), SHALL have a baseline at 0 in `border-strong` 19 px above the bottom and four or five gridlines (one per step above the baseline) in `data-chart-grid` with the top one at y = 8, and five or six Y ticks (four or five equal steps). At 4x3 (360 × 164) it SHALL have two Y ticks (0 and the maximum), the top gridline and the baseline only, and two X ticks (the first and the last), and SHALL draw one series. The top Y tick SHALL be the nearest round number not below the largest value, the round numbers being 1, 2, 2.5 and 5 times a power of ten, so the scale never cuts the data (a largest value of 47 gives 50 at both sizes). At 6x4 the steps SHALL be four equal steps when the step is itself 1, 2, 2.5 or 5 times a power of ten, and five equal steps otherwise (a top of 1, 2, 2.5 and 5 times a power of ten gives 4 × 0.25, 4 × 0.5, 5 × 0.5 and 5 × 1 times that power); data below 0 keep the step rule of the whole range around 0. Y tick labels SHALL be written by the compact formatter of `number-formats` ("0", "25K", "1.5M"). Ticks SHALL use the `axis` style in `text-subtle`; a Y tick SHALL be centred on its gridline and an X label box SHALL sit 6 px below the baseline. X labels SHALL be dates written as "12 Jan" (a `month` bucket "Jan", a `quarter` "Q1", a `year` "2026"). The year SHALL be written only on the first shown label and on each shown label whose year differs from the previous shown label's ("29 Dec 2025", "5 Jan 2026"), and on no label when all points are in one year; the caller gives the year of each point as `xYears` and the labels without it. The first X label SHALL be left-aligned at the plot's left edge, the last right-aligned at its right edge and the others centred on their point; labels SHALL be thinned to the smallest step at which no two label boxes overlap, the first and the last always shown; a label's box is its text width (estimated from the axis font, with the year where it carries one) plus an 8 px gap, and at least 64 px. A line SHALL be 2 px with round join and cap in `data-series-1` to `data-series-4` in series order (see `series-colour-swap` for a threshold), SHALL have no points, and a missing value SHALL break it with no bridge and no marker. Text SHALL never take a series colour.

#### Scenario: One series at 6x4

- **WHEN** a chart of 11 weekly points is rendered at 568 × 252
- **THEN** the plot starts at x = 40 (these ticks are short), shows four or five equal steps (a largest value of 47 gives the ticks 0, 10, 20, 30, 40, 50) with a gridline above each, labels every second week ("12 Jan", "26 Jan", …) with the first label at the plot's left edge and the last at its right edge, and one 2 px line without points

#### Scenario: Round tops

- **WHEN** the largest value is 80, 2.3 or 47 at 6x4
- **THEN** the ticks are 0 to 100 by 25, 0 to 2.5 by 0.5, and 0 to 50 by 10

#### Scenario: More points than fit

- **WHEN** 13 weekly points are rendered at 568 × 252
- **THEN** a label is shown for every third point, because every second would make two label boxes overlap

#### Scenario: A range that crosses a year

- **WHEN** weekly points run from 29 Dec 2025 to 12 Jan 2026
- **THEN** the first label reads "29 Dec 2025", the first shown label of 2026 reads like "5 Jan 2026", and no other label has a year

#### Scenario: A range inside one year

- **WHEN** all points are in 2026
- **THEN** no label has a year

#### Scenario: 4x3

- **WHEN** the chart is rendered at 360 × 164 with a largest value of 47
- **THEN** it has Y ticks 0 and 50, X ticks for the first and last point, one gridline and the baseline, and one series

#### Scenario: A gap in the data

- **WHEN** a value is missing between two points
- **THEN** the line is broken there and no marker is drawn

#### Scenario: More than four series

- **WHEN** five series are given
- **THEN** only the first four are drawn, in `data-series-1` to `data-series-4`

### Requirement: Partial bucket

A series SHALL be given which ends are partial (`first`, `last`) and the dates. For every series the segment into a partial point SHALL be dashed 4 / 3 with no caps, and the partial point SHALL be hollow (8 px, a 2 px stroke in the series colour inside, `surface-default` fill) and SHALL be the only point drawn on the line. The tooltip of a partial point SHALL carry the note "Partial <bucket> · data until <date>" for the last period and "Partial <bucket> · data from <date>" for the first, the bucket word being week, month, quarter or year and the date written as "25 Mar".

#### Scenario: The last week is partial

- **WHEN** the last point of three series is partial and the data runs until 25 Mar
- **THEN** each series has a dashed final segment and a hollow 8 px point at its end, and the tooltip on that point has the note "Partial week · data until 25 Mar"

#### Scenario: Neither end is partial

- **WHEN** no end is partial
- **THEN** every segment is solid and no point is drawn

### Requirement: Tooltip and crosshair

On hover of the plot, or when a point is chosen with the keyboard, `LineChart` SHALL draw a 1 px crosshair in `text-subtle` over the plot height at the point nearest to the pointer by x, and on each line that has a value there a point: an 8 px disc in the series colour with a 2 px ring of `surface-default` around it (an SVG `circle` of radius 5 with a 2 px `surface-default` stroke, drawn above the lines). It SHALL show a `ChartTooltip` card with the tokens of the Tooltip container (`surface-popover`, `border-strong`, `radius-control`, `shadow-popover`): a header in `axis` / `text-subtle`, rows in two columns (names left with an 8 px swatch in `radius-mark` and the name in `label` / `text-muted`, values right in `label` / `text-default` with tabular numbers), one row per series in legend order, an optional note at the bottom in `axis` / `text-subtle`, padding `space-3` and `space-2`, rows `space-1` apart, a minimum width of 200 px and otherwise the width of its content. The card SHALL be placed 8 px from the crosshair, never over a hovered point and inside the plot, on the candidate (right or left of the crosshair, at heights stepped by 8 px) that covers the least of the lines, ties going to the right side, then to the top; if no candidate is free of the hovered points it SHALL use the one that covers the least of them. The plot SHALL be one tab stop; `ArrowLeft`, `ArrowRight`, `Home` and `End` SHALL move the crosshair, `Escape` and blur SHALL hide it; the tooltip's text SHALL also be in a polite live region, and a visually hidden table (points as rows, series as columns) SHALL be the text alternative.

The motion of the card, the crosshair and the points:

- **First appearance**: the card and the crosshair fade in over `motion-duration-base` with `motion-ease-enter`, at their place, with no movement.
- **While open**, when the active point changes (by the pointer or the keyboard), the card and the crosshair SHALL move together to the new place over `motion-duration-fast` with `motion-ease-standard` (a `transform` transition). The numbers, the header and the note of the card SHALL change at once, and the points SHALL be drawn at the new point at once.
- **A change of side** (the card goes from the right of the crosshair to the left, or back, near an edge) SHALL be instant for the card: no transition on that change; the crosshair still moves.
- **Leaving**: when the pointer leaves the plot, the card, the crosshair and the points SHALL stay for 100 ms and then fade out over `motion-duration-fast` with `motion-ease-exit`; the pointer coming back within the 100 ms cancels it. `Escape` and blur start the fade out at once.
- **Reduced motion** (`prefers-reduced-motion: reduce`): nothing moves; the card and the crosshair are placed at once at each point, the first appearance is a fade over `motion-duration-fast`, and leaving is the same 100 ms wait and fade.

#### Scenario: Hover on a point

- **WHEN** the pointer is over the plot near the 9th point
- **THEN** a 1 px crosshair is drawn there, each line with a value there has an 8 px point in its colour with a 2 px `surface-default` ring, the card lists one row per series with its value, and the card does not cover the 9th point

#### Scenario: No room on the right

- **WHEN** the hovered point is near the plot's right edge
- **THEN** the card is on the left of the crosshair, 8 px from it, inside the plot

#### Scenario: Keyboard

- **WHEN** the plot has focus and `ArrowRight` is pressed twice
- **THEN** the crosshair is on the third point, the card shows it and the live region says its text; `Escape` hides both

#### Scenario: A partial point

- **WHEN** the tooltip is on the partial last point
- **THEN** its note reads "Partial week · data until 25 Mar"

#### Scenario: The card travels

- **GIVEN** the card is open on the 4th point, on the right of the crosshair
- **WHEN** the pointer moves to the 5th point, where the card stays on the right
- **THEN** the card's values are those of the 5th point at once, and the card and the crosshair reach the 5th point's place with a `transform` transition of `motion-duration-fast` and `motion-ease-standard`

#### Scenario: The card flips

- **WHEN** the active point moves to one where the card goes to the left of the crosshair
- **THEN** the card is on the left at once, with no transition on that change

#### Scenario: The pointer leaves

- **WHEN** the pointer leaves the plot
- **THEN** the card is still shown 50 ms later, and from 100 ms it fades out over `motion-duration-fast` with `motion-ease-exit`

#### Scenario: Reduced motion

- **GIVEN** `prefers-reduced-motion: reduce`
- **WHEN** the pointer moves from the 4th point to the 5th
- **THEN** the card and the crosshair are at the 5th point with no transform transition

### Requirement: Legend and end labels

With 2 to 4 series `LineChart` SHALL name them either in a legend or at the line ends. The legend SHALL be a row 20 px high above the plot with 8 px to the plot and `space-4` between items; an item SHALL be a swatch 12 × 2 px in the series colour (radius 1 px) and the name in `label` / `text-muted`, `space-1` apart. End labels SHALL narrow the plot by 84 px and show, at each line's last point, a 6 × 2 px tick in the series colour at plot right + 6 and the name in `axis` / `text-default` in a 68 px box at plot right + 16, centred on the point and cut with an ellipsis; labels closer than 16 px SHALL be pushed apart from the top down, shifted back up as a block when the last would pass the plot's bottom. One series SHALL have neither.

#### Scenario: Legend

- **WHEN** three series are drawn with the legend
- **THEN** a 20 px row of three items in `data-series-1` to `data-series-3` is above the plot and the plot's height shrinks by 28 px

#### Scenario: End labels that touch

- **WHEN** two line ends are 6 px apart
- **THEN** their names are 16 px apart, and their ticks stay on the line ends

#### Scenario: A long name

- **WHEN** a series name does not fit 68 px
- **THEN** it is cut with an ellipsis

### Requirement: Threshold

`LineChart` SHALL accept a `threshold` `{ value, label, bad }` (`bad` is `above` or `below`) for a chart of one to four series. A chart with a threshold SHALL skip series slot 2: its lines, legend swatches, end ticks and tooltip swatches SHALL take `data-series-1`, `data-series-3`, `data-series-4` and `data-series-5` in series order, whether or not any point breaches the threshold; a chart without one SHALL take `data-series-1` to `data-series-4`. The threshold SHALL be drawn under the series and over the grid: from the plot top down to the value when `bad` is `above` (from the value down to the baseline when `below`) a fill of `data-threshold-wash` with a 135° hatch of `data-threshold-hatch` (1 px every 5), a 1 px line in `data-semantic-threshold` dashed 3 / 2, and the label in `axis` / `data-semantic-threshold` at plot left + 6, 16 px above the line. A point of any series strictly on the bad side of the value SHALL be drawn as a 9 px dot in `data-semantic-threshold` with a 2 px ring in `surface-default`; the lines SHALL keep their series colours. In the tooltip, the value of every series that is strictly on the bad side at the hovered point SHALL be drawn in `data-semantic-threshold` (its name and swatch keep their colours). One note below the rows SHALL say it: "Above target 24 h" ("Below" when `bad` is `below`; the label with its first letter lower-cased) for a chart of one series, and, for several series, the names of the series that crossed in series order, joined by ", ", then " above target 24 h" ("below" when `bad` is `below`): "Team B, Team C above target 24 h". With no series on the bad side there SHALL be no note and no coloured value.

#### Scenario: Target 24 h

- **WHEN** a chart has the threshold 24 labelled "Target 24 h" and two points above 24
- **THEN** the area above the line is hatched, the line is dashed 3 / 2 and labelled "Target 24 h", and the two points are 9 px dots with a ring

#### Scenario: Lower is bad

- **WHEN** `bad` is `below`
- **THEN** the area is from the line down to the baseline and the points under the value are marked

#### Scenario: Several series skip slot 2

- **WHEN** three series are given with a threshold
- **THEN** they are drawn in `data-series-1`, `data-series-3` and `data-series-4`, the legend swatches and tooltip swatches match, and the threshold is drawn

#### Scenario: Without a threshold

- **WHEN** three series are given with no threshold
- **THEN** they are drawn in `data-series-1`, `data-series-2` and `data-series-3`

#### Scenario: Several series over the threshold

- **WHEN** the tooltip is on a point where Team B and Team C are above the limit and Team A is not
- **THEN** the values of Team B and Team C are in `data-semantic-threshold`, Team A's is in the default text colour, and one note below the rows reads "Team B, Team C above target 24 h"

#### Scenario: One series over the threshold

- **WHEN** the tooltip is on a point of a one-series chart above the limit
- **THEN** its value is in `data-semantic-threshold` and the note reads "Above target 24 h"

#### Scenario: Lower is bad in the tooltip

- **WHEN** `bad` is `below` and two series are under the value
- **THEN** the note reads "Team B, Team C below target 24 h"

#### Scenario: No series over the threshold

- **WHEN** the tooltip is on a point where no series is on the bad side
- **THEN** no value is coloured and there is no threshold note

### Requirement: Light and dark, tokens only

`LineChart` and its parts SHALL use token variables only for colours, spaces, radii, shadows and text styles, SHALL look right in the light and the dark theme, and SHALL have stories for the six frames of the design (in the shell; tooltip on a partial point; legend with three series; threshold; end labels; 4x3) in both themes. A test SHALL reject colour literals and font families in the stylesheet. The series tokens SHALL be the designer's export as it is: `data-series-4` is Iris (`#927EEC` light, `#7C54BE` dark) and `data-series-5` is Moss (`#3D8B3A` light, `#4E9E49` dark); `data-series-5` is used on a line only as the fourth line of a chart with a threshold, and `data-series-6` on no line.

#### Scenario: Dark theme

- **WHEN** the theme is dark
- **THEN** the colours come from the dark token values with no change to the component

### Requirement: Compact Y ticks and the currency caption

`LineChart` SHALL take the currency text of the value axis (`yCaption`, for example "UAH": the widget's `unit`, else the source's currency code) apart from its tick formatter. The Y tick labels SHALL be the compact form WITHOUT the currency (a currency tick reads "25K", never "UAH 25K" or "$25K"). When `yCaption` is set, the chart SHALL draw it once above the axis as a caption in `axis` / `text-muted`, left-aligned with the left edge of the widest Y tick label (never left of x = 0), in a row 16 px high that sits between the legend row (when there is one) and the plot and narrows the plot's height by 16 px (the legend's 28 px and the caption's 16 px add up); with no `yCaption` there SHALL be no row. The plot's left edge SHALL be `max(40, 8 + the width of the widest Y tick label)` px, the width estimated from the `axis` font as the X labels' boxes are, so a longer label ("1.25M", "-100K") pushes the plot to the right instead of being cut; with the usual compact labels (at most 5 characters) it stays at 40. The X labels' first-label rule (left-aligned at the plot's left edge), the end labels and the threshold label SHALL follow that left edge. The tooltip rows, the live region and the visually hidden table SHALL keep the full formatted values with the currency ("UAH 147,320"). The Y tick labels stay `aria-hidden` as today.

#### Scenario: Ticks without currency

- **WHEN** a UAH chart with the largest value 100000 is rendered at 568 × 252
- **THEN** the Y ticks read "0", "25K", "50K", "75K", "100K", with no "UAH" in any tick, and "UAH" is drawn once above the axis in `text-muted`, left-aligned with the left edge of "100K"

#### Scenario: The plot follows the widest tick

- **WHEN** a tick label is wider than 32 px (for example "-1.25M")
- **THEN** the plot starts at 8 px plus that label's width and no tick label is cut; with the ticks "0" to "100K" the plot still starts at x = 40

#### Scenario: No currency

- **WHEN** the values have no currency or unit
- **THEN** no caption row is drawn and the plot has the height it has today

#### Scenario: Caption with a legend

- **WHEN** three series and a currency caption are drawn
- **THEN** the legend row is on top, the caption row under it, and the plot's height shrinks by 28 px and by 16 px

#### Scenario: The tooltip keeps exact values

- **WHEN** the tooltip is on a point of 147320 in UAH
- **THEN** its row reads "UAH 147,320" and the visually hidden table has the same text

### Requirement: The plot gives room to the notes

A `LineChart`'s plot SHALL take the height the body leaves under the notes block (8 px, the first note 28 px, each next 20 px: the stacked-note geometry of the notes' own change, not redefined here), drawn by the rules of "LineChart plot, axes and lines" for that height, never cut or scaled. With no note it takes the whole body. It SHALL be at least 96 px high; below that, the notes collapse as in "The notes collapse into one line".

#### Scenario: Two notes at 6 × 4

- **WHEN** a `LineChart` 6 × 4 (body 336 − 86 = 250 px) has two notes
- **THEN** the notes block is 56 px and the chart is 194 px high (250 − 56), and with one note (36 px) the chart is 214 px high

#### Scenario: Two notes at 4 × 3

- **WHEN** a `LineChart` 4 × 3 (body 248 − 86 = 162 px) has two notes
- **THEN** the chart is 106 px high (162 − 56), in the 2-tick form, and the two notes are visible whole

#### Scenario: Not enough room, one-line footer hint

- **WHEN** a `LineChart` 4 × 3 in `low_confidence` (body 162 − 44 = 118 px, the footer hint on one line) has two notes
- **THEN** the notes are one 28 px line (36 px with its gap), the chart is 82 px high (118 − 36; this is the one-line case, 84 − 2), its tooltip lists both notes, and nothing is cut

#### Scenario: Not enough room, two-line footer hint

- **WHEN** the footer hint of that widget wraps to two lines (footer 68 px, body 102 px)
- **THEN** the chart takes what is left, 66 px (102 − 36), below the minimum, and nothing is cut

#### Scenario: Taller

- **WHEN** that widget is dragged to 4 × 4 (body 250 − 44 = 206 px with the footer)
- **THEN** the two notes are shown on their own lines again and the chart is 150 px high (206 − 56)

### Requirement: The notes collapse into one line

Under the minimum room (96 px for a `LineChart`, 64 px for a `DataTable` scroll area, 2 rows for a `BarChart`), two or more notes SHALL collapse into one 28 px `DataNote`: joined with " · ", cut at the end, focusable, with a `Tooltip` listing each note on its own line. Every note stays in the page for assistive technology. If one line still leaves less than the minimum, the chart or table takes what is left.

#### Scenario: Collapse and tooltip

- **WHEN** a collapsed line is focused with the keyboard
- **THEN** a tooltip lists each note on its own line, and Esc closes it

#### Scenario: One note never collapses

- **WHEN** a widget has one note
- **THEN** the note is a plain 28 px `DataNote` whatever the room

### Requirement: The footer hint is not truncated

The footer hint of `low_confidence` SHALL NOT be truncated. The numbers of this change assume a one-line hint (52 px footer); when it wraps to two lines on a narrow widget (68 px footer) the plot or the table takes what is left under it, which may be below the minimum.

#### Scenario: A two-line hint

- **WHEN** the hint of a 4 × 3 chart with two notes wraps to two lines
- **THEN** the chart is 66 px high

### Requirement: Several partial points at the end

When the last N points are partial, `LineChart` SHALL dash every segment from the last complete point on, draw each of the N points hollow and give each the last-period tooltip note of 'Partial bucket'. A sparkline SHALL dash the same segments.

#### Scenario: December and January

- **GIVEN** monthly points November, December and January with N = 2
- **THEN** the segments November to December and December to January are dashed and the December and January points are hollow
