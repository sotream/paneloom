## MODIFIED Requirements

### Requirement: Delta

`Delta` SHALL show the change against the previous period, computed from `current`, `previous` and `polarity`. With no `previous` it SHALL show "No comparison" in the style `label` and `text-subtle`, with no arrow. With a `previous` of 0 the percentage cannot be computed, so it SHALL show the absolute change `current - previous` with a sign and the optional `unit` (for example "+12"), with the direction and result below. Otherwise the change SHALL be `(current - previous) / |previous|` as a percent with one decimal and a sign. A change whose size is below 0.5 % of `|previous|` SHALL be flat: result `neutral`, a right arrow, and the signed number. Any other change SHALL have the direction up or down, and the result SHALL be `favourable` or `unfavourable` by polarity (`higher_is_better`: up is favourable; `lower_is_better`: down is favourable) or `neutral` for polarity `neutral`, with the arrow still showing the direction. The colour SHALL tell good or bad and the arrow SHALL tell the direction. The arrow and the number SHALL use `data-semantic-favourable`, `-unfavourable` or `-neutral` by the result, the number the style `data`, the arrow `ArrowUp`, `ArrowDown` or `ArrowRight` at `size-icon`. The comparison text SHALL be in `label` and `text-subtle` and MAY be hidden with `showComparison` false.

#### Scenario: No good direction

- **WHEN** `current` is 110, `previous` is 100 and `polarity` is `neutral`
- **THEN** the result is neutral (grey), the arrow is up and the number is "+10.0%"

#### Scenario: Neutral fall

- **WHEN** `current` is 90, `previous` is 100 and `polarity` is `neutral`
- **THEN** the result is neutral, the arrow is down and the number is "-10.0%"

#### Scenario: Flat

- **WHEN** `current` is 100.3 and `previous` is 100
- **THEN** the result is neutral, the arrow is right and the number is "+0.3%"

#### Scenario: Previous is zero

- **WHEN** `current` is 12, `previous` is 0, `polarity` is `higher_is_better`, `comparison` is "vs Sep"
- **THEN** the text is "+12" with "vs Sep", the arrow is up and the result is favourable

#### Scenario: No previous

- **WHEN** `previous` is missing
- **THEN** the text is "No comparison" and there is no arrow

### Requirement: ThresholdMeter

`ThresholdMeter` SHALL show a 6 px track of `surface-sunken` with radius `radius-mark`, a fill of `current / max` of its width and a 2 x 12 px marker in `icon-default` at `limit / max`, both clamped between 0 and 1. It SHALL take a `unit`, default `%`. With the unit `%`, `max` SHALL default to 100; with any other unit `max` SHALL be required. When `current` is above `limit` the fill, a `TriangleAlert` icon and the text "Above threshold" SHALL use `data-semantic-threshold`; a `current` above `max` SHALL stop the fill at 100 % and the status SHALL stay above. Otherwise the fill SHALL be `data-semantic-neutral` and the text "Below threshold" in `text-subtle`, with no icon. The limit text SHALL default to `limit <limit><unit>`, SHALL be in `data` and `text-subtle` at the right of the status, and the threshold colour SHALL appear only when the limit is crossed.

#### Scenario: Percent metric

- **WHEN** `current` is 97.4, `limit` is 85 and no `max` is given
- **THEN** the fill is 97.4 % wide, the marker is at 85 % and the text is "limit 85%"

#### Scenario: Other unit

- **WHEN** `unit` is "ms", `limit` is 800 and `max` is 1000
- **THEN** the marker is at 80 % and the text is "limit 800ms"

#### Scenario: Over the maximum

- **WHEN** `current` is 140 and `max` is 100
- **THEN** the fill is 100 % wide and the status is above

#### Scenario: Missing max for another unit

- **WHEN** `unit` is "ms" and `max` is not given
- **THEN** the type check fails

## ADDED Requirements

### Requirement: KpiCard grid sizes

The variant of `KpiCard` SHALL follow the height of its widget: 2 rows is `compact` (no Sparkline), 3 rows is `default` (with Sparkline). The width SHALL be 3 or 4 columns; 4 columns is the same card, wider, with no other change. The sizes in use are 3x2, 4x2, 3x3 and 4x3. There is no 2x2, because the minimum size of the shell is 3x2 and the header does not fit in two columns.

#### Scenario: Wider card

- **WHEN** the same `default` card is rendered in 3 and in 4 columns
- **THEN** both show the same parts and only the width differs
