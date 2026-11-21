## MODIFIED Requirements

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
