# bar-chart Specification

## Purpose
TBD - created by archiving change add-bar-chart-data-table-note. Update Purpose after archive.

## Requirements

### Requirement: BarRow

`BarRow` SHALL show, in this order, a category label ("The label column"), a 1 px category axis (`border-strong`) on the left of the track, the bar and the value after the bar end ("The value of a row"). A row SHALL be 28 px high (`size-control-s`), with the 16 px bar centred in it, and rows SHALL stack without a gap so the axis is continuous. Colours, corners and hover follow "Colours and hover of a row".

#### Scenario: A default row

- **WHEN** a row has category "United States" and value "$58,420"
- **THEN** the label, the axis, the bar and the value are shown in that order, the bar in `data-series-1`

#### Scenario: A long category

- **WHEN** the category does not fit the label column
- **THEN** it is cut with an ellipsis and its full text is in a Tooltip on hover and on focus ("The label column")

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

`foldOther` SHALL, for a summable measure, keep the top N categories by value and sum the rest into one `other` row labelled "Other (M)" (M categories summed); a measure that is not summable keeps the top N and folds nothing. Categories of equal value SHALL be ordered by category text, A to Z (English, numeric-aware), so no cut depends on the order of the query. The `other` row's accessible text SHALL be "Other (9), <exact value>". The input SHALL NOT be changed.

#### Scenario: Summable

- **WHEN** 16 categories are folded to the top 7 and the measure is summable
- **THEN** 7 default rows and one `other` row labelled "Other (9)" with the sum of the other 9 are returned

#### Scenario: Not summable

- **WHEN** the measure is not summable
- **THEN** the top N are returned and there is no `other` row

#### Scenario: Fewer than N

- **WHEN** there are N categories or fewer
- **THEN** all are returned and there is no `other` row

#### Scenario: A tie at the cut

- **WHEN** 15 categories of value 1 are folded to the top 6, given in any order
- **THEN** the 6 kept are the first 6 by category text, and "Other (9)" has the value 9

#### Scenario: Numbers in names

- **WHEN** the categories "Item 10" and "Item 2" have the same value
- **THEN** "Item 2" comes before "Item 10"

### Requirement: Bars that fit

The design system SHALL export `BAR_ROW_HEIGHT` (28), `BAR_NOTE_HEIGHT` (36: the note's 8 px gap above and its 28 px, the height of one note) and `visibleBarCount(bodyHeight, total, notes = 1)` in `bars.ts`, a pure function. The room of the notes is `8 + noteStackHeight(notes)` (`data-note`: 36 for one note, 56 for two, 76 for three; `BAR_NOTE_HEIGHT` stays 36 and is the value for `notes` 1). It SHALL return `total` when `total × 28 ≤ bodyHeight` (every category fits and no note is needed); otherwise `floor((bodyHeight − room) / 28)`, the rows that fit above the notes, the `other` row included. It SHALL never return below 0 or above `total`, and SHALL return 0 for a height that is not a finite number. A row SHALL never reach into the widget's padding: the widget padding is a guaranteed minimum that no content enters. The caller SHALL pass the number of notes the widget shows.

#### Scenario: Everything fits

- **WHEN** `visibleBarCount(252, 9)` and `visibleBarCount(250, 8)` are called
- **THEN** they return 9 and 8

#### Scenario: A note is needed

- **WHEN** `visibleBarCount(252, 12)`, `visibleBarCount(250, 12)`, `visibleBarCount(250, 9)` and `visibleBarCount(162, 6)` are called
- **THEN** each of the first three returns 7 and the last returns 4

#### Scenario: Two notes

- **WHEN** `visibleBarCount(252, 12, 2)`, `visibleBarCount(250, 12, 2)`, `visibleBarCount(252, 12, 3)` and `visibleBarCount(162, 6, 2)` are called
- **THEN** they return 7, 6, 6 and 3 (room 56: `floor(196 / 28)` = 7, `floor(194 / 28)` = 6; room 76: `floor(176 / 28)` = 6; `floor(106 / 28)` = 3)

#### Scenario: Nothing usable

- **WHEN** `visibleBarCount(30, 5)`, `visibleBarCount(-10, 5)` and `visibleBarCount(Number.NaN, 5)` are called
- **THEN** each returns 0

### Requirement: The label column

The label of a `BarRow` SHALL be right-aligned on one line in a column 30% of the chart width wide, at least 112 px and at most 240 px (`clamp(112px, 30%, 240px)`). This supersedes the fixed 112 px column. A label that does not fit SHALL be cut with an ellipsis and its full text SHALL show in a `Tooltip` on hover and on keyboard focus; a label that fits has no tooltip and no extra tab stop.

#### Scenario: A wide chart

- **WHEN** a chart is 1000 px wide
- **THEN** the label column is 240 px wide

#### Scenario: A narrow chart

- **WHEN** a chart is 300 px wide
- **THEN** the label column is 112 px wide

#### Scenario: In between

- **WHEN** a chart is 600 px wide
- **THEN** the label column is 180 px wide

#### Scenario: A long category

- **WHEN** a category does not fit the column
- **THEN** it is cut with an ellipsis, it can be focused, and hovering or focusing it shows the full text in a `Tooltip`

#### Scenario: A short category

- **WHEN** a category fits the column
- **THEN** it has no tooltip and is not a tab stop

### Requirement: The value of a row

The value SHALL be written in the compact format of `number-formats` ("UAH 147K") in a reserve of at least 64 px that grows to the widest value label ("Bar length from the values"). When the shown value is shorter than the exact one, hovering or focusing it SHALL show the exact value ("UAH 147,320") in a `Tooltip`; a value that is not shortened has no tooltip and no extra tab stop. The row's accessible text SHALL keep the exact value. The value SHALL use tabular figures and the label SHALL NOT.

#### Scenario: A shortened value

- **WHEN** a row's value is shown as "UAH 147K" and is 147320
- **THEN** hovering it shows "UAH 147,320" and the row's accessible text has the exact value

### Requirement: Colours and hover of a row

A `default` row SHALL use `data-series-1` and a `text-muted` label; an `other` row `data-series-other` and a `text-subtle` label. The bar SHALL have `radius-mark` corners on the right only. Where hover exists (`@media (hover: hover)`) the whole row SHALL be `surface-sunken` with `radius-control` and its label `text-default`, in every kind, and other rows are not dimmed. Colours change over `motion-duration-hover` with `motion-ease-standard`; a touch device shows no hover.

#### Scenario: Colours

- **WHEN** a `default` and an `other` row are shown
- **THEN** the bars are `data-series-1` and `data-series-other`, the labels `text-muted` and `text-subtle`, the corners rounded on the right only

### Requirement: Bars count after the notes

`BAR_NOTE_HEIGHT` of "Bars that fit" SHALL be the height of the whole notes block (8 px, the first note 28 px, each next 20 px: the geometry of the notes' own change, not redefined here), and `visibleBarCount` SHALL cut the categories to the rows that fit above it. Rows never reach into the notes or the padding. When fewer than 2 rows (56 px) would be left, the notes collapse as in "The notes collapse into one line" before any row is dropped.

#### Scenario: Two notes at 6 × 4

- **WHEN** a `BarChart` 6 × 4 (body 336 − 86 = 250 px) has 12 categories and two data notes
- **THEN** the data notes block is 56 px, the bars box is 250 − 56 = 194 px, the fold note "Top 5 of 12 categories" takes 36 px of it, `visibleBarCount` fits floor((194 − 36) / 28) = 5 rows (140 px), and both data notes are whole under the bars box

#### Scenario: Not enough room

- **WHEN** a `BarChart` 4 × 3 in `low_confidence` (body 248 − 86 − 44 = 118 px, one-line footer hint) has 12 categories and three data notes
- **THEN** the notes are one 28 px line with a tooltip that lists the three; 118 − 36 = 82 px are left for the bars box, the fold note takes 36 of them, and floor((82 − 36) / 28) = 1 row is drawn (below the minimum of 2 rows, so the chart takes what is left); with a two-line footer hint (body 102) the bars box is 66 px and floor((66 − 36) / 28) = 1 row

### Requirement: The fold note keeps its own room

The fold note "Top N of M categories" is not one of the data notes: it SHALL keep its own room of 36 px (8 px and 28 px) under the bars, inside the bars box, which is the body less the data notes block. The rows are floor((bars box − 36) / 28).

#### Scenario: Rows with a fold note

- **WHEN** the bars box is 194 px and the categories are cut
- **THEN** floor((194 − 36) / 28) = 5 rows are drawn
