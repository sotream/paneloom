## ADDED Requirements

### Requirement: A tooltip with the exact value on the KPI value

`KpiCard` SHALL accept `valueTitle` (text). When it is given and differs from `value`, the value SHALL be wrapped in the design-system `Tooltip` showing that text, and SHALL take `tabIndex` 0 so that the tooltip is reachable from the keyboard (it shows at once on keyboard focus and Esc closes it); otherwise nothing SHALL change and there SHALL be no extra tab stop.

#### Scenario: A cut value

- **WHEN** `value` is "€1,344,500" and `valueTitle` is "€1,344,500.00"
- **THEN** hovering for 500 ms or focusing the value with the keyboard shows "€1,344,500.00", and Esc closes it

#### Scenario: Nothing to add

- **WHEN** `valueTitle` is absent or equal to `value`
- **THEN** the value is a plain paragraph with no tab stop
