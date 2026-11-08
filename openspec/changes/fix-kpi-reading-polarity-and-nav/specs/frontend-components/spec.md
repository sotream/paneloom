## ADDED Requirements

### Requirement: KPI rows in time order

A KPI widget whose query has a dimension with a time bucket SHALL be read in time order, oldest first, regardless of the order the query returned: the last row is the current value, the row before it the previous value, and the numeric values in that order are the sparkline series. A KPI without a time dimension SHALL be read in the order returned.

#### Scenario: Newest first

- **WHEN** the query returns the months 2026-11, 2026-10 and 2026-09 in that order
- **THEN** the card shows the value of 2026-11, compares it with 2026-10, and the sparkline runs from 2026-09 to 2026-11

#### Scenario: No time dimension

- **WHEN** the query has no dimension with a bucket
- **THEN** the rows are read in the order returned

### Requirement: Polarity reaches the card

The frontend SHALL pass the widget's `polarity` to the design-system KPI card, and SHALL leave the change neutral when the widget has none.

#### Scenario: Favourable rise

- **WHEN** a KPI has `polarity` `higher_is_better` and the current value is higher than the previous one
- **THEN** the change is shown as favourable

#### Scenario: No polarity

- **WHEN** a KPI has no `polarity`
- **THEN** the change is shown as neutral

### Requirement: Neutral navigation links

Links in the main navigation SHALL use the default text colour; only the active tab SHALL carry the accent fill.

#### Scenario: Inactive and active tabs

- **WHEN** the main navigation is shown
- **THEN** the inactive links use `text-default` and the active tab uses `accent-fill` with `text-on-accent`
