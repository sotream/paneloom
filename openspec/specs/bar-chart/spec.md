# bar-chart Specification

## Purpose
TBD - created by archiving change add-bar-chart-data-table-note. Update Purpose after archive.

## Requirements

### Requirement: BarRow

`BarRow` SHALL show a category label 112 px wide and right-aligned on one line, a 1 px category axis (`border-strong`) on the left of the track, the bar, and the value after the bar end. A row SHALL be 28 px high (`size-control-s`), with the 16 px bar centred in it, so 12 px are free between two bars, and rows SHALL stack without a gap so the axis is continuous. A `default` row SHALL use `data-series-1` and a `text-muted` label; an `other` row SHALL use `data-series-other` (3:1 or more against `surface-default` and `surface-sunken`, at rest and on hover) and a `text-subtle` label. The bar SHALL have rounded corners (`radius-mark`) on the right only. The value SHALL use tabular figures and the label SHALL NOT. On hover, on a device that has hover (`@media (hover: hover)`), the whole row SHALL be `surface-sunken` with `radius-control` and its label SHALL be `text-default` (in every kind: `default`, `other` and empty); the other rows SHALL NOT be dimmed. The fill and the label colour SHALL change over `motion-duration-hover` with `motion-ease-standard`. A touch device SHALL show no hover.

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

`barRatios` SHALL return, for each value, `value / max` of the shown values, with 0 for a value that is not finite or is not above 0. The drawn length SHALL be that ratio times the track width minus 1 px for the axis, 4 px for the gap and 64 px reserved for the value. The scale SHALL start at 0 and SHALL have no ticks or gridlines.

#### Scenario: The longest bar

- **WHEN** the values are 100, 50 and 0
- **THEN** the ratios are 1, 0.5 and 0, and the longest bar leaves 64 px for its value

#### Scenario: Nothing above zero

- **WHEN** every value is 0 or less
- **THEN** every ratio is 0 and no bar is drawn, the labels still show

### Requirement: BarChart

`BarChart` SHALL render one `BarRow` per category, in the order given, and the order SHALL be largest first with the `other` row last whatever its value. It SHALL fill the width of its container, its height SHALL be rows × 24 px, and when a note is given it SHALL be placed 8 px below the rows, pinned to the bottom. The chart SHALL expose each row as the text "category, value", and the bar SHALL be hidden from assistive technology.

#### Scenario: Seven categories and Other

- **WHEN** seven default rows and one `other` row are given with a note
- **THEN** eight rows are shown, `Other` last, and the note below them

#### Scenario: No note

- **WHEN** no note is given
- **THEN** the chart is rows × 24 px high and shows no note

### Requirement: Folding into Other

`foldOther` SHALL, for a measure the caller marks as summable, keep the top N categories by value and sum the rest into one `other` row labelled "Other · M categories"; for a measure that is not summable it SHALL keep the top N and fold nothing. The input SHALL NOT be changed.

#### Scenario: Summable

- **WHEN** 16 categories are folded to the top 7 and the measure is summable
- **THEN** 7 default rows and one `other` row with the sum of the other 9 are returned

#### Scenario: Not summable

- **WHEN** the measure is not summable
- **THEN** the top N are returned and there is no `other` row

#### Scenario: Fewer than N

- **WHEN** there are N categories or fewer
- **THEN** all are returned and there is no `other` row
