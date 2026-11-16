## MODIFIED Requirements

### Requirement: LineChart plot, axes and lines

`LineChart` SHALL render the body of a widget from explicit `width` and `height` in px, with 1 to 4 series (a fifth and later SHALL NOT be drawn), without scaling text. At 6x4 (568 × 252) the plot SHALL start at x = 40 (a 32 px right-aligned Y tick column plus 8 px), SHALL have a baseline at 0 in `border-strong` 19 px above the bottom and four or five gridlines (one per step above the baseline) in `data-chart-grid` with the top one at y = 8, and five or six Y ticks (four or five equal steps). At 4x3 (360 × 164) it SHALL have two Y ticks (0 and the maximum), the top gridline and the baseline only, and two X ticks (the first and the last), and SHALL draw one series. The top Y tick SHALL be the nearest round number not below the largest value, the round numbers being 1, 2, 2.5 and 5 times a power of ten, so the scale never cuts the data (a largest value of 47 gives 50 at both sizes). At 6x4 the steps SHALL be four equal steps when the step is itself 1, 2, 2.5 or 5 times a power of ten, and five equal steps otherwise (a top of 1, 2, 2.5 and 5 times a power of ten gives 4 × 0.25, 4 × 0.5, 5 × 0.5 and 5 × 1 times that power); data below 0 keep the step rule of the whole range around 0. Ticks SHALL use the `axis` style in `text-subtle`; a Y tick SHALL be centred on its gridline and an X label box SHALL sit 6 px below the baseline. X labels SHALL be dates written as "12 Jan" (a `month` bucket "Jan", a `quarter` "Q1", a `year` "2026"). The year SHALL be written only on the first shown label and on each shown label whose year differs from the previous shown label's ("29 Dec 2025", "5 Jan 2026"), and on no label when all points are in one year; the caller gives the year of each point as `xYears` and the labels without it. The first X label SHALL be left-aligned at the plot's left edge, the last right-aligned at its right edge and the others centred on their point; labels SHALL be thinned to the smallest step at which no two label boxes overlap, the first and the last always shown; a label's box is its text width (estimated from the axis font, with the year where it carries one) plus an 8 px gap, and at least 64 px. A line SHALL be 2 px with round join and cap in `data-series-1` to `data-series-4` in series order (see `series-colour-swap` for a threshold), SHALL have no points, and a missing value SHALL break it with no bridge and no marker. Text SHALL never take a series colour.

#### Scenario: One series at 6x4

- **WHEN** a chart of 11 weekly points is rendered at 568 × 252
- **THEN** the plot starts at x = 40, shows four or five equal steps (a largest value of 47 gives the ticks 0, 10, 20, 30, 40, 50) with a gridline above each, labels every second week ("12 Jan", "26 Jan", …) with the first label at the plot's left edge and the last at its right edge, and one 2 px line without points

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
