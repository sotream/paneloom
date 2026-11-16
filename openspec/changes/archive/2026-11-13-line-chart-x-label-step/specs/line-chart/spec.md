## MODIFIED Requirements

### Requirement: LineChart plot, axes and lines

`LineChart` SHALL render the body of a widget from explicit `width` and `height` in px, with 1 to 4 series (a fifth and later SHALL NOT be drawn), without scaling text. At 6x4 (568 × 252) the plot SHALL start at x = 40 (a 32 px right-aligned Y tick column plus 8 px), SHALL have a baseline at 0 in `border-strong` 19 px above the bottom and four gridlines in `data-chart-grid` with the top one at y = 8, and five Y ticks. At 4x3 (360 × 164) it SHALL have two Y ticks (0 and the maximum), the top gridline and the baseline only, and two X ticks (the first and the last), and SHALL draw one series. Ticks SHALL use the `axis` style in `text-subtle`; a Y tick SHALL be centred on its gridline and an X label box (64 px) SHALL sit 6 px below the baseline. X labels SHALL be dates written as "12 Jan" (a `month` bucket "Jan", a `quarter` "Q1", a `year` "2026"; the year added when the range crosses a calendar year), never ISO. The first X label SHALL be left-aligned at the plot's left edge, the last right-aligned at its right edge and the others centred on their point; labels SHALL be thinned to the smallest step at which no two label boxes overlap, the first and the last always shown; a label's box is its text width (estimated from the axis font) plus an 8 px gap, and at least 64 px, so a label with a year ("29 Dec 2025") takes more room than "12 Jan". A line SHALL be 2 px with round join and cap in `data-series-1` to `data-series-4` in series order, SHALL have no points, and a missing value SHALL break it with no bridge and no marker. Text SHALL never take a series colour.

#### Scenario: One series at 6x4

- **WHEN** a chart of 11 weekly points is rendered at 568 × 252
- **THEN** the plot starts at x = 40, shows five Y ticks and four gridlines, labels every second week ("12 Jan", "26 Jan", …) with the first label at the plot's left edge and the last at its right edge, and one 2 px line without points

#### Scenario: More points than fit

- **WHEN** 13 weekly points are rendered at 568 × 252
- **THEN** a label is shown for every third point, because every second would make two label boxes overlap

#### Scenario: Labels with a year

- **WHEN** the range crosses a year and the labels read like "29 Dec 2025" and "12 Jan 2026"
- **THEN** the labels are thinned so that no two boxes overlap and at least 8 px of gap remains, with the first and the last still pinned to the plot's edges

#### Scenario: 4x3

- **WHEN** the chart is rendered at 360 × 164
- **THEN** it has Y ticks 0 and the maximum, X ticks for the first and last point, one gridline and the baseline, and one series

#### Scenario: A gap in the data

- **WHEN** a value is missing between two points
- **THEN** the line is broken there and no marker is drawn

#### Scenario: More than four series

- **WHEN** five series are given
- **THEN** only the first four are drawn, in `data-series-1` to `data-series-4`
