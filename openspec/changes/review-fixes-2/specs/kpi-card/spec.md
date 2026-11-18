## MODIFIED Requirements

### Requirement: KpiCard

`KpiCard` SHALL render the body of a widget: a `value` text on one line that is never cut with an ellipsis, in the style `kpi-xl` for the variant `default` and `kpi-m` for `compact`, in `text-default` only, followed by either a change row or a `ThresholdMeter`, never both. The card SHALL be a size container: under a card width of 260 px the `kpi-xl` value SHALL take the style `kpi-m` (a container query on the card; the Sparkline stays, this is not `compact`). When the value does not fit even then and the caller gave `shortValue` (the value abbreviated by its money rules, for example "$184.3K"), the card SHALL show `shortValue` and the full text (`valueTitle`, else `value`) SHALL be the tooltip of the value, which then takes the keyboard focus. The variant `default` SHALL also render a `Sparkline` that takes the remaining height; `compact` SHALL NOT. The card SHALL fill its container, with `space-2` between its parts, and SHALL NOT format the value or read data. When `threshold` is given the meter replaces the change row; otherwise the change row shows a `Delta` and, when `note` is given, the note at the right in the style `caption` and `text-subtle` (the label and the note keep their own truncation).

#### Scenario: Default form

- **WHEN** a card has `variant` `default`, `value` "$184,260", `current` 184260, `previous` 176850, `polarity` `higher_is_better`, `comparison` "vs Sep" and a `series`
- **THEN** it shows the value in `kpi-xl`, a Delta "+4.2%" with "vs Sep", and a Sparkline

#### Scenario: Compact form

- **WHEN** the variant is `compact`
- **THEN** the value is in `kpi-m` and there is no Sparkline

#### Scenario: A narrow card

- **WHEN** a default card is 207 px wide (a three-column widget on a six-column grid with the inspector open)
- **THEN** the value is in `kpi-m`, whole, with no ellipsis, and the Sparkline is still there

#### Scenario: Too long even for kpi-m

- **WHEN** the value "$1,344,500,000" does not fit the card at `kpi-m` and `shortValue` is "$1.3B"
- **THEN** the card shows "$1.3B" and its tooltip is "$1,344,500,000"

#### Scenario: Meter instead of change

- **WHEN** `threshold` is given
- **THEN** a ThresholdMeter is shown and no Delta, whatever `previous` is

#### Scenario: A note with a gap

- **WHEN** `note` is "no data Aug" and the `series` has a missing value
- **THEN** the note is shown beside the Delta and the Sparkline line is broken at the gap
