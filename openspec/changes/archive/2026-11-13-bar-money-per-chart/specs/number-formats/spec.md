## ADDED Requirements

### Requirement: A bar chart's labels share one format

The value labels of a bar chart in the source's currency (no `unit`, no explicit `decimals`) SHALL share one format for the whole chart, decided by the largest absolute value among the labels the chart shows, the "Other" row included: when it is 1,000 or more no label SHALL show fraction digits (each is rounded to a whole number), otherwise every label SHALL show the currency's own fraction digits. The measure column of the chart's "Show all" table SHALL follow the same rule over every fetched row. An explicit `decimals` SHALL still win, and a value with no currency, a `unit` or a `number` or `percent` format SHALL be unchanged. This replaces the per-label rule for bar charts; the KPI card, the table column and the line axis rules are unchanged.

#### Scenario: A large value decides

- **WHEN** a chart in EUR has the values 1344500 and 890.4
- **THEN** its labels read "€1,344,500" and "€890"

#### Scenario: Only small values

- **WHEN** the values are 890.4 and 12
- **THEN** the labels read "€890.40" and "€12.00"

#### Scenario: The boundary and the sign

- **WHEN** the largest absolute value is exactly 1000, or -1500
- **THEN** no label shows fraction digits

#### Scenario: Other decides

- **WHEN** the rows folded into "Other" sum to 2400 and each shown row is under 1000
- **THEN** no label, "Other" included, shows fraction digits

#### Scenario: Show all

- **WHEN** a person opens "Show all" of that chart
- **THEN** the measure column is formatted by one decision over every fetched row

### Requirement: The KPI exact-value tooltip appears only when the shown number is rounded

The exact-value tooltip of a KPI value SHALL appear only when the shown number is rounded (today only a currency value from 1,000 up, shown without its fraction digits); a value that is not rounded SHALL have no tooltip and no extra tab stop.

#### Scenario: Rounded

- **WHEN** a KPI shows "€1,344,500" for 1344500
- **THEN** its tooltip reads "€1,344,500.00"

#### Scenario: Not rounded

- **WHEN** a KPI shows "€12.50"
- **THEN** it has no tooltip and is not a tab stop
