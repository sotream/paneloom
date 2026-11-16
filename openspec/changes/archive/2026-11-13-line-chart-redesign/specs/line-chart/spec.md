## ADDED Requirements

### Requirement: LineChart plot, axes and lines

`LineChart` SHALL render the body of a widget from explicit `width` and `height` in px, with 1 to 4 series (a fifth and later SHALL NOT be drawn), without scaling text. At 6x4 (568 × 252) the plot SHALL start at x = 40 (a 32 px right-aligned Y tick column plus 8 px), SHALL have a baseline at 0 in `border-strong` 19 px above the bottom and four gridlines in `data-chart-grid` with the top one at y = 8, and five Y ticks. At 4x3 (360 × 164) it SHALL have two Y ticks (0 and the maximum), the top gridline and the baseline only, and two X ticks (the first and the last), and SHALL draw one series. Ticks SHALL use the `axis` style in `text-subtle`; a Y tick SHALL be centred on its gridline and an X label box (64 px) SHALL sit 6 px below the baseline. X labels SHALL be dates written as "12 Jan" (a `month` bucket "Jan", a `quarter` "Q1", a `year` "2026"; the year added when the range crosses a calendar year), never ISO. The first X label SHALL be left-aligned at the plot's left edge, the last right-aligned at its right edge and the others centred on their point; labels SHALL be thinned to the largest step at which no two boxes overlap and the last SHALL always show. A line SHALL be 2 px with round join and cap in `data-series-1` to `data-series-4` in series order, SHALL have no points, and a missing value SHALL break it with no bridge and no marker. Text SHALL never take a series colour.

#### Scenario: One series at 6x4

- **WHEN** a chart of 12 weekly points is rendered at 568 × 252
- **THEN** the plot starts at x = 40, shows five Y ticks and four gridlines, labels such as "12 Jan" and "26 Jan", the first label at the plot's left edge and the last at its right edge, and one 2 px line without points

#### Scenario: 4x3

- **WHEN** the chart is rendered at 360 × 164
- **THEN** it has Y ticks 0 and the maximum, X ticks for the first and last point, one gridline and the baseline, and one series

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

On hover of the plot, or when a point is chosen with the keyboard, `LineChart` SHALL draw a 1 px crosshair in `text-subtle` over the plot height at the point nearest to the pointer by x, and no dot on the line. It SHALL show a `ChartTooltip` card with the tokens of the Tooltip container (`surface-popover`, `border-strong`, `radius-control`, `shadow-popover`): a header in `axis` / `text-subtle`, rows in two columns (names left with an 8 px swatch in `radius-mark` and the name in `label` / `text-muted`, values right in `label` / `text-default` with tabular numbers), one row per series in legend order, an optional note at the bottom in `axis` / `text-subtle`, padding `space-3` and `space-2`, rows `space-1` apart, a minimum width of 200 px and otherwise the width of its content. The card SHALL be placed 8 px from the crosshair, never over a hovered point and inside the plot, on the candidate (right or left of the crosshair, at heights stepped by 8 px) that covers the least of the lines, ties going to the right side, then to the top; if no candidate is free of the hovered points it SHALL use the one that covers the least of them. The plot SHALL be one tab stop; `ArrowLeft`, `ArrowRight`, `Home` and `End` SHALL move the crosshair, `Escape` and blur SHALL hide it; the tooltip's text SHALL also be in a polite live region, and a visually hidden table (points as rows, series as columns) SHALL be the text alternative.

#### Scenario: Hover on a point

- **WHEN** the pointer is over the plot near the 9th point
- **THEN** a 1 px crosshair is drawn there, the card lists one row per series with its value, and the card does not cover the 9th point

#### Scenario: No room on the right

- **WHEN** the hovered point is near the plot's right edge
- **THEN** the card is on the left of the crosshair, 8 px from it, inside the plot

#### Scenario: Keyboard

- **WHEN** the plot has focus and `ArrowRight` is pressed twice
- **THEN** the crosshair is on the third point, the card shows it and the live region says its text; `Escape` hides both

#### Scenario: A partial point

- **WHEN** the tooltip is on the partial last point
- **THEN** its note reads "Partial week · data until 25 Mar"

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

`LineChart` SHALL accept a `threshold` `{ value, label, bad }` (`bad` is `above` or `below`) for a chart of one series, and SHALL NOT draw it for more than one. The threshold SHALL be drawn under the series and over the grid: from the plot top down to the value when `bad` is `above` (from the value down to the baseline when `below`) a fill of `data-threshold-wash` with a 135° hatch of `data-threshold-hatch` (1 px every 5), a 1 px line in `data-semantic-threshold` dashed 3 / 2, and the label in `axis` / `data-semantic-threshold` at plot left + 6, 16 px above the line. A point strictly on the bad side of the value SHALL be drawn as a 9 px dot in `data-semantic-threshold` with a 2 px ring in `surface-default`; the line SHALL keep its series colour. The tooltip note of such a point SHALL read "Above target 24 h" ("Below" when `bad` is `below`; the label with its first letter lower-cased).

#### Scenario: Target 24 h

- **WHEN** a chart has the threshold 24 labelled "Target 24 h" and two points above 24
- **THEN** the area above the line is hatched, the line is dashed 3 / 2 and labelled "Target 24 h", and the two points are 9 px dots with a ring

#### Scenario: Lower is bad

- **WHEN** `bad` is `below`
- **THEN** the area is from the line down to the baseline and the points under the value are marked

#### Scenario: Several series

- **WHEN** two series are given with a threshold
- **THEN** no threshold is drawn

### Requirement: Light and dark, tokens only

`LineChart` and its parts SHALL use token variables only for colours, spaces, radii, shadows and text styles, SHALL look right in the light and the dark theme, and SHALL have stories for the six frames of the design (in the shell; tooltip on a partial point; legend with three series; threshold; end labels; 4x3) in both themes. A test SHALL reject colour literals and font families in the stylesheet.

#### Scenario: Dark theme

- **WHEN** the theme is dark
- **THEN** the colours come from the dark token values with no change to the component
