## MODIFIED Requirements

### Requirement: KpiCard grid sizes

The variant of `KpiCard` SHALL follow the drawn height of its widget: 2 rows (160 px) is `inline` ("The inline variant"), 3 rows or more is `default` (with the Sparkline taking the remaining height). A widget whose `props.variant` is `compact` SHALL be `compact` at every size. The width SHALL be anything from 2/12 of a row to the whole row, and the height anything from 2 to 8 rows (a KPI card is as high as its neighbours in a row); a wider or higher card is the same card with more room, with no other change. This replaces the sizes 3x2, 4x2, 3x3 and 4x3 as the only ones in use; the catalog sizes the prompt names stay (`layout-rules` "Sizes per component").

#### Scenario: Wider card

- **WHEN** the same `default` card is rendered at 3/12 and at 12/12 of a row
- **THEN** both show the same parts and only the width differs

#### Scenario: As high as a chart

- **WHEN** a KPI card shares a row with a line chart, 4 rows high
- **THEN** the card is 336 px high, `default`, and its Sparkline takes the height left under the value and the change row

## ADDED Requirements

### Requirement: The inline variant

`KpiCard` SHALL have the variant `inline`: the value in `kpi-m` with the change row (or the `ThresholdMeter`) under it, as `compact`, and the `Sparkline` at the right of the value, taking the width left and the height of the value and the change row. The Sparkline SHALL be shown only when the card is at least 240 px wide (a container query on the card) and the card has a `series`; narrower, or with no series, `inline` looks as `compact`. The rules of the value (never cut, `shortValue` with its tooltip) SHALL be those of the other variants.

#### Scenario: Wide enough

- **WHEN** an `inline` card 280 px wide has a series
- **THEN** the Sparkline is at the right of the value, inside the 160 px of the card

#### Scenario: Too narrow

- **WHEN** the same card is 220 px wide
- **THEN** there is no Sparkline and the card looks as `compact`

#### Scenario: On the canvas

- **WHEN** a KPI card is drawn in a row of KPI cards, 2 rows high, without `props.variant`
- **THEN** the canvas renders it `inline`
