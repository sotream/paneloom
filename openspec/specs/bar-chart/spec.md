# bar-chart Specification

## Purpose
TBD - created by archiving change add-bar-chart-data-table-note. Update Purpose after archive.

## Requirements

### Requirement: BarRow

`BarRow` SHALL show a category label 112 px wide and right-aligned on one line, a 1 px category axis (`border-strong`) on the left of the track, the bar, and the value after the bar end, written in the compact format of `number-formats` ("UAH 147K") in a reserve of at least 64 px that grows to the widest value label ("Bar length from the values"). When the shown value is shorter than the exact one, hovering or focusing the value SHALL show the exact value ("UAH 147,320") in a `Tooltip`; a value that is not shortened has no tooltip and no extra tab stop. The row's accessible text SHALL keep the exact value. A row SHALL be 28 px high (`size-control-s`), with the 16 px bar centred in it, so 12 px are free between two bars, and rows SHALL stack without a gap so the axis is continuous. A `default` row SHALL use `data-series-1` and a `text-muted` label; an `other` row SHALL use `data-series-other` (the token the code and `docs/design-system.md` name; `data-series-context` in this spec was a drift) and a `text-subtle` label. The bar SHALL have rounded corners (`radius-mark`) on the right only. The value SHALL use tabular figures and the label SHALL NOT. On hover, on a device that has hover (`@media (hover: hover)`), the whole row SHALL be `surface-sunken` with `radius-control` and its label SHALL be `text-default` (in every kind: `default`, `other` and empty); the other rows SHALL NOT be dimmed. The fill and the label colour SHALL change over `motion-duration-hover` with `motion-ease-standard`. A touch device SHALL show no hover.

#### Scenario: A default row

- **WHEN** a row has category "United States" and value "$58,420"
- **THEN** the label, the axis, the bar and the value are shown in that order, the bar in `data-series-1`

#### Scenario: A long category

- **WHEN** the category does not fit 112 px
- **THEN** it is cut with an ellipsis and its full text is in a Tooltip

#### Scenario: The row step

- **WHEN** three rows are rendered
- **THEN** each row box is 28 px high, each bar 16 px high and centred, the bars are 12 px apart, and the axis runs unbroken over 84 px

#### Scenario: Hover on a row

- **WHEN** the pointer is over the second of three rows, the second an `other` row
- **THEN** that whole row is `surface-sunken` with `radius-control` and its label `text-default`; the first and third rows keep their fill and label colours

### Requirement: Bar length from the values

`barRatios` SHALL return, for each value, `value / max` of the shown values, with 0 for a value that is not finite or is not above 0. The drawn length SHALL be that ratio times the track width minus 1 px for the axis, 4 px for the gap and the value reserve: 64 px, or the width of the widest value label of the chart (estimated from the `data` font, rounded up) when that is more, the same reserve for every row. The reserve SHALL never be narrower than 64 px. The scale SHALL start at 0 and SHALL have no ticks or gridlines.

#### Scenario: The longest bar

- **WHEN** the values are 100, 50 and 0
- **THEN** the ratios are 1, 0.5 and 0, and the longest bar leaves 64 px for its value

#### Scenario: Nothing above zero

- **WHEN** every value is 0 or less
- **THEN** every ratio is 0 and no bar is drawn, the labels still show

#### Scenario: A value wider than 64 px

- **WHEN** the widest value label is 80 px wide
- **THEN** every row reserves 80 px, the longest bar leaves 80 px for its value and no value is cut

### Requirement: BarChart

`BarChart` SHALL render one `BarRow` per category, in the order given, and the order SHALL be largest first with the `other` row last whatever its value. It SHALL fill the width of its container, its rows SHALL take rows × 28 px, and the free height under the last row SHALL stay empty: the rows are not stretched. When a note is given it SHALL be placed at least 8 px below the rows, pinned to the bottom. The chart SHALL expose each row as the text "category, value", and the bar SHALL be hidden from assistive technology. The chart SHALL draw only the rows it is given; the caller cuts them to the rows that fit ("Bars that fit").

#### Scenario: Seven categories and Other

- **WHEN** seven default rows and one `other` row are given with a note
- **THEN** eight rows are shown, `Other` last, and the note below them

#### Scenario: No note

- **WHEN** no note is given
- **THEN** the rows take rows × 28 px and no note is shown

### Requirement: Folding into Other

`foldOther` SHALL, for a measure the caller marks as summable, keep the top N categories by value and sum the rest into one `other` row labelled "Other (M)" (M the number of categories summed, 1 included; no word "categories"); for a measure that is not summable it SHALL keep the top N and fold nothing. The note under the chart ("Top 7 of 16 categories; the rest summed as Other") explains the row and is unchanged. The `other` row's accessible text SHALL be "Other (9), <exact value>". The input SHALL NOT be changed.

#### Scenario: Summable

- **WHEN** 16 categories are folded to the top 7 and the measure is summable
- **THEN** 7 default rows and one `other` row labelled "Other (9)" with the sum of the other 9 are returned

#### Scenario: Not summable

- **WHEN** the measure is not summable
- **THEN** the top N are returned and there is no `other` row

#### Scenario: Fewer than N

- **WHEN** there are N categories or fewer
- **THEN** all are returned and there is no `other` row

### Requirement: Bars that fit

The design system SHALL export `BAR_ROW_HEIGHT` (28), `BAR_NOTE_HEIGHT` (36: the note's 8 px gap above and its 28 px) and `visibleBarCount(bodyHeight, total)` in `bars.ts`, a pure function. It SHALL return `total` when `total × 28 ≤ bodyHeight` (every category fits and no note is needed); otherwise `floor((bodyHeight − 36) / 28)`, the rows that fit above a note, the `other` row included. It SHALL never return below 0 or above `total`, and SHALL return 0 for a height that is not a finite number. A row SHALL never reach into the widget's padding: the widget padding is a guaranteed minimum that no content enters.

#### Scenario: Everything fits

- **WHEN** `visibleBarCount(252, 9)` and `visibleBarCount(250, 8)` are called
- **THEN** they return 9 and 8

#### Scenario: A note is needed

- **WHEN** `visibleBarCount(252, 12)`, `visibleBarCount(250, 12)`, `visibleBarCount(250, 9)` and `visibleBarCount(162, 6)` are called
- **THEN** each of the first three returns 7 and the last returns 4

#### Scenario: Nothing usable

- **WHEN** `visibleBarCount(30, 5)`, `visibleBarCount(-10, 5)` and `visibleBarCount(Number.NaN, 5)` are called
- **THEN** each returns 0
