## MODIFIED Requirements

### Requirement: Lines at a narrow width

`rowLines(row, widthPx)` (pure, exported) SHALL say how a row is drawn at a canvas width, with a 16 px gutter. A line SHALL use the proportions of its widgets' `w` while each widget has its `minWidthPx`; else equal widths while each then has it. The row is one line if either works; else `k` lines, the smallest `k` from 2 to `n` where every line works, split evenly in order, earlier lines taking the extra one. With `k = n` each widget fills its line, even below its minimum.

#### Scenario: Four KPI cards with the chat open

- **WHEN** a row of four KPI cards is drawn on a canvas of 892 px (a 1280 px window with the chat open: 1280 - 340 - 48 px of page padding)
- **THEN** it is one line of four cards of 211 px each

#### Scenario: Four KPI cards on a narrow canvas

- **WHEN** the same row is drawn at 760 px
- **THEN** it is two lines of two cards (a card would be 178 px in one line), each line filling the width

#### Scenario: Two charts at 600 px

- **WHEN** a row of a KPI card and two charts (`w` `[3, 5, 4]`, `h` 4) is drawn at 600 px
- **THEN** it is two lines: the KPI card and the first chart 4 rows high, then the second chart alone, filling the width, 4 rows high

#### Scenario: A KPI card left alone

- **WHEN** a row of two KPI cards and a chart is drawn in three lines
- **THEN** the lines of the KPI cards are 160 px high and the chart's line keeps the row's height

#### Scenario: Below 600 px

- **WHEN** the canvas is 500 px wide
- **THEN** every widget is a line of its own, in the reading order

#### Scenario: Equal widths before a break

- **WHEN** a row of two charts (`w` `[8, 4]`) is drawn at 652 px
- **THEN** it is one line of two charts of 318 px each, not two lines, and the row's `w` is still `[8, 4]`

## ADDED Requirements

### Requirement: Heights of drawn lines

Each line of `rowLines` SHALL keep the row's height, except a line of KPI cards only in a row drawn in several lines, which is `defaultH.KpiCard` (160 px). Below `rowsFromPx` (600 px) every widget SHALL be a line of its own, in the same order, with the same height rule. The lines are a drawing only: the stored layout SHALL NOT change.

#### Scenario: Stored layout

- **WHEN** a row is drawn with equal widths or in several lines
- **THEN** no layout is saved
