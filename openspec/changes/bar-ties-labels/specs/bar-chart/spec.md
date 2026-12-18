## MODIFIED Requirements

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

## ADDED Requirements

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
