## ADDED Requirements

### Requirement: KpiCard

`KpiCard` SHALL render the body of a widget: a `value` text on one line that truncates, in the style `kpi-xl` for the variant `default` and `kpi-m` for `compact`, in `text-default` only, followed by either a change row or a `ThresholdMeter`, never both. The variant `default` SHALL also render a `Sparkline` that takes the remaining height; `compact` SHALL NOT. The card SHALL fill its container, with `space-2` between its parts, and SHALL NOT format the value or read data. When `threshold` is given the meter replaces the change row; otherwise the change row shows a `Delta` and, when `note` is given, the note at the right in the style `caption` and `text-subtle`.

#### Scenario: Default form

- **WHEN** a card has `variant` `default`, `value` "$184,260", `current` 184260, `previous` 176850, `polarity` `higher_is_better`, `comparison` "vs Sep" and a `series`
- **THEN** it shows the value in `kpi-xl`, a Delta "+4.2%" with "vs Sep", and a Sparkline

#### Scenario: Compact form

- **WHEN** the variant is `compact`
- **THEN** the value is in `kpi-m` and there is no Sparkline

#### Scenario: Meter instead of change

- **WHEN** `threshold` is given
- **THEN** a ThresholdMeter is shown and no Delta, whatever `previous` is

#### Scenario: A note with a gap

- **WHEN** `note` is "no data Aug" and the `series` has a missing value
- **THEN** the note is shown beside the Delta and the Sparkline line is broken at the gap

### Requirement: Delta

`Delta` SHALL show the change against the previous period, computed from `current`, `previous` and `polarity`. The change SHALL be `(current - previous) / |previous|` as a percent with one decimal and a sign. With no `previous`, or a `previous` of 0, it SHALL show "No comparison" in the style `label` and `text-subtle`, with no arrow. A change that rounds to `0.0%` SHALL be `neutral` with a right arrow. Otherwise the direction SHALL be up or down, and the result SHALL be `favourable` or `unfavourable` by polarity (`higher_is_better`: up is favourable; `lower_is_better`: down is favourable) or `neutral` for polarity `neutral`. The arrow and the number SHALL use `data-semantic-favourable`, `-unfavourable` or `-neutral` by the result, the number the style `data`, the arrow `ArrowUp`, `ArrowDown` or `ArrowRight` at `size-icon`. The comparison text SHALL be in `label` and `text-subtle` and MAY be hidden with `showComparison` false.

#### Scenario: Favourable and unfavourable by polarity

- **WHEN** `current` is 110 and `previous` is 100
- **THEN** with `higher_is_better` the result is favourable (up, "+10.0%"), with `lower_is_better` unfavourable (up, "+10.0%"), with `neutral` neutral (up, "+10.0%")

#### Scenario: A fall that is good

- **WHEN** `current` is 90, `previous` is 100 and `polarity` is `lower_is_better`
- **THEN** the result is favourable, the arrow is down and the number is "-10.0%"

#### Scenario: No comparison

- **WHEN** `previous` is missing or 0
- **THEN** the text is "No comparison" and there is no arrow

#### Scenario: Flat

- **WHEN** `current` is 100.02 and `previous` is 100
- **THEN** the result is neutral, the arrow is right and the number is "0.0%"

### Requirement: Sparkline

`Sparkline` SHALL draw the shape of a series, neutral only: a 1.5 px line in `icon-muted` with round caps that keeps its width when stretched, and an end dot of 6 px in `icon-default` with a 2 px `surface-default` ring on the last present value. A missing value (`null`) SHALL break the line with no bridge and no marker. It SHALL have no axes, gridlines, series colours or tooltip, SHALL draw nothing for fewer than two present values, and SHALL be hidden from assistive technology.

#### Scenario: A gap

- **WHEN** the series is `[1, 2, null, 4, 5]`
- **THEN** there are two line segments, the first through the first two values and the second through the last two

#### Scenario: Too short

- **WHEN** the series has one present value
- **THEN** nothing is drawn

### Requirement: ThresholdMeter

`ThresholdMeter` SHALL show a 6 px track of `surface-sunken` with radius `radius-mark`, a fill of `current / max` of its width and a 2 x 12 px marker in `icon-default` at `limit / max`, both clamped between 0 and 1, with `max` defaulting to 100. When `current` is above `limit` the fill, a `TriangleAlert` icon and the text "Above threshold" SHALL use `data-semantic-threshold`. Otherwise the fill SHALL be `data-semantic-neutral` and the text "Below threshold" in `text-subtle`, with no icon. The limit text SHALL default to `limit <limit>%`, SHALL be in `data` and `text-subtle` at the right of the status, and the threshold colour SHALL appear only when the limit is crossed.

#### Scenario: Above

- **WHEN** `current` is 97.4 and `limit` is 85
- **THEN** the fill is 97.4 % wide, the marker is at 85 %, the text is "Above threshold" and the icon is present

#### Scenario: Below

- **WHEN** `current` is 62 and `limit` is 85
- **THEN** the fill is neutral, the text is "Below threshold" and there is no icon

#### Scenario: Outside the track

- **WHEN** `current` is 140 and `max` is 100
- **THEN** the fill is clamped to 100 %

### Requirement: Token use

The stylesheet of these parts SHALL use only the exported variables, and the drift test SHALL cover them.

#### Scenario: A renamed token

- **WHEN** the stylesheet uses `--data-semantic-favorable`
- **THEN** the drift test fails naming the variable and the file
